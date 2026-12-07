// @ts-check
/**
 * Explore's monuments, from the model (pass 10 M2, A10; the placement table
 * `collection_item_explore_monuments` is gone, G2).
 *
 * Legacy Explore showed a location's records grouped into monuments under its
 * own monument numbers. The model says the same with items:
 *
 * - a **complex** is an item of its own, its parts its children
 *   (`items.parent_id`; the parts are monuments or objects, never a detail or
 *   a picture);
 * - **one monument recorded several times** (an Islamic Art record and its
 *   Exhibition Trails stop) is records linked to each other in the Explore
 *   context (`item_item_links`, both ways);
 * - a museum whose building is a monument names it (`partners.monument_item_id`).
 *
 * A monument of a location is its main record, that record's children (its
 * parts), and the records of the location linked to it directly in the
 * Explore context (no transitive closure: a museum building linked to a
 * record is grouped with it only when the link is direct). The main record is
 * the location's first record not yet grouped, parents first, then by source
 * (Travels, Virtual Museum, Sharing History, Explore's own:
 * `record-source.mjs`), then in membership order. A record grouped as related
 * content is not a monument of its own; a part may be (a stop of a whole is a
 * monument of its location and a part of the whole).
 *
 * `groupExploreMonuments` is the rule; `loadExploreMonumentRelations` reads
 * what it needs from the model. Explore's package ships each location's
 * monuments (`monuments`), and the global search opens a record on its
 * monument's main record (`pages.mjs`). Explore's `monumentsOf()`
 * (museumwithnofrontiers/explore `src/composables/explore.js`) reads the
 * package's list: change them together.
 *
 * Types are in `explore-monuments.d.mts`.
 */

import { itemShipped } from './drafts.mjs'
import { recordSourceRank } from './record-source.mjs'

const CHUNK = 500
/** @param {unknown[]} values */
const marks = values => values.map(() => '?').join(', ')
/**
 * @template T
 * @param {T[]} values
 * @returns {T[][]}
 */
function chunks(values) {
  /** @type {T[][]} */
  const out = []
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK))
  return out
}

/** @param {string} a @param {string} b */
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * The monuments of each location.
 *
 * @param {import('./explore-monuments.d.mts').ExploreMember[]} members every membership of the
 *   locations, in any order, each record with its `source` (`record-source.mjs`)
 * @param {import('./explore-monuments.d.mts').ExploreRelations} relations each record's parts
 *   (in order) and its Explore-context links
 * @returns {Map<string, import('./explore-monuments.d.mts').ExploreMonument[]>} location id →
 *   its monuments, in order
 */
export function groupExploreMonuments(members, relations) {
  const { children, links } = relations
  /** @type {Map<string, import('./explore-monuments.d.mts').ExploreMember[]>} */
  const byLocation = new Map()
  for (const member of members) {
    const list = byLocation.get(member.location) ?? []
    if (!list.some(m => m.item === member.item)) list.push(member)
    byLocation.set(member.location, list)
  }
  /** @param {string} item */
  const isParent = item => ((children.get(item)?.length ?? 0) > 0 ? 0 : 1)
  /** @type {Map<string, import('./explore-monuments.d.mts').ExploreMonument[]>} */
  const out = new Map()
  for (const location of [...byLocation.keys()].sort(byString)) {
    const sorted = [...(byLocation.get(location) ?? [])].sort(
      (a, b) =>
        isParent(a.item) - isParent(b.item) ||
        recordSourceRank(a.source) - recordSourceRank(b.source) ||
        (a.order === null ? 1 : 0) - (b.order === null ? 1 : 0) ||
        (a.order ?? 0) - (b.order ?? 0) ||
        byString(a.item, b.item)
    )
    const grouped = new Set()
    /** @type {import('./explore-monuments.d.mts').ExploreMonument[]} */
    const monuments = []
    for (const member of sorted) {
      if (grouped.has(member.item)) continue
      const parts = children.get(member.item) ?? []
      const linked = links.get(member.item) ?? new Set()
      const related = sorted
        .filter(m => m.item !== member.item && !grouped.has(m.item) && linked.has(m.item) && !parts.includes(m.item))
        .map(m => m.item)
      grouped.add(member.item)
      for (const id of related) grouped.add(id)
      monuments.push({ main: member.item, related, parts: [...parts] })
    }
    out.set(location, monuments)
  }
  return out
}

/**
 * What `groupExploreMonuments` needs of some records, from the model: their
 * parts (shipped monument or object children, in display order) and their
 * links in the Explore context, either way.
 *
 * @param {import('./sites.d.mts').Query} query
 * @param {string[]} itemIds
 * @param {string} exploreContextId
 * @returns {Promise<import('./explore-monuments.d.mts').ExploreRelations>}
 */
export async function loadExploreMonumentRelations(query, itemIds, exploreContextId) {
  /** @type {Map<string, string[]>} */
  const children = new Map()
  /** @type {Map<string, Set<string>>} */
  const links = new Map()
  for (const part of chunks([...new Set(itemIds)].sort(byString))) {
    const rows = /** @type {{ id: string, parent_id: string }[]} */ (
      await query(
        `SELECT id, parent_id FROM items
         WHERE parent_id IN (${marks(part)}) AND type NOT IN ('detail', 'picture') AND ${itemShipped('items')}
         ORDER BY parent_id, display_order IS NULL, display_order, id`,
        part
      )
    )
    for (const row of rows) children.set(row.parent_id, [...(children.get(row.parent_id) ?? []), row.id])
    const linked = /** @type {{ source_id: string, target_id: string }[]} */ (
      await query(
        `SELECT source_id, target_id FROM item_item_links
         WHERE context_id = ? AND (source_id IN (${marks(part)}) OR target_id IN (${marks(part)}))
         ORDER BY source_id, target_id`,
        [exploreContextId, ...part, ...part]
      )
    )
    for (const row of linked) {
      if (row.source_id === row.target_id) continue
      links.set(row.source_id, (links.get(row.source_id) ?? new Set()).add(row.target_id))
      links.set(row.target_id, (links.get(row.target_id) ?? new Set()).add(row.source_id))
    }
  }
  return { children, links }
}

/**
 * The museums whose building is one of these records
 * (`partners.monument_item_id`): record id → partner ids, in id order.
 *
 * @param {import('./sites.d.mts').Query} query
 * @param {string[]} itemIds
 * @returns {Promise<Map<string, string[]>>}
 */
export async function loadMuseumBuildings(query, itemIds) {
  /** @type {Map<string, string[]>} */
  const out = new Map()
  for (const part of chunks([...new Set(itemIds)].sort(byString))) {
    const rows = /** @type {{ id: string, monument_item_id: string }[]} */ (
      await query(
        `SELECT id, monument_item_id FROM partners WHERE monument_item_id IN (${marks(part)}) ORDER BY monument_item_id, id`,
        part
      )
    )
    for (const row of rows) out.set(row.monument_item_id, [...(out.get(row.monument_item_id) ?? []), row.id])
  }
  return out
}
