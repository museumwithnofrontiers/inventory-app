import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { FACET_CATEGORIES, TagExporter } from '../../src/exporters/tag-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Gallery } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

/**
 * The facets are the tags of the five facet categories, as the category says.
 * Since the pass 6 re-import (M4d) no material tag comes from a record's
 * Material(s) line, so no legacy key is needed to tell the galleries' own
 * labels apart. An old search address's tag value is mapped by the site
 * (src/legacyPaths.js `tags`), so the package carries no legacy tag id.
 */
describe('TagExporter', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'gallery-tags-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))

  it('selects by category, reads no legacy key and ships no legacy tag id', async () => {
    const asked: { sql: string; params: unknown[] }[] = []
    const db = {
      query: async (sql: string, params: unknown[] = []) => {
        asked.push({ sql, params })
        return [
          {
            id: 'tag-1',
            internal_name: 'material_1a59',
            category: 'material',
            description: 'Carnelian',
            backward_compatibility: 'thg:tags:material_1a59',
          },
        ]
      },
    } as unknown as Database
    const context = {
      db,
      outputDir,
      siteKey: 'amulets',
      gallery: { id: 'g' } as Gallery,
      memberItemIds: ['item-1'],
      itemOwnContextIds: new Map(),
      siteCollectionIds: new Set(),
      homeSites: { byProject: new Map(), bySiteCollection: new Map(), exhibitionSites: new Map() },
      baseUrl: 'https://example.test',
      logger: { info: () => {}, success: () => {}, warning: () => {}, error: () => {} } as unknown as Logger,
    } as ExportContext
    await new TagExporter(context).export()

    expect(asked[0]!.sql).not.toContain('backward_compatibility LIKE')
    expect(asked[0]!.params).toEqual(['item-1', ...FACET_CATEGORIES])
    const tags = JSON.parse(readFileSync(join(outputDir, 'tags.json'), 'utf-8')) as Record<string, unknown>[]
    expect(tags).toEqual([
      {
        id: 'tag-1',
        backward_compatibility: 'thg:tags:material_1a59',
        category: 'material',
        label: 'Carnelian',
      },
    ])
  })
})
