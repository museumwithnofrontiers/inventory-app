import { describe, expect, it, vi } from 'vitest'

import { Database } from '../../src/core/database.js'

/**
 * The site's scope comes from inventory ids only (pass 1): the projects its
 * instance file names, each project's context, and the one parentless
 * collection of the primary project's context.
 */
describe('Database.resolveSiteScope', () => {
  const dbWith = (projects: unknown[], roots: unknown[]) => {
    const db = new Database()
    vi.spyOn(db, 'query').mockImplementation(async (sql: string) =>
      (sql.includes('FROM projects') ? projects : roots) as never
    )
    return db
  }

  it('returns contexts in argument order and the root collection', async () => {
    const db = dbWith(
      [
        { id: 'p2', context_id: 'c2' },
        { id: 'p1', context_id: 'c1' },
      ],
      [{ id: 'root-1' }]
    )
    expect(await db.resolveSiteScope(['p1', 'p2'])).toEqual({
      projectIds: ['p1', 'p2'],
      contextIds: ['c1', 'c2'],
      rootCollectionId: 'root-1',
    })
  })

  it('throws when a project is missing', async () => {
    const db = dbWith([{ id: 'p1', context_id: 'c1' }], [{ id: 'root-1' }])
    await expect(db.resolveSiteScope(['p1', 'p2'])).rejects.toThrow('Projects not found: p2')
  })

  it('throws unless exactly one root collection exists', async () => {
    const db = dbWith([{ id: 'p1', context_id: 'c1' }], [{ id: 'a' }, { id: 'b' }])
    await expect(db.resolveSiteScope(['p1'])).rejects.toThrow('Expected one root collection')
  })
})
