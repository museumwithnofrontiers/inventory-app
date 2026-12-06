import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ExhibitionExporter } from '../../src/exporters/exhibition-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Exhibition } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

/**
 * Epic #1727 phase 2 follow-up: `exhibition.json` carries the exhibition's own
 * `project_id` (UUID). The legacy `mwnf3_project_id`, slug and host no longer
 * ship (pass 8, E2a); the site's settings are its instance file's named fields.
 */
describe('ExhibitionExporter — project_id', () => {
  let outputDir: string

  const exhibition: Exhibition = {
    id: 'exhibition-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:47',
    contextId: null,
    projectId: 'exhcolour-project-uuid',
  }

  const stubDb = (): Database =>
    ({
      query: async () => [],
    }) as unknown as Database

  const context = (db: Database): ExportContext => ({
    db,
    outputDir,
    exhibition,
    themes: [],
    memberItemIds: [],
    itemOwnContextIds: new Map(),
    siteCollectionIds: new Set(),
    exhibitionSites: new Map(),
    homeSites: { byProject: new Map(), bySiteCollection: new Map() },
    baseUrl: 'https://example.test',
    logger: {
      info: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
    } as unknown as Logger,
    siteKey: 'the-use-of-colours-in-art',
    languagesEnabled: [],
    site: {
      hiddenPartnerIds: [],
      hasTimeline: true,
      hasCountryTimeline: false,
      bannerImagePath: 'thematic_gallery/thg_galleries/47/banner.jpg',
      homepageImagePath: null,
      popup: { en: { text: 'Welcome', show: true } },
    },
  })

  const readOutput = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(outputDir, 'exhibition.json'), 'utf-8')) as Record<string, unknown>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'colours-exhibition-exporter-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('carries the exhibition own project_id (UUID) and no legacy site setting', async () => {
    const db = stubDb()
    await new ExhibitionExporter(context(db)).export()

    const output = readOutput()
    expect(output.project_id).toBe('exhcolour-project-uuid')
    for (const key of ['mwnf3_project_id', 'slug', 'legacy_host', 'featured', 'live_date', 'image_path']) {
      expect(output).not.toHaveProperty(key)
    }
  })

  it("takes the site's settings from its instance file's named fields (pass 8, E2a)", async () => {
    await new ExhibitionExporter(context(stubDb())).export()

    const output = readOutput()
    expect(output.has_timeline).toBe(true)
    expect(output.has_country_timeline).toBe(false)
    expect(output.banner_image_path).toBe('thematic_gallery/thg_galleries/47/banner.jpg')
    expect(output.homepage_image_path).toBeNull()
    expect(output.popup_logos).toEqual({ en: 'Welcome' })
    expect(output.popup_logo_show).toEqual({ en: true })
  })

  it('shows every sibling site that exists, Arts in Dialogue (legacy status H) included', async () => {
    const sibling = (id: string, legacyId: number, type: string) => ({
      id,
      backward_compatibility: `mwnf3_thematic_gallery:thg_gallery:${legacyId}`,
      type,
    })
    const db = {
      query: async (sql: string) => {
        if (sql.includes('FROM collections')) {
          return [
            sibling('doubts-uuid', 43, 'gallery'),
            sibling('arts-in-dialogue-uuid', 54, 'exhibition'),
          ]
        }
        return []
      },
    } as unknown as Database
    await new ExhibitionExporter({
      ...context(db),
      siteCollectionIds: new Set(['exhibition-uuid', 'arts-in-dialogue-uuid']),
      exhibitionSites: new Map(),
      homeSites: { byProject: new Map(), bySiteCollection: new Map() },
    }).export()

    const output = readOutput()
    expect(output.hidden).toBe(false)
    const siblings = output.sibling_sites as Array<Record<string, unknown>>
    expect(siblings.map(s => s.id)).toEqual(['arts-in-dialogue-uuid'])
    expect(siblings[0]).toMatchObject({ kind: 'exhibition', hidden: false })
    for (const key of ['slug', 'legacy_host', 'image_path', 'featured', 'live_date']) {
      expect(siblings[0]).not.toHaveProperty(key)
    }
  })

  it('reports null project_id for an exhibition whose instance file names no project', async () => {
    const noProjectExhibition: Exhibition = { ...exhibition, projectId: null }
    const db = stubDb()
    await new ExhibitionExporter({ ...context(db), exhibition: noProjectExhibition }).export()

    const output = readOutput()
    expect(output.project_id).toBeNull()
  })
})

