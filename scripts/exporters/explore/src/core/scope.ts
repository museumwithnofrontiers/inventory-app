import type { Database } from './database.js'
import { loadModelRelations } from './model-relations.js'
import {
  loadCollectionRelations,
  withCollectionRelations,
  withTranslationRelations,
} from '../../../shared/collection-relations.mjs'
import { loadCollectionFlags, withCollectionFlags } from '../../../shared/collection-flags.mjs'
import { withSiteCollectionExtra, withSiteTranslationExtra } from '../../../shared/site-configuration.mjs'
import { itemIdShipped, itemShipped, loadDraftCollectionIds, textShipped } from '../../../shared/drafts.mjs'

/**
 * What the Explore package ships, resolved once and shared by every exporter.
 *
 * Explore is not a project: its collections live in the Explore context under
 * the site root (purpose `explore-root`), and most of its monuments are other
 * databases' records that Explore's locations, themes and itineraries point
 * at. So the scope is the collection tree, and the items are its members.
 */
export interface ExploreScope {
  exploreContextId: string
  rootId: string
  /**
   * The collections shipped: the tree, parents before children, then the
   * Travels locations its historical backgrounds show.
   */
  collectionIds: string[]
  /**
   * Their member items (monuments, objects and details), the members' own
   * details, and the records the members link to.
   */
  itemIds: string[]
  /** The projects those items belong to. */
  projectIds: string[]
  /**
   * The partners (by id) of the museums the tree's monuments are: the
   * partners of a location membership's Explore monuments (G19).
   */
  museumIds: string[]
  /** The Explore context, then every other context the items are translated in. */
  contextIds: string[]
}

export const EXPLORE_ROOT_PURPOSE = 'explore-root'

export interface TreeCollection {
  id: string
  parent_id: string | null
  type: string
  purpose: string | null
  display_order: number | null
  internal_name: string
  /** `collections.extra`, parsed. */
  extra: Record<string, unknown> | null
  /** The English translation's `extra`, parsed. */
  english_extra: Record<string, unknown> | null
  /** The collections it links to, by kind, in display order (`collection_collection`). */
  related?: Record<string, string[]>
}

function objectAt(value: unknown, key: string): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null
  const inner = (value as Record<string, unknown>)[key]
  return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : null
}

/**
 * Whether legacy shows a collection, per the Explore analysis
 * (`scripts/exporters/docs/explore-legacy-analysis.md`):
 * - a theme only when its status is `e` (6 of the 11 thematic cycles);
 * - an itinerary only when it is Explore's own (`explore_itinerary`), not the
 *   old site's;
 * - under the itineraries root, a thematic itinerary (legacy type 4), and a
 *   location route (types 1–3) only when it is linked to a location — legacy
 *   reaches a route from its location's page, so one without a location is
 *   never shown.
 * Every other collection of the tree is shown.
 */
export function isShown(collection: TreeCollection, parent: TreeCollection | null): boolean {
  // A draft theme never reaches here: drafts and their subtrees are left out
  // before the tree is walked. Every other theme shows (pass 1: the model's
  // Draft, not legacy's `legacy_status`).
  if (collection.type === 'theme') return true
  const itinerary = objectAt(collection.extra, 'explore_itinerary')
  // The old Explore site's itineraries (legacy `itineraries`,
  // `mwnf3_explore:old_itinerary:*`) are not the live site's, and carry no
  // `explore_itinerary`. The itineraries root carries none either: it is a
  // section, known by its purpose.
  if (
    (collection.type === 'itinerary' || collection.type === 'exhibition trail') &&
    collection.purpose === null &&
    itinerary === null
  ) {
    return false
  }
  // A top-level itinerary: its parent, the itineraries root, is no itinerary
  // of legacy's. A sub-itinerary shows with its itinerary.
  if (itinerary && parent && objectAt(parent.extra, 'explore_itinerary') === null) {
    if (itinerary['type'] === '4') return true
    return (collection.related?.['location']?.length ?? 0) > 0
  }
  return true
}

/**
 * The shipped collections, parents first and siblings in their display
 * order: the root and every descendant legacy shows. A hidden collection
 * hides its whole subtree.
 */
function itineraryOrder(collection: TreeCollection): number {
  const order = objectAt(collection.extra, 'explore_itinerary')?.['order']
  const value = order === null || order === undefined || order === '' ? Number.NaN : Number(order)
  return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER
}

