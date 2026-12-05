import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PartnerExporter } from '../../src/exporters/partner-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { ExportContext, Partner } from '../../src/core/types.js'
import { contextWith, scopeWith } from './support.js'

/**
 * Every dataset's partners.json carries the same five fields — level,
 * parent_id, project_uuids, item_count, featured (decision D4,
 * museumwithnofrontiers/inventory-app#1699). The standalone (project-scoped) exporters
 * already derived level/parent_id/project_uuids from the curated
 * collection_partner hierarchy; these cases pin the two fields this fork
 * adds — item_count and featured — plus their empty defaults, so a partner
 * the hierarchy or the portal flag has nothing to say about still reports a
 * value rather than an absent key.
 */
describe('PartnerExporter — shared partner shape', () => {
  let outputDir: string
  let queries: { sql: string; params: unknown }[]

  const partnerRow = (id: string, name: string) => ({
    id,
    type: 'museum',
    internal_name: name,
    backward_compatibility: `mwnf3:museums:${id}`,
    country_id: 'gbr',
    latitude: null,
    longitude: null,
    map_zoom: 16,
    monument_item_id: null,
    featured: 0,
  })

  const translationRow = (partnerId: string, extra: unknown = null) => ({
    partner_id: partnerId,
    language_id: 'eng',
    name: `Partner ${partnerId}`,
    description: null,
    city_display: null,
    address_notes: null,
    contact_website: null,
    contact_phone: null,
    contact_fax: null,
    contact_email_general: null,
    also_known_as: null,
    extra,
  })

  const stubDb = (rows: {
    partners: unknown[]
    translations: unknown[]
    levels?: unknown[]
    parents?: unknown[]
    itemCounts?: unknown[]
  }): Database =>
    ({
      query: async (sql: string, params?: unknown) => {
        queries.push({ sql, params })
        if (sql.includes('FROM partners p')) return rows.partners
        if (sql.includes('FROM languages')) {
          return [
            { id: 'eng', backward_compatibility: 'en' },
            { id: 'fra', backward_compatibility: 'fr' },
          ]
        }
        if (sql.includes('FROM partner_translations')) return rows.translations
        if (sql.includes('FROM partner_images')) return []
        if (sql.includes('FROM partner_logos')) return []
        if (sql.includes('cp.level, proj.id AS project_id')) return rows.levels ?? []
        if (sql.includes('cp.parent_partner_id IS NOT NULL')) return rows.parents ?? []
        if (sql.includes('AS item_count')) return rows.itemCounts ?? []
        return []
      },
    }) as unknown as Database

  const context = (db: Database): ExportContext =>
    contextWith(
      db,
      outputDir,
      scopeWith({ itemIds: ['item-1', 'item-2'], projectIds: ['project-awe'] })
    )

  const readOutput = (): Partner[] =>
    JSON.parse(readFileSync(join(outputDir, 'partners.json'), 'utf-8')) as Partner[]

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'travels-partners-'))
    queries = []
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('sums item_count over the shipped items, as items.json has them', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
      itemCounts: [{ partner_id: 'partner-a', item_count: 3 }],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()
    expect(output[0]?.item_count).toBe(3)

    const itemCountQuery = queries.find(q => q.sql.includes('AS item_count'))
    expect(itemCountQuery?.sql).toContain("type IN ('object', 'monument', 'detail')")
    expect(itemCountQuery?.sql).toContain('WHERE id IN')
  })

  // A trail names its "Starting point" museum, which ships whether or not it
  // holds a shipped monument.
  it("ships the trails' starting points next to the holders of shipped items", async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
    })
    await new PartnerExporter(
      contextWith(
        db,
        outputDir,
        scopeWith({ itemIds: ['item-1'], partnerIds: ['partner-start'] })
      )
    ).export()

    const partnerQuery = queries.find(q => q.sql.includes('FROM partners p'))
    expect(partnerQuery?.sql).toContain('SELECT partner_id FROM items WHERE id IN (?)')
    expect(partnerQuery?.sql).toContain('OR p.id IN (?)')
    expect(partnerQuery?.params).toEqual(['item-1', 'partner-start'])
  })

  it('reads the starting points alone when no item is shipped', async () => {
    const db = stubDb({ partners: [], translations: [] })
    await new PartnerExporter(
      contextWith(db, outputDir, scopeWith({ partnerIds: ['partner-start'] }))
    ).export()

    const partnerQuery = queries.find(q => q.sql.includes('FROM partners p'))
    expect(partnerQuery?.sql).not.toContain('SELECT partner_id FROM items')
    expect(partnerQuery?.params).toEqual(['partner-start'])
  })

  it('defaults item_count to 0 for a partner holding no exported item', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
      itemCounts: [],
    })
    await new PartnerExporter(context(db)).export()

    expect(readOutput()[0]?.item_count).toBe(0)
  })

  it("reads featured from the partner's own flag, not from extra", async () => {
    const db = stubDb({
      partners: [{ ...partnerRow('partner-a', 'A'), featured: 1 }, partnerRow('partner-b', 'B')],
      translations: [translationRow('partner-a'), translationRow('partner-b', { portal_display: 'y' })],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()
    expect(output.find(p => p.id === 'partner-a')?.featured).toBe(true)
    expect(output.find(p => p.id === 'partner-b')?.featured).toBe(false)
    expect(queries.find(q => q.sql.includes('FROM partners p'))?.sql).toContain('p.featured')
  })

  it('defaults featured to false when the extra has no portal flag at all', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
    })
    await new PartnerExporter(context(db)).export()

    expect(readOutput()[0]?.featured).toBe(false)
  })

  it('reads no contact person or website from extra (legacy keys)', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [
        translationRow('partner-a', {
          contact_person_1: { name: 'Jane Curator' },
          urls: [{ url: 'https://example.test/more' }],
        }),
      ],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()[0]
    expect(output?.contact_persons).toEqual([])
    expect(output?.additional_urls).toEqual([])
    expect(queries.find(q => q.sql.includes('FROM partner_translations'))?.sql).not.toMatch(/backward_compatibility/)
  })

  it('lists the languages each partner has a translation in, sorted', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A'), partnerRow('partner-b', 'B')],
      translations: [
        { ...translationRow('partner-a'), language_id: 'fra' },
        translationRow('partner-a'),
      ],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()
    expect(output.find(p => p.id === 'partner-a')?.languages).toEqual(['en', 'fr'])
    // No translation at all: an empty list, never an absent key
    expect(output.find(p => p.id === 'partner-b')?.languages).toEqual([])
  })

  it('ships the partner fax in its translations, next to the phone', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [
        {
          ...translationRow('partner-a'),
          contact_phone: '+34 91 577 79 12',
          contact_fax: '+34 91 431 68 40',
        },
      ],
    })
    await new PartnerExporter(context(db)).export()

    const en = JSON.parse(
      readFileSync(join(outputDir, 'translations', 'partners.en.json'), 'utf-8')
    ) as Record<string, Record<string, string>>
    expect(en['partner-a']).toMatchObject({ phone: '+34 91 577 79 12', fax: '+34 91 431 68 40' })
    expect(queries.find(q => q.sql.includes('FROM partner_translations'))?.sql).toContain(
      'contact_fax'
    )
  })

  // G19: legacy shows a museum's other name, directions and opening hours when
  // a monument is the museum: the translation's also_known_as and its visit information.
  it("ships a museum's other name, directions and opening hours, per language", async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [
        {
          ...translationRow('partner-a', { ex_name: 'Not read' }),
          also_known_as: 'Raqqada Museum',
          visit_information_texts: { how_to_reach: 'Bus from Kairouan', opening_hours: '' },
        },
      ],
    })
    await new PartnerExporter(context(db)).export()

    const en = JSON.parse(
      readFileSync(join(outputDir, 'translations', 'partners.en.json'), 'utf-8')
    ) as Record<string, Record<string, string>>
    expect(en['partner-a']).toMatchObject({
      also_known_as: 'Raqqada Museum',
      how_to_reach: 'Bus from Kairouan',
    })
    expect(en['partner-a']).not.toHaveProperty('opening_hours')
  })

  it('lists the contact persons in display order, leaving out the empty ones', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A'), partnerRow('partner-b', 'B')],
      translations: [
        {
          ...translationRow('partner-a'),
          partner_columns_contacts: [
            { order: 2, name: 'Second', title: null, email: null, phone: null, fax: null },
            { order: 1, name: 'First', title: null, email: null, phone: null, fax: null },
          ],
        },
        {
          ...translationRow('partner-b'),
          partner_columns_contacts: [
            { order: 1, name: null, title: null, email: null, phone: null, fax: null },
            { order: 2, name: 'Only the second', title: null, email: null, phone: null, fax: null },
          ],
        },
      ],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()
    const a = output.find(p => p.id === 'partner-a')
    const b = output.find(p => p.id === 'partner-b')
    expect(a?.contact_persons).toEqual([{ name: 'First' }, { name: 'Second' }])
    expect(b?.contact_persons).toEqual([{ name: 'Only the second' }])
    // The list is the only key: contact_person_1/_2 are gone (inventory-app#2007)
    expect(b).not.toHaveProperty('contact_person_1')
    expect(b).not.toHaveProperty('contact_person_2')
  })

  it('reports an empty contact_persons list for a partner with none', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
    })
    await new PartnerExporter(context(db)).export()

    expect(readOutput()[0]?.contact_persons).toEqual([])
  })
  it('reports null level/parent_id and an empty project_uuids for an uncurated partner, and no legacy project_ids key', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [translationRow('partner-a')],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()[0]
    expect(output?.level).toBeNull()
    expect(output?.parent_id).toBeNull()
    expect(output?.project_uuids).toEqual([])
    expect(output).not.toHaveProperty('project_ids')
  })

  it('derives level and parent_id from the curated hierarchy', async () => {
    const db = stubDb({
      partners: [partnerRow('owner', 'Owner museum'), partnerRow('member', 'Member museum')],
      translations: [translationRow('owner'), translationRow('member')],
      levels: [
        { partner_id: 'owner', level: 'partner', project_id: 'project-awe' },
        { partner_id: 'member', level: 'associated_partner', project_id: 'project-awe' },
      ],
      parents: [{ partner_id: 'member', parent_partner_id: 'owner' }],
    })
    await new PartnerExporter(context(db)).export()

    const output = readOutput()
    const owner = output.find(p => p.id === 'owner')
    const member = output.find(p => p.id === 'member')
    expect(owner?.level).toBe('partner')
    expect(owner?.parent_id).toBeNull()
    expect(member?.level).toBe('associated_partner')
    expect(member?.parent_id).toBe('owner')
  })

  // Epic #1727 decision 4: project_uuids ships the raw project UUIDs this
  // partner is curated under. The legacy-key project_ids field it originally
  // shipped alongside (so old and new consumers could never silently misread
  // the array) is gone as of the cleanup wave.
  it('derives project_uuids (raw UUIDs) from the curated hierarchy', async () => {
    const db = stubDb({
      partners: [partnerRow('owner', 'Owner museum')],
      translations: [translationRow('owner')],
      levels: [{ partner_id: 'owner', level: 'partner', project_id: 'project-awe' }],
    })
    await new PartnerExporter(context(db)).export()

    const owner = readOutput().find(p => p.id === 'owner')
    expect(owner?.project_uuids).toEqual(['project-awe'])
    expect(owner).not.toHaveProperty('project_ids')
  })

  it('ships the structured address next to the free-text one', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 'A')],
      translations: [
        { ...translationRow('partner-a'), address_notes: 'Opposite the mosque', address_line_1: '1 Kasbah Street', address_line_2: null, postal_code: '1008' },
      ],
    })
    await new PartnerExporter(context(db)).export()

    const texts = JSON.parse(readFileSync(join(outputDir, 'translations/partners.en.json'), 'utf-8'))
    expect(texts['partner-a']).toMatchObject({ address: 'Opposite the mosque', address_line_1: '1 Kasbah Street', postal_code: '1008' })
    expect(texts['partner-a']).not.toHaveProperty('address_line_2')
    expect(queries.find(q => q.sql.includes('FROM partner_translations'))?.sql).toContain('address_line_1, address_line_2, postal_code')
  })
})
