import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ItemExporter } from '../../src/exporters/item-exporter.js'
import { compareRelated } from '../../src/core/order.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'
import { TEST_SITE } from './site.js'

/**
 * The links between records carry no order of their own yet
 * (inventory-app#2791), and the related records are not ordered by their
 * legacy keys: monuments before objects, then by country, holding partner and
 * name (src/core/order.ts).
 */
describe('ItemExporter — related records in inventory order', () => {
  let outputDir: string

  const item = (id: string, type: string, country: string | null, partner: string | null, name: string) => ({
    id,
    type,
    internal_name: name,
    // A legacy key that would order them otherwise: it must not be read.
    backward_compatibility: `mwnf3:objects:ISL:zz:Mus99:${id.length}`,
    parent_id: null,
    partner_id: partner,
    country_id: country,
    collection_id: null,
    project_id: 'isl-project-uuid',
    owner_reference: null,
    mwnf_reference: null,
    start_date: null,
    end_date: null,
    display_order: null,
    latitude: null,
    longitude: null,
  })

  const items = [
    item('a-source', 'object', 'egy', 'p-cairo', 'Source'),
    item('b-object-tun-zitouna', 'object', 'tun', 'p-zitouna', 'Lamp'),
    item('c-object-tun-bardo-bowl', 'object', 'tun', 'p-bardo', 'bowl'),
    item('d-monument-jor', 'monument', 'jor', 'p-amman', 'Qasr'),
    item('e-object-no-country', 'object', null, null, 'Coin'),
    item('f-object-tun-bardo-amulet', 'object', 'tun', 'p-bardo', 'Amulet'),
  ]

  const partners = [
    { id: 'p-cairo', internal_name: 'Museum of Islamic Art, Cairo' },
    { id: 'p-zitouna', internal_name: 'Zitouna Mosque' },
    { id: 'p-bardo', internal_name: 'Bardo National Museum' },
    { id: 'p-amman', internal_name: 'Department of Antiquities' },
  ]

  let linkQuery: { sql: string; params: unknown[] } | null = null

  const stubDb = (): Database =>
    ({
      query: async (sql: string, params: unknown[] = []) => {
        if (sql.includes('FROM languages')) return [{ id: 'eng' }]
        if (sql.includes('ORDER BY type, display_order, internal_name')) return items
        if (sql.includes('FROM partners WHERE id IN')) return partners
        if (sql.includes('FROM item_item_links')) {
          linkQuery = { sql, params }
          return items
            .filter(target => target.id !== 'a-source')
            .map(target => ({
              source_id: 'a-source',
              target_id: target.id,
              language_id: null,
              justification: null,
            }))
        }
        return []
      },
    }) as unknown as Database

  const context = (db: Database): ExportContext => ({
    db,
    outputDir,
    projectIds: ['isl-project-uuid'],
    contextIds: ['isl-context-uuid'],
    site: TEST_SITE,
    siteCollectionIds: [],
    baseUrl: 'https://example.test',
    logger: {
      info: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
    } as unknown as Logger,
  })

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'islamicart-item-related-order-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('lists an item’s related records by type, country, partner and name', async () => {
    await new ItemExporter(context(stubDb())).export()

    const written = JSON.parse(readFileSync(join(outputDir, 'items.json'), 'utf-8')) as Array<{
      id: string
      related_items: Array<{ id: string }>
    }>
    const source = written.find(row => row.id === 'a-source')!
    expect(source.related_items.map(row => row.id)).toEqual([
      'd-monument-jor',
      'e-object-no-country',
      'f-object-tun-bardo-amulet',
      'c-object-tun-bardo-bowl',
      'b-object-tun-zitouna',
    ])
  })

  it("takes only the site's own links: its contexts, the default context or none", async () => {
    await new ItemExporter(context(stubDb())).export()

    expect(linkQuery!.sql).toMatch(/iil\.context_id IS NULL/)
    expect(linkQuery!.sql).toMatch(/iil\.context_id IN \(\?\)/)
    expect(linkQuery!.sql).toMatch(/FROM contexts WHERE is_default = 1/)
    expect(linkQuery!.params.at(-1)).toBe('isl-context-uuid')
  })

  it('compares names case-insensitively, and breaks a full tie by id', () => {
    const key = (id: string, name: string) => ({ id, type: 'object', country_id: 'tun', partner_name: 'Bardo', internal_name: name })
    expect(compareRelated(key('x', 'bowl'), key('y', 'Cup'))).toBeLessThan(0)
    expect(compareRelated(key('x', 'Bowl'), key('y', 'Bowl'))).toBeLessThan(0)
    expect(compareRelated(key('y', 'Bowl'), key('x', 'Bowl'))).toBeGreaterThan(0)
  })
})