export function shippedTree(rootId: string, collections: TreeCollection[]): TreeCollection[] {
  const byId = new Map(collections.map(c => [c.id, c]))
  const children = new Map<string, TreeCollection[]>()
  for (const c of collections) {
    if (!c.parent_id) continue
    children.set(c.parent_id, [...(children.get(c.parent_id) ?? []), c])
  }
  // An Explore itinerary has no display order of its own yet: its legacy
  // order (`explore_itinerary.order`) ranks it among its siblings (pass 1,
  // S6), so the site keeps the package's order.
  const order = (a: TreeCollection, b: TreeCollection) =>
    (a.display_order ?? Number.MAX_SAFE_INTEGER) - (b.display_order ?? Number.MAX_SAFE_INTEGER) ||
    itineraryOrder(a) - itineraryOrder(b) ||
    a.internal_name.localeCompare(b.internal_name) ||
    a.id.localeCompare(b.id)

  const root = byId.get(rootId)
  if (!root) return []
  const shipped: TreeCollection[] = []
  const queue: TreeCollection[] = [root]
  while (queue.length > 0) {
    const collection = queue.shift()!
    shipped.push(collection)
    for (const child of [...(children.get(collection.id) ?? [])].sort(order)) {
      if (isShown(child, collection)) queue.push(child)
    }
  }
  return shipped
}

/**
 * The Travels locations whose introductions the tree's locations show as
 * their historical background (`collection_collection` kind
 * `historical_background`), each once, in the order the tree names them.
 */
export function backgroundIds(tree: TreeCollection[]): string[] {
  const ids = new Set<string>()
  for (const collection of tree) {
    for (const id of collection.related?.['historical_background'] ?? []) ids.add(id)
  }
  return [...ids]
}