/**
 * Story #1943, pass 8 (E2a): the instance file's `languages_enabled` is the
 * site's languages; legacy's per-language `enabled` flag is not read.
 */
describe('ExhibitionExporter — languages_enabled', () => {
  let outputDir: string

  const exhibition: Exhibition = {
    id: 'exhibition-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:55',
    contextId: null,
    projectId: null,
  }

  const dbWithLanguages = (
    languages: { id: string; backward_compatibility: string }[],
    translations: Record<string, string | null>[] = [],
    items: { id: string; shipped: number }[] = []
  ): Database =>
    ({
      query: async (sql: string, params?: unknown[]) => {
        if (sql.includes('FROM languages')) return languages
        if (sql.includes('FROM collection_translations')) return translations
        if (sql.includes('FROM items WHERE id = ?')) return items.filter(i => params?.includes(i.id))
        return []
      },
    }) as unknown as Database

  const context = (db: Database): ExportContext => ({
    db,
    outputDir,
    exhibition,
    themes: [],
    memberItemIds: [],
    itemOwnContextIds: new Map(),
    siteCollectionIds: new Set(),
    exhibitionSites: new Map(),
    homeSites: { byProject: new Map(), bySiteCollection: new Map() },
    baseUrl: 'https://example.test',
    logger: {
      info: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
    } as unknown as Logger,
    siteKey: 'the-hijaz-railway',
    languagesEnabled: ['en'],
    site: { hiddenPartnerIds: [], hasTimeline: false, hasCountryTimeline: false, bannerImagePath: null, homepageImagePath: null, popup: {} },
  })

  const readOutput = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(outputDir, 'exhibition.json'), 'utf-8')) as Record<string, unknown>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'hijaz-exhibition-exporter-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('takes languages_enabled from the instance file', async () => {
    const db = dbWithLanguages(
      [{ id: 'eng', backward_compatibility: 'en' }, { id: 'deu', backward_compatibility: 'de' }],
      [
        { collection_id: 'exhibition-uuid', language_id: 'deu', title: 'Titel', description: null },
        { collection_id: 'exhibition-uuid', language_id: 'eng', title: 'Title', description: null },
      ]
    )

    await new ExhibitionExporter(context(db)).export()

    expect(readOutput().languages).toEqual(['de', 'en'])
    expect(readOutput().languages_enabled).toEqual(['en'])
  })

  it('rejects an override code the exhibition does not know', async () => {
    const db = dbWithLanguages([{ id: 'eng', backward_compatibility: 'en' }])

    await expect(
      new ExhibitionExporter({ ...context(db), languagesEnabled: ['xx'] }).export()
    ).rejects.toThrow('xx')
  })

  it("takes the subtitle, headline, introduction and banner caption from the collection's own columns (pass 6)", async () => {
    const db = dbWithLanguages(
      [{ id: 'eng', backward_compatibility: 'en' }],
      [{
        collection_id: 'exhibition-uuid', language_id: 'eng', title: 'Title',
        subtitle: 'Memories', quote: 'Welcome', introduction: null, cover_caption: 'Bridal cushions',
      }]
    )

    await new ExhibitionExporter(context(db)).export()

    const out = readOutput()
    expect(out.subtitles).toEqual({ en: 'Memories' })
    expect(out.headlines).toEqual({ en: 'Welcome' })
    expect(out.abouts).toEqual({})
    expect(out.banner_captions).toEqual({ en: 'Bridal cushions' })
  })

  it("names the cover item as the banner's item, and the instance's home page item by id, never by a legacy key", async () => {
    const db = dbWithLanguages(
      [{ id: 'eng', backward_compatibility: 'en' }],
      [],
      [{ id: 'cover-uuid', shipped: 1 }, { id: 'home-uuid', shipped: 1 }, { id: 'draft-uuid', shipped: 0 }]
    )

    await new ExhibitionExporter({ ...context(db), exhibition: { ...exhibition, coverItemId: 'cover-uuid' } }).export()
    expect(readOutput().banner_item_id).toBe('cover-uuid')
    expect(readOutput().homepage_item_id).toBe('cover-uuid')

    await new ExhibitionExporter({
      ...context(db),
      exhibition: { ...exhibition, coverItemId: 'draft-uuid' },
      homepageItemId: 'home-uuid',
    }).export()
    expect(readOutput().banner_item_id).toBeNull()
    expect(readOutput().homepage_item_id).toBe('home-uuid')
  })
})
