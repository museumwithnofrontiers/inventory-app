import { describe, expect, it, vi } from 'vitest'

import { Database } from '../../src/core/database.js'

/**
 * resolveContextIds must return the contexts in the projects' order: callers
 * pair contextIds[i] with projectIds[i], while the underlying `IN (...)` query
 * gives no ordering guarantee — the DB is free to return rows in any order.
 */
describe('Database.resolveContextIds', () => {
  it('returns each project context in project order even when the DB returns rows in another order', async () => {
    const db = new Database()
    const query = vi.spyOn(db, 'query').mockResolvedValue([
      // DB order deliberately reversed vs the argument order below
      { id: 'epm-uuid', context_id: 'epm-ctx-uuid' },
      { id: 'isl-uuid', context_id: 'isl-ctx-uuid' },
    ])

    const ids = await db.resolveContextIds(['isl-uuid', 'epm-uuid'])

    expect(ids).toEqual(['isl-ctx-uuid', 'epm-ctx-uuid'])
    // By the projects' ids: no legacy key is read.
    expect(query.mock.calls[0]?.[0]).not.toContain('backward_compatibility')
  })

  it('throws for a project that is missing or has no context', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([
      { id: 'isl-uuid', context_id: 'isl-ctx-uuid' },
      { id: 'epm-uuid', context_id: null },
    ])

    await expect(db.resolveContextIds(['isl-uuid', 'epm-uuid', 'iam-uuid'])).rejects.toThrow(
      'Projects not found, or without a context: epm-uuid, iam-uuid'
    )
  })
})
