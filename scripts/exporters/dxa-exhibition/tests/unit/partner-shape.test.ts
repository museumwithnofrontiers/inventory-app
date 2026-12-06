import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PartnerExporter } from '../../src/exporters/partner-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { Exhibition, ExportContext, Partner } from '../../src/core/types.js'
import type { Logger } from '../../src/core/logger.js'

/**
 * Every dataset's partners.json carries the same five fields — level,
 * parent_id, project_uuids, item_count, featured (decision D4,
 * museumwithnofrontiers/inventory-app#1699). This fork already had item_count/featured;
 * these cases pin the three fields it adds — level, parent_id, project_uuids —
 * derived from the same curated collection_partner hierarchy the
 * project-scoped exporters read, scoped to the exhibition's own single
 * project, plus their empty defaults so a partner the hierarchy has nothing
 * to say about still reports a value rather than an absent key.
 */
describe('PartnerExporter — shared partner shape', () => {
  let outputDir: string
  let queries: { sql: string; params: unknown }[]

  const exhibition = (projectId: string | null): Exhibition => ({
    id: 'exhibition-uuid',
    backwardCompatibility: 'mwnf3_thematic_gallery:thg_gallery:47',
    contextId: null,
    projectId,
  })

  const partnerRow = (id: string, itemCount: number) => ({
    id,
    type: 'museum',
    internal_name: `Museum ${id}`,
    backward_compatibility: `mwnf3:museums:${id}`,
    country_id: 'gbr',
    latitude: null,
    longitude: null,
    map_zoom: 16,
    monument_item_id: null,
    item_count: itemCount,
  })

  const translationRow = (partnerId: string) => ({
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
    extra: null,
  })

  const stubDb = (rows: {
    partners: unknown[]
    levels?: unknown[]
    parents?: unknown[]
    heldItems?: unknown[]
    translations?: unknown[]
    ownProjects?: unknown[]
  }): Database =>
    ({
      query: async (sql: string, params?: unknown) => {
        queries.push({ sql, params })
        if (sql.includes('AS own_project_id')) return rows.ownProjects ?? []
        if (sql.includes('FROM partners') && !sql.includes('FROM partner_translations')) return rows.partners
        if (sql.includes('FROM languages')) {
          return [
            { id: 'eng', backward_compatibility: 'en' },
            { id: 'fra', backward_compatibility: 'fr' },
          ]
        }
        if (sql.includes('FROM partner_translations')) {
          return rows.translations ?? rows.partners.map(p => translationRow((p as { id: string }).id))
        }
        if (sql.includes('FROM partner_images')) return []
        if (sql.includes('FROM partner_logos')) return []
        if (sql.includes('cp.parent_partner_id IS NOT NULL')) return rows.parents ?? []
        if (sql.includes("cp.collection_type = 'collection'")) return rows.levels ?? []
        if (sql.includes('AS item_id')) return rows.heldItems ?? []
        return []
      },
    }) as unknown as Database

  const context = (db: Database, projectId: string | null): ExportContext => ({
    db,
    outputDir,
    exhibition: exhibition(projectId),
    themes: [],
    memberItemIds: ['item-a', 'item-b'],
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
    languagesEnabled: ['en'],
    site: { hiddenPartnerIds: [], hasTimeline: false, hasCountryTimeline: false, bannerImagePath: null, homepageImagePath: null, popup: {} },
  })

  const readOutput = (): Partner[] =>
    JSON.parse(readFileSync(join(outputDir, 'partners.json'), 'utf-8')) as Partner[]

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'colours-partner-shape-'))
    queries = []
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it('reports null level/parent_id and empty project_uuids for an uncurated partner with no held item, and no legacy project_ids key', async () => {
    const db = stubDb({ partners: [partnerRow('partner-a', 0)] })
    await new PartnerExporter(context(db, null)).export()

    const output = readOutput()[0]
    expect(output?.level).toBeNull()
    expect(output?.parent_id).toBeNull()
    expect(output?.project_uuids).toEqual([])
    expect(output).not.toHaveProperty('project_ids')
  })

  it('lists the languages each partner has a translation in, sorted', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 1), partnerRow('partner-b', 1)],
      translations: [{ ...translationRow('partner-a'), language_id: 'fra' }, translationRow('partner-a')],
    })
    await new PartnerExporter(context(db, null)).export()

    const output = readOutput()
    expect(output.find(p => p.id === 'partner-a')?.languages).toEqual(['en', 'fr'])
    // No translation at all: an empty list, never an absent key
    expect(output.find(p => p.id === 'partner-b')?.languages).toEqual([])
  })

  it('ships the partner fax in its translations, next to the phone', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 1)],
      translations: [{ ...translationRow('partner-a'), contact_phone: '+34 91 577 79 12', contact_fax: '+34 91 431 68 40' }],
    })
    await new PartnerExporter(context(db, null)).export()

    const en = JSON.parse(readFileSync(join(outputDir, 'translations', 'partners.en.json'), 'utf-8')) as Record<string, Record<string, string>>
    expect(en['partner-a']).toMatchObject({ phone: '+34 91 577 79 12', fax: '+34 91 431 68 40' })
    expect(queries.find(q => q.sql.includes('FROM partner_translations'))?.sql).toContain('contact_fax')
  })

  // Pass 6: the partner's contacts (partner_contacts), every one in display order (shared partnerContacts).
  it('lists the contact persons in display order, leaving out the empty ones', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 1), partnerRow('partner-b', 1)],
      translations: [
        { ...translationRow('partner-a'), partner_columns_contacts: JSON.stringify([{ order: 2, name: 'Second' }, { order: 1, name: 'First' }]) },
        { ...translationRow('partner-b'), partner_columns_contacts: JSON.stringify([{ order: 1, name: null }, { order: 2, name: 'Only the second' }]) },
      ],
    })
    await new PartnerExporter(context(db, null)).export()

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
    const db = stubDb({ partners: [partnerRow('partner-a', 1)], translations: [translationRow('partner-a')] })
    await new PartnerExporter(context(db, null)).export()

    expect(readOutput()[0]?.contact_persons).toEqual([])
  })
  it('derives level and parent_id from the curated hierarchy (parent_partner_id, M16 J2)', async () => {
    const db = stubDb({
      partners: [partnerRow('owner', 2), partnerRow('member', 0)],
      levels: [
        { partner_id: 'owner', level: 'partner' },
        { partner_id: 'member', level: 'associated_partner' },
      ],
      parents: [{ partner_id: 'member', parent_partner_id: 'owner' }],
    })
    await new PartnerExporter(context(db, 'project-colour-uuid')).export()

    const output = readOutput()
    const owner = output.find(p => p.id === 'owner')
    const member = output.find(p => p.id === 'member')
    expect(owner?.level).toBe('partner')
    expect(owner?.parent_id).toBeNull()
    expect(member?.level).toBe('associated_partner')
    expect(member?.parent_id).toBe('owner')
  })

  it('scopes the hierarchy query to the exhibition own single project, not a list', async () => {
    const db = stubDb({ partners: [partnerRow('partner-a', 1)] })
    await new PartnerExporter(context(db, 'project-colour-uuid')).export()

    const levelQuery = queries.find(q => q.sql.includes("cp.collection_type = 'collection'") && !q.sql.includes('AS own_project_id') && !q.sql.includes('LEFT JOIN items'))
    expect(levelQuery?.sql).toContain('proj.id = ?')
    expect(levelQuery?.sql).not.toContain('proj.id IN')
  })

  it('skips the hierarchy query entirely when the exhibition has no native project', async () => {
    const db = stubDb({ partners: [partnerRow('partner-a', 1)] })
    await new PartnerExporter(context(db, null)).export()

    expect(queries.some(q => q.sql.includes("cp.collection_type = 'collection'") && !q.sql.includes('AS own_project_id') && !q.sql.includes('LEFT JOIN items'))).toBe(false)
    expect(queries.some(q => q.sql.includes('cp.parent_partner_id'))).toBe(false)
  })

  // Epic #1727 decision 4: project_uuids derives from the held items' own
  // project_id column, so it never depends on legacy-key resolution at all.
  it('derives project_uuids (raw UUIDs) from the legacy project of each held item', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 2)],
      heldItems: [
        { partner_id: 'partner-a', item_id: 'item-a', project_id: 'project-colour-uuid' },
        { partner_id: 'partner-a', item_id: 'item-b', project_id: 'project-isl-uuid' },
      ],
    })
    await new PartnerExporter(context(db, 'project-colour-uuid')).export()

    expect(readOutput()[0]?.project_uuids?.slice().sort()).toEqual([
      'project-colour-uuid',
      'project-isl-uuid',
    ])
  })

  // Pass 6, no invented text: dxa-api named a mwnf3 museum by its internal
  // name in a language it had no row in; the package does not — a partner is
  // in a language's file only where it has a translation there.
  it('gives a museum no name in a language it has no row in, its internal name included', async () => {
    const db = stubDb({
      partners: [partnerRow('partner-a', 1), partnerRow('partner-b', 0)],
      translations: [translationRow('partner-a'), { ...translationRow('partner-a'), language_id: 'fra' }],
    })
    await new PartnerExporter(context(db, null)).export()

    const read = (lang: string) =>
      JSON.parse(readFileSync(join(outputDir, 'translations', `partners.${lang}.json`), 'utf-8')) as Record<string, Record<string, string>>
    expect(read('en')).not.toHaveProperty('partner-b')
    expect(read('fr')).not.toHaveProperty('partner-b')
    expect(read('en')['partner-a']).toMatchObject({ name: 'Partner partner-a' })
    expect(readOutput().find(p => p.id === 'partner-b')?.languages).toEqual([])
  })

  it('gives a Sharing History partner no name in a language it has no row in', async () => {
    const shPartner = { ...partnerRow('partner-sh', 1), backward_compatibility: 'mwnf3_sharing_history:sh_partners:es_01_a' }
    const db = stubDb({ partners: [partnerRow('partner-a', 1), shPartner], translations: [translationRow('partner-a')] })
    await new PartnerExporter(context(db, null)).export()

    const en = JSON.parse(readFileSync(join(outputDir, 'translations', 'partners.en.json'), 'utf-8')) as Record<string, unknown>
    expect(en).not.toHaveProperty('partner-sh')
  })

  it('reports the exhibition own project for an MWNF-384 partner holding no item', async () => {
    const db = stubDb({ partners: [partnerRow('partner-orphan', 0)] })
    await new PartnerExporter(context(db, 'project-colour-uuid')).export()

    expect(readOutput()[0]?.project_uuids).toEqual(['project-colour-uuid'])
    expect(readOutput()[0]).not.toHaveProperty('project_ids')
  })

  // Legacy's partner list badges each partner with its own project and its
  // tier there (dxa-api projectName / isPartner / projectSourceIsExhibition).
  it('ships each partner own project with its tier and whether it is an exhibition', async () => {
    const db = stubDb({
      partners: [partnerRow('epm', 1), partnerRow('exh', 1), partnerRow('none', 1)],
      ownProjects: [
        { partner_id: 'epm', own_project_id: 'p-epm', name: 'Explore Islamic Art Collections', backward_compatibility: 'mwnf3:projects:EPM', level: 'partner', exhibition: 0 },
        { partner_id: 'exh', own_project_id: 'p-wit', name: 'With Brush and Qalam', backward_compatibility: 'mwnf3:projects:EXWIT', level: null, exhibition: '1' },
      ],
    })
    await new PartnerExporter(context(db, null)).export()

    const output = readOutput()
    expect(output.find(p => p.id === 'epm')?.own_project).toEqual({
      id: 'p-epm', name: 'Explore Islamic Art Collections', backward_compatibility: 'mwnf3:projects:EPM', level: 'partner', exhibition: false,
      // No home site in this context: the galleries' colour (as the dxa-gallery packages).
      tone: 'galleries',
    })
    expect(output.find(p => p.id === 'exh')?.own_project).toMatchObject({ level: null, exhibition: true, tone: 'exh' })
    // No project: null, never an absent key
    expect(output.find(p => p.id === 'none')?.own_project).toBeNull()
  })

  it('reads the own project from partners.project_id, else the project collection listing the partner', async () => {
    const db = stubDb({ partners: [partnerRow('partner-a', 1)] })
    await new PartnerExporter(context(db, null)).export()

    const sql = queries.find(q => q.sql.includes('AS own_project_id'))?.sql ?? ''
    expect(sql).toContain('COALESCE(p.project_id')
    expect(sql).toContain("cp.collection_type = 'collection' AND c.parent_id IS NULL")
    // An exhibition's project is the fallback only when no other project lists
    // the partner: lending to an exhibition does not change whose partner it is.
    // The projects an exhibition anchors come from the site configuration
    // (M16 E4b): none here, so the fallback order is plain.
    expect(sql).toMatch(/ORDER BY (FALSE|pp\.backward_compatibility IN \([?, ]+\)),\s+pp\.id/)
    expect(queries.some(q => q.sql.includes("FROM collections WHERE type = 'exhibition'"))).toBe(true)
  })
})
