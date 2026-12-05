import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
import { loadSiteInstance, parseLanguages } from '../../src/core/site-instance.js'
import { withoutExtra } from '../../src/minisite/fields-exporter.js'
import { readinessReport } from '../../src/core/readiness.js'

const write = (data: unknown): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'bar-instance-')), 'baroqueart.json')
  writeFileSync(file, JSON.stringify(data))
  return file
}
const PROJECT = '76eaf6c2-8025-53bc-9e39-106803a3917e'
const CONTEXT = 'bba8dd42-7f53-5c86-84af-381717b9508b'

describe('site settings from the instance file (pass 6)', () => {
  it('reads the languages and the short-description context, never a legacy key', () => {
    const site = loadSiteInstance(
      write({
        name: 'Discover Baroque Art',
        project_ids: [PROJECT],
        languages: ['eng'],
        short_description_context_id: CONTEXT,
      })
    )
    expect(site).toEqual({
      name: 'Discover Baroque Art',
      projectIds: [PROJECT],
      languages: ['eng'],
      shortDescriptionContextId: CONTEXT,
    })
  })

  it('needs ISO 639-3 languages and a context UUID', () => {
    expect(parseLanguages(['en'])).toMatch(/ISO 639-3/)
    expect(parseLanguages([])).toMatch(/ISO 639-3/)
    expect(() => loadSiteInstance(write({ name: 'X', project_ids: [PROJECT] }))).toThrow(
      '"languages"'
    )
    expect(() =>
      loadSiteInstance(
        write({
          name: 'X',
          project_ids: [PROJECT],
          languages: ['eng'],
          short_description_context_id: 'mwnf3:projects:EPM',
        })
      )
    ).toThrow('context UUID')
    expect(
      loadSiteInstance(write({ name: 'X', project_ids: [PROJECT], languages: ['eng'] }))
        .shortDescriptionContextId
    ).toBeNull()
  })
})

describe('mini-site collection texts (A12)', () => {
  it('ship without their extra', () => {
    expect(
      withoutExtra({
        title: 'Devotion',
        description: 'D',
        extra: { legacy_exhibition: { exh_link: 'https://…', new_status: 'N' } },
      })
    ).toEqual({ title: 'Devotion', description: 'D' })
  })
})

describe('readiness report (M6)', () => {
  it('counts the details with no parent and the pictures with no project', async () => {
    const query = vi.fn(async (sql: string) => [{ n: sql.includes("type = 'detail'") ? 325 : 24 }])
    const lines = await readinessReport(query as never, [PROJECT])
    expect(lines.map(l => l.count)).toEqual([325, 24])
    expect(query.mock.calls.every(([sql]) => !String(sql).includes('backward_compatibility'))).toBe(
      true
    )
  })
})
