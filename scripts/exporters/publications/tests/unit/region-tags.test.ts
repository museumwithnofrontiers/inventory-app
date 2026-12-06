import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Database } from '../../src/core/database.js'
import { PublicationExporter } from '../../src/exporters/publication-exporter.js'
import { REGION_TAG_CATEGORY, TagExporter } from '../../src/exporters/tag-exporter.js'
import { contextWith, scopeWith } from './support.js'

/**
 * A book's region is a `region` tag since R1 (pass 10), once `extra.region`.
 * The package has shipped no region since pass 3, so the tag ships nowhere:
 * neither in tags.json nor in a publication's tag_ids.
 */
describe('a book’s region tag', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'publications-region-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))

  function recordingDb(answers: [string, unknown[]][]): { db: Database; calls: { sql: string; params: unknown[] }[] } {
    const calls: { sql: string; params: unknown[] }[] = []
    const db = {
      query: async (sql: string, params: unknown[] = []) => {
        calls.push({ sql, params })
        for (const [fragment, rows] of answers) if (sql.includes(fragment)) return rows
        return []
      },
    } as unknown as Database
    return { db, calls }
  }

  it('is left out of tags.json', async () => {
    const { db, calls } = recordingDb([
      ['FROM languages', [{ id: 'eng', backward_compatibility: 'en' }]],
      ['FROM publication_tag', [{ id: 's1', internal_name: 'architecture', category: 'subject', language_id: 'eng', description: 'Architecture' }]],
    ])
    await new TagExporter(contextWith(db, outputDir, scopeWith({ publicationIds: ['p1'] }))).export()
    const query = calls.find(c => c.sql.includes('FROM publication_tag'))!
    expect(query.sql).toContain('t.category IS NULL OR t.category <> ?')
    expect(query.params).toEqual(['p1', REGION_TAG_CATEGORY])
    expect(REGION_TAG_CATEGORY).toBe('region')
    expect(JSON.parse(readFileSync(join(outputDir, 'tags.json'), 'utf-8'))).toEqual([
      { id: 's1', internal_name: 'architecture', category: 'subject', language: 'en', description: 'Architecture' },
    ])
  })

  it("is left out of a publication's tag_ids", async () => {
    const { db, calls } = recordingDb([])
    await new PublicationExporter(contextWith(db, outputDir, scopeWith({ publicationIds: ['p1'] }))).export()
    const query = calls.find(c => c.sql.includes('FROM publication_tag'))!
    expect(query.sql).toContain('JOIN tags t ON t.id = pt.tag_id')
    expect(query.sql).toContain('t.category IS NULL OR t.category <> ?')
    expect(query.params).toEqual(['p1', REGION_TAG_CATEGORY])
  })
})
