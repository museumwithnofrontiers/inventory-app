// @ts-check
/**
 * A project's own root collection, the parentless collection in the project's
 * context (one per project), holds the project's partners and is the
 * importer's home for its items. It is not a page of a site: a site reaches
 * its collections through the purpose markers below it (`exhibitions-root`,
 * `artistic-introduction-root`).
 * The project-scoped packages leave it out, and the markers below it then hang
 * from nothing (M16 J5, inventory-app#2707).
 *
 * Types are in `project-roots.d.mts`.
 */

/** @param {unknown[]} values */
const marks = values => values.map(() => '?').join(', ')

/**
 * The ids of the exported projects' own root collections.
 *
 * @param {(sql: string, params?: (string | number | null)[]) => Promise<unknown[]>} query
 * @param {string[]} projectIds
 * @returns {Promise<Set<string>>}
 */
export async function projectRootIds(query, projectIds) {
  if (projectIds.length === 0) return new Set()
  const rows = /** @type {{ id: string }[]} */ (
    await query(
      `SELECT c.id
       FROM collections c
       JOIN projects p ON p.context_id = c.context_id
       WHERE c.parent_id IS NULL AND p.id IN (${marks(projectIds)})
       ORDER BY c.id`,
      projectIds
    )
  )
  return new Set(rows.map(row => row.id))
}

/**
 * The SQL condition for a project's partner rows: the `collection` rows of
 * `collection_partner` on the project's root collection (pass 10). The query
 * joins `collections` (alias `c`) on `cp.collection_id` and the project on
 * `c.context_id`. A partner of another collection of the project's context
 * (an exhibition trail, say) is that collection's, not the project's.
 *
 * @param {string} [cp] the `collection_partner` alias
 * @param {string} [c] the `collections` alias
 * @returns {string}
 */
export function projectPartnerRow(cp = 'cp', c = 'c') {
  return `${cp}.collection_type = 'collection' AND ${c}.parent_id IS NULL`
}

/**
 * The collections without the project roots; a collection directly under one
 * gets no parent.
 *
 * @template {{ id: string, parent_id: string | null }} T
 * @param {T[]} collections
 * @param {ReadonlySet<string>} rootIds
 * @returns {T[]}
 */
export function dropProjectRoots(collections, rootIds) {
  if (rootIds.size === 0) return collections
  return collections
    .filter(c => !rootIds.has(c.id))
    .map(c => (c.parent_id !== null && rootIds.has(c.parent_id) ? { ...c, parent_id: null } : c))
}
