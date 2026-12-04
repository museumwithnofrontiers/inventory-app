import type { Database } from './database.js'

type Query = Pick<Database, 'query'>

const placeholders = (values: unknown[]): string => values.map(() => '?').join(', ')

/**
 * The site's collections: the root collections its instance file names and
 * every collection below them (`collections.parent_id`), as collection-site's
 * rule R1 reads a site. A theme made in the panel belongs to the site by being
 * placed in its tree, whatever its context. Drafts are included: each exporter
 * leaves them out itself (shared/drafts.mjs). Sorted by id.
 */
export async function siteCollectionIds(db: Query, rootIds: string[]): Promise<string[]> {
  if (rootIds.length === 0) return []
  const roots = await db.query<{ id: string }>(
    `SELECT id FROM collections WHERE id IN (${placeholders(rootIds)})`,
    rootIds
  )
  const missing = rootIds.filter(id => !roots.some(r => r.id === id))
  if (missing.length > 0) throw new Error(`Root collections not found: ${missing.join(', ')}`)
  const ids = new Set(rootIds)
  for (let level = [...rootIds]; level.length > 0; ) {
    const children = await db.query<{ id: string }>(
      `SELECT id FROM collections WHERE parent_id IN (${placeholders(level)}) ORDER BY id`,
      level
    )
    level = children.map(c => c.id).filter(id => !ids.has(id))
    for (const id of level) ids.add(id)
  }
  return [...ids].sort()
}
