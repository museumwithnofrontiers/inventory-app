import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ItemExporter } from '../../src/exporters/item-exporter.js'
import { EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE, siteHomeUrl, siteItemUrl } from '../../src/core/site-urls.js'
import { isoCountryCode } from '../../../shared/iso-codes.mjs'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Gallery } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

// Pass 1 of the thematic galleries' readiness work: the package reads the
// model (roots, contexts, instance files, ISO ids), never a legacy key.

describe('site addresses from the instance files', () => {
  it("gives a site's home page in the hash-route form", () => {
    expect(siteHomeUrl('ceramics')).toMatch(/\/ceramics\/#\/$/)
  })

  it("gives an item's page on a site", () => {
    const url = siteItemUrl('ceramics', 'item-uuid')
    expect(url).toMatch(/\/ceramics\/#\//)
    expect(url).toContain('item-uuid')
  })

  it('answers null for a slug no instance file has', () => {
    expect(siteHomeUrl('no-such-site')).toBeNull()
    expect(siteItemUrl(null, 'item-uuid')).toBeNull()
  })
})

describe('iso_code', () => {
  it('derives the lower-case ISO 3166-1 alpha-2 code from the ISO-3 id', () => {
    expect(isoCountryCode('gbr')).toBe('gb')
    expect(isoCountryCode('pse')).toBe('ps')
    expect(isoCountryCode('nope')).toBeNull()
  })
})

const gallery: Gallery = {
  id: 'self-uuid',
  backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:9',
  slug: 'carpets',
  host: null,
  mwnf3ProjectId: 'DCA',
  projectId: 'dca-project-uuid',
  contextId: 'gallery-context-uuid',
  anchor: {},
  chrome: {},
}

const itemRow = (id: string) => ({
  id,
  type: 'object',
  internal_name: id,
  backward_compatibility: null,
  parent_id: null,
  partner_id: null,
  country_id: null,
  project_id: 'isl-project-uuid',
  owner_reference: null,
  mwnf_reference: null,
  start_date: null,
  end_date: null,
  display_order: null,
  latitude: null,
  longitude: null,
})

const translationRow = (contextId: string, name: string) => ({
  item_id: 'item-a',
  language_id: 'eng',
  context_id: contextId,
  name,
  alternate_name: null,
  description: null,
  type: null,
  holder: null,
  owner: null,
  initial_owner: null,
  dates: null,
  location: null,
  dimensions: null,
  place_of_production: null,
  method_for_datation: null,
  method_for_provenance: null,
  provenance: null,
  obtention: null,
  bibliography: null,
  extra: null,
  author_name: null,
  copy_editor_name: null,
  translator_name: null,
  translation_copy_editor_name: null,
})

describe('ItemExporter — pass 1', () => {
  let outputDir: string
  let galleryParams: unknown[] = []

  const stubDb = (rows: { translations?: unknown[]; details?: unknown[] }): Database =>
    ({
      query: async (sql: string, params?: unknown[]) => {
        if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
        if (sql.includes('ORDER BY type, display_order, internal_name')) return ['item-a', 'item-b', 'item-c'].map(itemRow)
        if (sql.includes('ORDER BY it.item_id, it.context_id')) return rows.translations ?? []
        if (sql.includes("d.type = 'detail'")) return rows.details ?? []
        if (sql.includes('FROM collection_item ci')) {
          galleryParams = params ?? []
          return []
        }
        return []
      },
    }) as unknown as Database

  const context = (db: Database, placement = new Map<string, number>()): ExportContext => ({
    db,
    outputDir,
    siteKey: 'carpets',
    gallery,
    memberItemIds: ['item-a', 'item-b', 'item-c'],
    memberPlacementOrder: placement,
    itemOwnContextIds: new Map([['item-a', 'isl-context-uuid']]),
    siteCollectionIds: new Set(['self-uuid']),
    homeSites: { byProject: new Map(), bySiteCollection: new Map(), exhibitionSites: new Map() },
    baseUrl: 'https://example.test',
    logger: { info: () => {}, success: () => {}, warning: () => {}, error: () => {} } as unknown as Logger,
  })

  const readItems = (): Array<Record<string, unknown>> =>
    JSON.parse(readFileSync(join(outputDir, 'items.json'), 'utf-8')) as Array<Record<string, unknown>>

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'pass1-'))
    galleryParams = []
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('puts the members an editor ordered first, in that order, and keeps the rest in item order', async () => {
    await new ItemExporter(context(stubDb({}), new Map([['item-c', 1], ['item-b', 2]]))).export()
    expect(readItems().map(i => i.id)).toEqual(['item-c', 'item-b', 'item-a'])
  })

  it('keeps the item order when no placement is ordered', async () => {
    await new ItemExporter(context(stubDb({}))).export()
    expect(readItems().map(i => i.id)).toEqual(['item-a', 'item-b', 'item-c'])
  })

  it("ships a member's details with their names, and an empty list for the others", async () => {
    const details = [
      { id: 'det-1', parent_id: 'item-a', internal_name: 'Portal', display_order: 1, language_id: 'eng', name: 'Portal' },
      { id: 'det-1', parent_id: 'item-a', internal_name: 'Portal', display_order: 1, language_id: 'eng', name: 'Other context' },
      { id: 'det-2', parent_id: 'item-a', internal_name: 'Dome', display_order: 2, language_id: null, name: null },
    ]
    await new ItemExporter(context(stubDb({ details }))).export()
    const byId = new Map(readItems().map(i => [i.id, i]))
    expect(byId.get('item-a')!.details).toEqual([
      { id: 'det-1', internal_name: 'Portal', display_order: 1, names: { en: 'Portal' } },
      { id: 'det-2', internal_name: 'Dome', display_order: 2, names: {} },
    ])
    expect(byId.get('item-b')!.details).toEqual([])
  })

  it("prints the text written in the gallery's own context before the project's", async () => {
    const translations = [translationRow('isl-context-uuid', 'Project text'), translationRow('gallery-context-uuid', 'Gallery text')]
    await new ItemExporter(context(stubDb({ translations }))).export()
    const en = JSON.parse(readFileSync(join(outputDir, 'translations/items.en.json'), 'utf-8')) as Record<string, Record<string, unknown>>
    expect(en['item-a']!.name).toBe('Gallery text')
  })

  it('finds the "On display in" galleries and exhibitions by root purpose, not by legacy key', async () => {
    await new ItemExporter(context(stubDb({}))).export()
    expect(galleryParams.slice(-3)).toEqual([GALLERIES_ROOT_PURPOSE, EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE])
  })
})