function parse(raw: unknown): Record<string, unknown> | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw as Record<string, unknown>
  try {
    return JSON.parse(raw as string) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function resolveScope(db: Database): Promise<ExploreScope> {
  // The site is the collection of purpose `explore-root` and its tree; its
  // context is the root's own (pass 1: no legacy context key).
  const roots = await db.query<{ id: string; context_id: string | null }>(
    `SELECT id, context_id FROM collections WHERE purpose = ? ORDER BY id`,
    [EXPLORE_ROOT_PURPOSE]
  )
  if (roots.length !== 1) {
    throw new Error(`Expected one collection with purpose '${EXPLORE_ROOT_PURPOSE}', found ${roots.length}`)
  }
  const rootId = roots[0]!.id
  const exploreContextId = roots[0]!.context_id
  if (!exploreContextId) throw new Error(`The Explore root (${rootId}) has no context`)

  const rows = await db.query<{
    id: string
    parent_id: string | null
    type: string
    purpose: string | null
    display_order: number | null
    internal_name: string
    extra: unknown
    english_id: string | null
    english_extra: unknown
  }>(
    `SELECT c.id, c.parent_id, c.type, c.purpose, c.display_order, c.internal_name, c.extra,
            ct.id AS english_id, ct.extra AS english_extra
     FROM collections c
     LEFT JOIN collection_translations ct
       ON ct.collection_id = c.id AND ct.language_id = 'eng' AND ct.context_id = c.context_id
     WHERE c.context_id = ?
     ORDER BY c.id`,
    [exploreContextId]
  )
  // A draft collection and everything under it ship nowhere (M17 B3). A draft
  // theme is also one `isShown` hides (its `legacy_status` is `i`).
  const drafts = await loadDraftCollectionIds((sql, params) => db.query(sql, params))

  // The relations legacy kept as id lists are the model's now (M16 E3): the
  // collection's and its English text's `extra` get them back, as the tree
  // reads them (`location_ids`, `historical_background`).
  // A link to a collection made in the panel has no legacy key: the legacy
  // lists leave it out, and `related` (the model's relations by id) keeps it.
  const relations = await loadCollectionRelations(
    (sql, params) => db.query(sql, params),
    rows.map(r => r.id),
    { onUnkeyed: 'skip' }
  )
  // A theme's `legacy_status` is its `draft` flag now (M17 A1): `i` for a draft.
  const model = await loadModelRelations(db, rows.map(r => r.id))
  const flags = await loadCollectionFlags(
    (sql, params) => db.query(sql, params),
    rows.map(r => r.id)
  )
  const tree = shippedTree(
    rootId,
    rows.filter(r => !drafts.has(r.id)).map(r => {
      const own = relations.get(r.id)
      const english = { collection_id: r.id, language_id: 'eng', context_id: exploreContextId }
      return {
        id: r.id,
        parent_id: r.parent_id,
        type: r.type,
        purpose: r.purpose,
        display_order: r.display_order,
        internal_name: r.internal_name,
        related: model.get(r.id)?.related ?? {},
        extra: parse(withCollectionRelations(withSiteCollectionExtra(r.extra, r.id), own)),
        english_extra:
          r.english_id === null
            ? null
            : parse(
                withTranslationRelations(
                  withCollectionFlags(withSiteTranslationExtra(r.english_extra, r.id, 'eng'), flags.get(r.id), english),
                  own,
                  english
                )
              ),
      }
    })
  )
  const treeIds = tree.map(c => c.id)

  // A location's historical background is a Travels location's introduction
  // (the analysis doc's "Historical background"), and the Travels locations
  // are no part of the Explore tree: they ship after it, reached by their
  // `historical_background` link.
  const backgrounds = backgroundIds(tree).filter(id => !treeIds.includes(id) && !drafts.has(id))
  const collectionIds = [...treeIds, ...backgrounds]

  const ph = treeIds.map(() => '?').join(', ')
  const members = await db.query<{ id: string; project_id: string | null }>(
    `SELECT DISTINCT i.id, i.project_id
     FROM collection_item ci
     JOIN items i ON i.id = ci.item_id
     WHERE ci.collection_id IN (${ph})
       AND i.type IN ('object', 'monument', 'detail')
       AND ${itemShipped('i')}
     ORDER BY i.id`,
    treeIds
  )
  // A monument sheet also shows its details (legacy's "Special Features")
  // and the records it links to (its "Virtual Museum", Travels and Sharing
  // History related content): they ship too, one hop out.
  const memberIds = members.map(i => i.id)
  const details =
    memberIds.length === 0
      ? []
      : await db.query<{ id: string; project_id: string | null }>(
          `SELECT id, project_id FROM items
           WHERE parent_id IN (${memberIds.map(() => '?').join(', ')}) AND type = 'detail' AND ${itemShipped('items')}
           ORDER BY id`,
          memberIds
        )
  const sourceIds = [...memberIds, ...details.map(i => i.id)]
  const linked =
    sourceIds.length === 0
      ? []
      : await db.query<{ id: string; project_id: string | null }>(
          `SELECT DISTINCT i.id, i.project_id
           FROM item_item_links l
           JOIN items i ON i.id = l.target_id
           WHERE l.source_id IN (${sourceIds.map(() => '?').join(', ')})
             AND i.type IN ('object', 'monument', 'detail')
             AND ${itemShipped('i')}
           ORDER BY i.id`,
          sourceIds
        )
  const items = [...new Map([...members, ...details, ...linked].map(i => [i.id, i])).values()].sort(
    (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
  const itemIds = items.map(i => i.id)
  const projectIds = [
    ...new Set(items.map(i => i.project_id).filter((p): p is string => !!p)),
  ].sort()

  // Every context the items are translated in: their projects', and the
  // Travels context for its records, which belong to no project.
  const translated =
    itemIds.length === 0
      ? []
      : await db.query<{ context_id: string }>(
          `SELECT DISTINCT context_id FROM item_translations
           WHERE item_id IN (${itemIds.map(() => '?').join(', ')}) AND ${textShipped('item_translations')}
           ORDER BY context_id`,
          itemIds
        )
  const itemContextIds = translated.map(c => c.context_id).filter(c => c !== exploreContextId)

  // A monument legacy shows as a museum names the museum on its location
  // membership: the museum's partner ships, for its texts and pictures. The
  // museums are the partners of the membership's Explore monuments (M16 C4),
  // by partner id.
  const museums = await db.query<{ partner_id: string }>(
    `SELECT DISTINCT sp.partner_id
     FROM collection_item cm
     JOIN collection_item_explore_monuments sm ON sm.collection_item_id = cm.id
     JOIN collection_item_explore_monument_partner sp ON sp.collection_item_explore_monument_id = sm.id
     WHERE cm.collection_id IN (${ph})
       AND ${itemIdShipped('cm.item_id', 'dr_cm')}
     ORDER BY sp.partner_id`,
    treeIds
  )
  const museumIds = museums.map(m => m.partner_id)

  return {
    exploreContextId,
    rootId,
    collectionIds,
    itemIds,
    projectIds,
    museumIds,
    contextIds: [exploreContextId, ...itemContextIds],
  }
}
