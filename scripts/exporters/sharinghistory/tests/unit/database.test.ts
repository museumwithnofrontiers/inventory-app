import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'

import { Database } from '../../src/core/database.js'
import { instanceProjectIds } from '../../src/core/site.js'

/**
 * The export finds its projects in its instance file and each project's
 * context through `projects.context_id`: no legacy project key.
 */
describe('instanceProjectIds', () => {
  it('reads the project ids the instance file names', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sh-instances-'))
    writeFileSync(
      join(dir, 'sharinghistory.json'),
      JSON.stringify({ kind: 'standalone', slug: 'sharinghistory', project_ids: ['0f031e22-6dc6-5ce6-b94b-9bb88345140c'] })
    )
    expect(instanceProjectIds(dir)).toEqual(['0f031e22-6dc6-5ce6-b94b-9bb88345140c'])
  })

  it('refuses an instance file without project ids', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sh-instances-'))
    writeFileSync(join(dir, 'sharinghistory.json'), JSON.stringify({ kind: 'standalone', slug: 'sharinghistory' }))
    expect(() => instanceProjectIds(dir)).toThrow('project_ids')
  })

  it('names the Sharing History project in the real instance file', () => {
    expect(instanceProjectIds()).toEqual(['0f031e22-6dc6-5ce6-b94b-9bb88345140c'])
  })
})

describe('Database.resolveContextIds', () => {
  it('returns each project context in argument order, whatever order the DB returns', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query').mockResolvedValue([
      { id: 'p2', context_id: 'c2' },
      { id: 'p1', context_id: 'c1' },
    ])

    expect(await db.resolveContextIds(['p1', 'p2'])).toEqual(['c1', 'c2'])
    expect(querySpy).toHaveBeenCalledWith(expect.stringContaining('FROM projects'), ['p1', 'p2'])
  })

  it('throws when a project is missing or has no context', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([{ id: 'p1', context_id: null }])

    await expect(db.resolveContextIds(['p1', 'p2'])).rejects.toThrow('Projects not found: p2')
    await expect(db.resolveContextIds(['p1'])).rejects.toThrow('Projects without a context: p1')
  })
})
