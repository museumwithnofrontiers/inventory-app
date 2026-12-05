import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ItemExporter, legacyKeyOrder } from '../../src/exporters/item-exporter.js'
import { LegacyPathsExporter, itemLegacyPath, partnerLegacyPath } from '../../src/exporters/legacy-paths-exporter.js'
import { siteItemUrl } from '../../src/core/site-urls.js'
import { setSiteProjects } from '../../../shared/site-configuration.mjs'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Gallery } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

// Pass 3 of the thematic galleries' readiness work: fields that let the
// viewer stop reading `backward_compatibility` (V3, V6, V9, V13).

const gallery: Gallery = {
  id: 'gallery-uuid',
  backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:1',
  slug: 'ceramics',
  host: null,
  mwnf3ProjectId: null,
  projectId: 'galleries-project-uuid',
  anchor: {},
  chrome: {},
}

interface Row {
  id: string
  country_id: string | null
  partner_id: string | null
  project_id: string | null
  display_order: number | null
  internal_name?: string
}

const itemRow = (row: Row) => ({
  type: 'object',
  internal_name: row.id,
  backward_compatibility: null,
  parent_id: null,
  owner_reference: null,
  mwnf_reference: null,
  start_date: null,
  end_date: null,
  latitude: null,
  longitude: null,
  ...row,
})

describe('ItemExporter — pass 3 fields', () => {
  let outputDir: string

  const rows: Row[] = [
    { id: 'i-jor-2', country_id: 'jor', partner_id: 'p-amman', project_id: 'epm-uuid', display_order: 2 },
    { id: 'i-egy', country_id: 'egy', partner_id: 'p-cairo', project_id: 'isl-uuid', display_order: null },
    { id: 'i-jor-1', country_id: 'jor', partner_id: 'p-amman', project_id: 'galleries-project-uuid', display_order: 1 },
    { id: 'i-jor-b', country_id: 'jor', partner_id: 'p-aqaba', project_id: null, display_order: null },
  ]

  const stubDb = (): Database =>
    ({
      query: async (sql: string) => {
        if (sql.includes('ORDER BY type, display_order, internal_name')) return rows.map(itemRow)
        if (sql.includes('FROM country_translations')) {
          return [
            { id: 'egy', name: 'Egypt' },
            { id: 'jor', name: 'Jordan' },
          ]
        }
        if (sql.includes('FROM partner_translations') && sql.includes("language_id = 'eng'")) {
          return [
            { id: 'p-amman', name: 'Amman Museum' },
            { id: 'p-aqaba', name: 'aqaba museum' },
            { id: 'p-cairo', name: 'Cairo Museum' },
          ]
        }
        if (sql.includes('FROM item_item_links')) {
          return [
            {
              source_id: 'i-egy', target_id: 'out-isl', target_type: 'object', target_backward_compatibility: null,
              target_project_id: 'isl-uuid', language_id: null, justification: null,
            },
            {
              source_id: 'i-egy', target_id: 'i-jor-1', target_type: 'object', target_backward_compatibility: null,
              target_project_id: 'galleries-project-uuid', language_id: null, justification: null,
            },
          ]
        }
        return []
      },
    }) as unknown as Database

  const context = (db: Database): ExportContext => ({
    db,
    outputDir,
    siteKey: 'ceramics',
    gallery,
    memberItemIds: rows.map(row => row.id),
    itemOwnContextIds: new Map(),
    siteCollectionIds: new Set(),
    homeSites: {
      byProject: new Map([['isl-uuid', 'islamicart']]),
      bySiteCollection: new Map([['ceramics-collection', 'ceramics']]),
      exhibitionSites: new Map(),
    },
    noticeProjectIds: ['epm-uuid'],
    baseUrl: 'https://example.test',
    logger: { info: () => {}, success: () => {}, warning: () => {}, error: () => {} } as unknown as Logger,
  })

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'ceramics-pass3-'))
    setSiteProjects(new Map([['ceramics-collection', 'galleries-project-uuid']]))
  })

  afterEach(() => {
    setSiteProjects(null)
    rmSync(outputDir, { recursive: true, force: true })
  })

  async function exported(): Promise<Map<string, Record<string, unknown>>> {
    await new ItemExporter(context(stubDb())).export()
    const items = JSON.parse(readFileSync(join(outputDir, 'items.json'), 'utf-8')) as Array<Record<string, unknown>>
    return new Map(items.map(item => [String(item.id), item]))
  }

  it('ranks by English country name, partner name (case aside), then Display order', async () => {
    const items = await exported()
    expect(items.get('i-egy')?.sort_key).toBe(0)
    expect(items.get('i-jor-1')?.sort_key).toBe(1)
    expect(items.get('i-jor-2')?.sort_key).toBe(2)
    expect(items.get('i-jor-b')?.sort_key).toBe(3)
  })

  it("flags the notice for the instance's notice projects only", async () => {
    const items = await exported()
    expect(items.get('i-jor-2')?.notice).toBe(true)
    expect(items.get('i-jor-1')?.notice).toBe(false)
    expect(items.get('i-jor-b')?.notice).toBe(false)
  })

  it("links an item to its page on its project's home site, unless that home is this site", async () => {
    const items = await exported()
    expect(items.get('i-egy')?.source_url).toBe(siteItemUrl('islamicart', 'i-egy'))
    expect(items.get('i-egy')?.source_url).toBeTruthy()
    expect(items.get('i-jor-1')?.source_url).toBeNull()
    expect(items.get('i-jor-2')?.source_url).toBeNull()
    expect(items.get('i-jor-b')?.source_url).toBeNull()
  })

  it('links an outside related item to its home site, and a member to nothing', async () => {
    const items = await exported()
    const related = items.get('i-egy')?.related_items as Array<Record<string, unknown>>
    expect(related.find(entry => entry.id === 'out-isl')?.url).toBe(siteItemUrl('islamicart', 'out-isl'))
    expect(related.find(entry => entry.id === 'i-jor-1')?.url).toBeNull()
  })
})

