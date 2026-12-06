import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { GalleryExporter } from '../../src/exporters/gallery-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Gallery } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

/**
 * Epic #1727 phase 2 follow-up: `gallery.json` is the site anchor — itself a
 * `collections` row — and carried only the legacy `mwnf3_project_id`.
 * `manifest.projects` and every other consumer resolving a project by UUID
 * need the gallery's own `project_id` right here too, next to the legacy key
 * (the UUID was already resolved onto `Gallery.projectId`, just never copied
 * onto this output).
 */
describe('GalleryExporter — project_id', () => {
  let outputDir: string

  const gallery: Gallery = {
    id: 'gallery-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:9',
    slug: 'carpets',
    projectId: 'dca-project-uuid',
    anchor: {},
    chrome: {},
  }

  const stubDb = (): Database =>
    ({
      query: async () => [],
    }) as unknown as Database

  const context = (db: Database): ExportContext => ({
    db,
    outputDir,
    siteKey: 'carpets',
    gallery,
    memberItemIds: [],
    itemOwnContextIds: new Map(),
    siteCollectionIds: new Set(),
    homeSites: { byProject: new Map(), bySiteCollection: new Map(), exhibitionSites: new Map() },
    baseUrl: 'https://example.test',
    logger: {
      info: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
    } as unknown as Logger,
  })

  const readOutput = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(outputDir, 'gallery.json'), 'utf-8')) as Record<string, unknown>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'carpets-gallery-exporter-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('carries the gallery own project_id (UUID), and no legacy project code or portal flags', async () => {
    const db = stubDb()
    await new GalleryExporter(context(db)).export()

    const output = readOutput()
    for (const key of ['mwnf3_project_id', 'legacy_host', 'featured', 'live_date', 'has_timeline', 'has_country_timeline']) {
      expect(output).not.toHaveProperty(key)
    }
    expect(output.project_id).toBe('dca-project-uuid')
  })

  it('hides a sibling gallery with no website, whatever legacy status it had', async () => {
    const sibling = (id: string, legacyId: number) => ({
      id,
      backward_compatibility: `mwnf3_thematic_gallery:thg_gallery:${legacyId}`,
      extra: { thg_gallery: { slug: id } },
    })
    const db = {
      query: async (sql: string) => {
        if (sql.includes('FROM collections')) {
          return [sibling('glass-uuid', 18), sibling('doubts-uuid', 43)]
        }
        if (sql.includes('SELECT collection_id, extra')) {
          // A database imported before status was dropped still holds it: not read.
          return [
            { collection_id: 'glass-uuid', extra: { thg_gallery: { status: 'H', featured: 'A' } } },
            { collection_id: 'doubts-uuid', extra: { thg_gallery: { status: 'A' } } },
          ]
        }
        return []
      },
    } as unknown as Database
    await new GalleryExporter({
      ...context(db),
      siteCollectionIds: new Set(['gallery-uuid', 'glass-uuid']),
      homeSites: { byProject: new Map(), bySiteCollection: new Map(), exhibitionSites: new Map() },
    }).export()

    const output = readOutput()
    expect(output.hidden).toBe(false)
    const siblings = output.sibling_galleries as Array<Record<string, unknown>>
    expect(siblings.map(s => s.id)).toEqual(['glass-uuid'])
    expect(siblings[0]).toMatchObject({ hidden: false })
    expect(siblings[0]).not.toHaveProperty('featured')
    expect(siblings[0]).not.toHaveProperty('legacy_host')
  })

  it('reports null project_id for a gallery with no mwnf3 project', async () => {
    const noProjectGallery: Gallery = { ...gallery, projectId: null }
    const db = stubDb()
    await new GalleryExporter({ ...context(db), gallery: noProjectGallery }).export()

    const output = readOutput()
    expect(output.project_id).toBeNull()
  })
})
