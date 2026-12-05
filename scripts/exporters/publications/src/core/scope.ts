import type { Database } from './database.js'
import { itemIdShipped, itemShipped, loadDraftCollectionIds, publicationShipped } from '../../../shared/drafts.mjs'

type Query = Pick<Database, 'query'>

/**
 * What the Publications package ships, resolved once and shared by every
 * exporter.
 *
 * Publications is no project and no collection tree: it is every
 * publication, the exhibition trails they accompany (`publication_collection`)
 * and, as references only, the items they catalogue (`publication_item`) and
 * their trails' entries (the trails' own members). A publication reaches a
 * trail entry through its trail; the importer stores no second row for it.
 */
export interface PublicationsScope {
  /** Every publication, in display order. */
  publicationIds: string[]
  /** The publications' projects. */
  projectIds: string[]
  /** Each publication's trails, in order. */
  trailsByPublication: Map<string, string[]>
  /** Each publication's catalogue items, in order. */
  catalogueByPublication: Map<string, string[]>
  /** The trails, sorted. */
  trailIds: string[]
  /** Each trail's entries, in order. */
  entriesByTrail: Map<string, string[]>
  /** Every item referenced, the catalogue items and the trail entries, sorted. */
  referenceIds: string[]
}

const marks = (values: unknown[]) => values.map(() => '?').join(', ')

function group(rows: { key: string; value: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const row of rows) {
    const list = out.get(row.key) ?? []
    if (!list.includes(row.value)) list.push(row.value)
    out.set(row.key, list)
  }
  return out
}

/** The type of the collections the Travels site opens at `/trail/:id`. */
export const TRAIL_TYPE = 'exhibition trail'

export interface ScopeOptions {
  /**
   * The purpose of the collection the Travels site's tree hangs from (its
   * instance file's `item_scope.root_purpose`). When given, a book's linked
   * collection is a trail only if it is an exhibition trail in that tree:
   * any other collection an editor links is no Travels trail and gets no
   * link. When left out, every linked collection counts.
   */
  trailsRootPurpose?: string | null
}

export async function resolveScope(db: Query, options: ScopeOptions = {}): Promise<PublicationsScope> {
  // A publication In preparation ships nowhere, nor do its trails and
  // catalogue items through it (`publicationShipped`).
  const publications = await db.query<{ id: string; project_id: string | null }>(
    `SELECT p.id, p.project_id FROM publications p
     WHERE ${publicationShipped('p')}
     ORDER BY p.display_order IS NULL, p.display_order, p.internal_name, p.id`
  )
  const publicationIds = publications.map(p => p.id)
  const projectIds = [...new Set(publications.map(p => p.project_id).filter((p): p is string => !!p))].sort()

  const allTrailRows = await db.query<{ key: string; value: string }>(
    `SELECT pc.publication_id AS \`key\`, pc.collection_id AS value
     FROM publication_collection pc JOIN publications p ON p.id = pc.publication_id
     WHERE ${publicationShipped('p')}
     ORDER BY pc.publication_id, pc.display_order IS NULL, pc.display_order, pc.collection_id`
  )
  const catalogueRows = await db.query<{ key: string; value: string }>(
    `SELECT publication_item.publication_id AS \`key\`, publication_item.item_id AS value
     FROM publication_item JOIN publications p ON p.id = publication_item.publication_id
     WHERE ${itemIdShipped('publication_item.item_id', 'dr_catalogue')} AND ${publicationShipped('p')}
     ORDER BY publication_item.publication_id, publication_item.display_order IS NULL,
              publication_item.display_order, publication_item.item_id`
  )
  // A draft trail (or one under a draft) ships nowhere, and a draft item is
  // no catalogue item or trail entry (M17 B3).
  const drafts = await loadDraftCollectionIds((sql, params) => db.query(sql, params))
  const linked = [...new Set(allTrailRows.map(r => r.value))]
  const travelsTrails = options.trailsRootPurpose && linked.length > 0
    ? new Set(
        (
          await db.query<{ id: string }>(
            `WITH RECURSIVE up (origin, id, parent_id, purpose) AS (
               SELECT c.id, c.id, c.parent_id, c.purpose FROM collections c
               WHERE c.id IN (${marks(linked)}) AND c.type = ?
               UNION ALL
               SELECT up.origin, p.id, p.parent_id, p.purpose FROM up JOIN collections p ON p.id = up.parent_id
             )
             SELECT DISTINCT origin AS id FROM up WHERE purpose = ?`,
            [...linked, TRAIL_TYPE, options.trailsRootPurpose]
          )
        ).map(r => r.id)
      )
    : null
  const trailRows = allTrailRows.filter(r => !drafts.has(r.value) && (travelsTrails === null || travelsTrails.has(r.value)))
  const trailsByPublication = group(trailRows)
  const catalogueByPublication = group(catalogueRows)
  const trailIds = [...new Set(trailRows.map(r => r.value))].sort()

  // A trail's own members are its entries: its monuments hang on its
  // locations, never on the trail itself.
  const entryRows =
    trailIds.length === 0
      ? []
      : await db.query<{ key: string; value: string }>(
          `SELECT ci.collection_id AS \`key\`, ci.item_id AS value
           FROM collection_item ci
           JOIN items i ON i.id = ci.item_id
           WHERE ci.collection_id IN (${marks(trailIds)})
             AND i.type IN ('object', 'monument')
             AND ${itemShipped('i')}
           ORDER BY ci.collection_id, ci.display_order IS NULL, ci.display_order, ci.item_id`,
          trailIds
        )
  const entriesByTrail = group(entryRows)

  const referenceIds = [...new Set([...catalogueRows.map(r => r.value), ...entryRows.map(r => r.value)])].sort()

  return {
    publicationIds,
    projectIds,
    trailsByPublication,
    catalogueByPublication,
    trailIds,
    entriesByTrail,
    referenceIds,
  }
}
