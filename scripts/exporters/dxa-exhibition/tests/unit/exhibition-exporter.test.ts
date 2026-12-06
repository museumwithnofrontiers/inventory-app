import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ExhibitionExporter } from '../../src/exporters/exhibition-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Exhibition } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

/**
 * Epic #1727 phase 2 follow-up: `exhibition.json` is the site anchor —
 * itself a `collections` row — and carried only the legacy
 * `mwnf3_project_id`. `manifest.projects` and every other consumer resolving
 * a project by UUID need the exhibition's own `project_id` right here too,
 * next to the legacy key (the UUID was already resolved onto
 * `Exhibition.projectId`, just never copied onto this output).
 */
describe('ExhibitionExporter — project_id', () => {
  let outputDir: string

  const exhibition: Exhibition = {
    id: 'exhibition-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:47',
    contextId: null,
    slug: 'the_use_of_colours_in_art',
    host: 'https://the-use-of-colours-in-art.museumwnf.org',
    mwnf3ProjectId: 'EXHCOLOUR',
    projectId: 'exhcolour-project-uuid',
    anchor: {},
    chrome: {},
    i18n: new Map(),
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
  })

  const readOutput = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(outputDir, 'exhibition.json'), 'utf-8')) as Record<string, unknown>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'colours-exhibition-exporter-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('carries the exhibition own project_id (UUID) alongside the legacy mwnf3_project_id', async () => {
    const db = stubDb()
    await new ExhibitionExporter(context(db)).export()

    const output = readOutput()
    expect(output.mwnf3_project_id).toBe('EXHCOLOUR')
    expect(output.project_id).toBe('exhcolour-project-uuid')
  })

  it('shows every sibling site that exists, Arts in Dialogue (legacy status H) included', async () => {
    const sibling = (id: string, legacyId: number, type: string) => ({
      id,
      backward_compatibility: `mwnf3_thematic_gallery:thg_gallery:${legacyId}`,
      type,
      extra: { thg_gallery: { slug: id } },
    })
    const db = {
      query: async (sql: string) => {
        if (sql.includes('FROM collections')) {
          return [
            sibling('doubts-uuid', 43, 'gallery'),
            sibling('arts-in-dialogue-uuid', 54, 'exhibition'),
          ]
        }
        if (sql.includes('SELECT collection_id, extra')) {
          // A database imported before status was dropped still holds it: not read.
          return [
            { collection_id: 'doubts-uuid', extra: { thg_gallery: { status: 'A' } } },
            { collection_id: 'arts-in-dialogue-uuid', extra: { thg_gallery: { status: 'H', featured: 'A' } } },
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
    expect(siblings[0]).toMatchObject({ kind: 'exhibition', hidden: false, featured: true })
  })

  it('reports null project_id for an exhibition with no mwnf3 project', async () => {
    const noProjectExhibition: Exhibition = { ...exhibition, mwnf3ProjectId: null, projectId: null }
    const db = stubDb()
    await new ExhibitionExporter({ ...context(db), exhibition: noProjectExhibition }).export()

    const output = readOutput()
    expect(output.mwnf3_project_id).toBeNull()
    expect(output.project_id).toBeNull()
  })
})

/**
 * Story #1943: an instance's `languagesEnabled` override is authoritative
 * over `exhibition_i18n.enabled` when set, for a site whose legacy record
 * enables the wrong (or no) languages.
 */
describe('ExhibitionExporter — languages_enabled override', () => {
  let outputDir: string

  const exhibition: Exhibition = {
    id: 'exhibition-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:55',
    contextId: null,
    slug: 'lost_memories',
    host: 'https://exhibitions.museumwnf.org',
    mwnf3ProjectId: 'GalEx5',
    projectId: null,
    anchor: {},
    chrome: {},
    i18n: new Map(),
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
  })

  const readOutput = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(outputDir, 'exhibition.json'), 'utf-8')) as Record<string, unknown>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'hijaz-exhibition-exporter-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('derives languages_enabled from exhibition_i18n.enabled when no override is set', async () => {
    const db = dbWithLanguages(
      [{ id: 'eng', backward_compatibility: 'en' }],
      [{ collection_id: 'exhibition-uuid', language_id: 'eng', title: 'Title', description: null }]
    )
    const enabledExhibition: Exhibition = { ...exhibition, i18n: new Map([['eng', { enabled: 'Y' }]]) }

    await new ExhibitionExporter({ ...context(db), exhibition: enabledExhibition }).export()

    expect(readOutput().languages_enabled).toEqual(['en'])
  })

  it('takes languages_enabled from the instance override, ignoring the legacy enabled flag', async () => {
    const db = dbWithLanguages(
      [{ id: 'eng', backward_compatibility: 'en' }],
      [{ collection_id: 'exhibition-uuid', language_id: 'eng', title: 'Title', description: null }]
    )
    // Legacy enables nothing for this record — the override still ships 'en'.
    const noneEnabledExhibition: Exhibition = { ...exhibition, i18n: new Map([['eng', { enabled: 'N' }]]) }

    await new ExhibitionExporter({
      ...context(db),
      exhibition: noneEnabledExhibition,
      languagesEnabled: ['en'],
    }).export()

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
      exhibition: { ...exhibition, coverItemId: 'draft-uuid', chrome: { homepage_item: 'mwnf#obj#DCA;hr;Mus31;25' } },
      homepageItemId: 'home-uuid',
    }).export()
    expect(readOutput().banner_item_id).toBeNull()
    expect(readOutput().homepage_item_id).toBe('home-uuid')
  })
})