describe('legacyKeyOrder', () => {
  it("orders legacy keys as the viewer did: numbers as numbers, keyless last", () => {
    expect(legacyKeyOrder('mwnf3:objects:ISL:uk:Mus04:2', 'mwnf3:objects:ISL:uk:Mus04:10')).toBeLessThan(0)
    expect(legacyKeyOrder('mwnf3:objects:ISL:uk:Mus04:2', 'mwnf3:objects:ISL:uk:Mus04:2')).toBe(0)
    expect(legacyKeyOrder('mwnf3:objects:ISL:uk:Mus04:2', null)).toBeLessThan(0)
    expect(legacyKeyOrder(null, 'mwnf3:objects:ISL:uk:Mus04:2')).toBeGreaterThan(0)
    expect(legacyKeyOrder(null, null)).toBe(0)
  })
})

describe('legacy_paths.json', () => {
  let outputDir: string

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'ceramics-legacy-paths-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))

  it("spells a partner's address as the /partner/:country/:id route does", () => {
    expect(partnerLegacyPath('mwnf3:museums:Mus21:ua')).toBe('ua/Mus21')
    expect(partnerLegacyPath('mwnf3_sharing_history:sh_partners:at_01_d')).toBe('at/at_01_d')
    expect(partnerLegacyPath('mwnf3:museums:Mus21')).toBeNull()
    expect(partnerLegacyPath(null)).toBeNull()
  })

  it("spells an item's address as its dbUid path, lower case", () => {
    expect(itemLegacyPath('mwnf3:objects:ISL:dz:Mus01:24')).toBe('mwnf3/objects/isl/dz/mus01/24')
    expect(itemLegacyPath('mwnf3:objects::dz')).toBeNull()
    expect(itemLegacyPath(null)).toBeNull()
  })

  it('maps the partners and items the package wrote, keys sorted', async () => {
    writeFileSync(join(outputDir, 'partners.json'), JSON.stringify([
      { id: 'p-1', backward_compatibility: 'mwnf3:museums:Mus07:ch' },
      { id: 'p-2', backward_compatibility: null },
    ]))
    writeFileSync(join(outputDir, 'items.json'), JSON.stringify([
      { id: 'i-2', backward_compatibility: 'mwnf3:objects:GALLERIES:ch:Mus07:2' },
      { id: 'i-1', backward_compatibility: 'mwnf3:objects:GALLERIES:ch:Mus07:10' },
      { id: 'i-3' },
    ]))
    const result = await new LegacyPathsExporter({
      db: {} as Database,
      outputDir,
      siteKey: 'ceramics',
      gallery,
      memberItemIds: [],
      itemOwnContextIds: new Map(),
      siteCollectionIds: new Set(),
      homeSites: { byProject: new Map(), bySiteCollection: new Map(), exhibitionSites: new Map() },
      baseUrl: 'https://example.test',
      logger: { info: () => {}, success: () => {}, warning: () => {}, error: () => {} } as unknown as Logger,
    }).export()

    expect(result).toEqual({ file: 'legacy_paths.json', count: 3 })
    const written = readFileSync(join(outputDir, 'legacy_paths.json'), 'utf-8')
    expect(JSON.parse(written)).toEqual({
      partners: { 'ch/Mus07': 'p-1' },
      items: { 'mwnf3/objects/galleries/ch/mus07/10': 'i-1', 'mwnf3/objects/galleries/ch/mus07/2': 'i-2' },
    })
    expect(Object.keys(JSON.parse(written).items)).toEqual([
      'mwnf3/objects/galleries/ch/mus07/10',
      'mwnf3/objects/galleries/ch/mus07/2',
    ])
  })
})
