import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PartnerExporter } from '../../src/exporters/partner-exporter.js'
import { LANGUAGES, context, fakeDb, tempDir, type Route } from './support.js'

describe('PartnerExporter', () => {
  let out: ReturnType<typeof tempDir>
  beforeEach(() => {
    out = tempDir()
  })
  afterEach(() => out.cleanup())

  const partnerRow = (id: string, country: string) => ({
    id,
    type: 'museum',
    internal_name: id,
    backward_compatibility: `mwnf3:museums:${id}:${country}`,
    country_id: country,
    latitude: '47.3',
    longitude: null,
    map_zoom: null,
    monument_item_id: null,
    featured: 0,
  })

  const routes = (overrides: Route[] = []): Route[] => [
    ...overrides,
    LANGUAGES,
    [/FROM partners WHERE project_id = \?/, () => [{ id: 'swiss' }, { id: 'caramulo' }]],
    [/FROM partners\s+WHERE id IN/, () => [partnerRow('caramulo', 'prt'), partnerRow('swiss', 'che')]],
    [
      /FROM partner_translations/,
      () => [
        {
          partner_id: 'swiss',
          language_id: 'eng',
          name: 'Swiss National Museum',
          description: 'A museum',
          city_display: 'Zurich',
          address_notes: null,
          contact_website: null,
          contact_phone: null,
          contact_fax: null,
          contact_email_general: null,
        },
        {
          partner_id: 'swiss',
          language_id: 'fra',
          name: 'Musée national suisse',
          description: null,
          city_display: 'Zurich',
          address_notes: null,
          contact_website: null,
          contact_phone: null,
          contact_fax: null,
          contact_email_general: null,
        },
        {
          partner_id: 'caramulo',
          language_id: 'eng',
          name: 'Museu do Caramulo',
          description: null,
          city_display: 'Caramulo',
          address_notes: null,
          contact_website: null,
          contact_phone: null,
          contact_fax: null,
          contact_email_general: null,
        },
      ],
    ],
    [/FROM partner_images/, () => []],
    [/FROM partner_contacts/, () => [{ partner_id: 'swiss', name: 'A', title: null, email: null, phone: null, fax: null }]],
    [/FROM links\s+WHERE linkable_type = 'partner'/, () => []],
    [/FROM partner_logos/, () => [{ partner_id: 'swiss', path: 'logo.jpg', logo_type: 'primary', alt_text: null, display_order: 1 }]],
    [/cp\.parent_partner_id IS NOT NULL/, () => []],
    // Legacy's "Partner" tier; Museu do Caramulo has no level — legacy's "Affiliate".
    [/cp\.collection_type = 'project'/, () => [{ partner_id: 'swiss', level: 'partner' }]],
    [/FROM projects WHERE id = \?/, () => [{ name: 'MWNF Galleries', backward_compatibility: 'mwnf3:projects:GALLERIES' }]],
    [/COUNT\(\*\) AS item_count/, () => [{ partner_id: 'swiss', item_count: 12 }]],
  ]

  it("ships the partner project's museums in the shared partner shape, with the hub's objects each holds", async () => {
    const db = fakeDb(routes())
    const result = await new PartnerExporter({ ...context(db, out.dir), memberItemIds: ['item-1', 'item-2'] }).export()

    expect(result).toEqual({ file: 'partners.json', count: 2 })
    const partners = out.read('partners.json') as Record<string, unknown>[]
    expect(partners.map(p => p['id'])).toEqual(['caramulo', 'swiss'])

    const swiss = partners[1]!
    expect(swiss).toMatchObject({
      level: 'partner',
      parent_id: null,
      project_uuids: ['galleries-project-uuid'],
      // Legacy's "View objects" and its "MWNF Galleries Partner" badge.
      item_count: 12,
      own_project: {
        id: 'galleries-project-uuid',
        name: 'MWNF Galleries',
        backward_compatibility: 'mwnf3:projects:GALLERIES',
        level: 'partner',
        exhibition: false,
        tone: 'galleries',
      },
      featured: false,
      languages: ['en', 'fr'],
      contact_persons: [{ name: 'A' }],
      logos: [{ url: 'https://example.test/pub/logo.jpg', logo_type: 'primary', alt_text: null, display_order: 1 }],
      latitude: 47.3,
      longitude: null,
    })
    // Legacy's "Affiliate": no curated level, and no object here.
    expect(partners[0]).toMatchObject({ level: null, item_count: 0, languages: ['en'], own_project: { level: null } })
  })

  it('writes one translation file per language, without the empty fields', async () => {
    const db = fakeDb(routes())
    await new PartnerExporter(context(db, out.dir)).export()

    expect(out.read('translations/partners.fr.json')).toEqual({
      swiss: { name: 'Musée national suisse', city: 'Zurich' },
    })
    expect(Object.keys(out.read('translations/partners.en.json') as object).sort()).toEqual(['caramulo', 'swiss'])
  })

  it('reads the curated level in the partner project only', async () => {
    const db = fakeDb(routes())
    await new PartnerExporter(context(db, out.dir)).export()

    const levels = db.calls.find(call => /cp\.collection_type = 'project'/.test(call.sql))
    expect(levels?.params[0]).toBe('galleries-project-uuid')
  })

  it('ships the Featured flag and every contact person, in their order (pass 1)', async () => {
    const db = fakeDb(
      routes([
        [/FROM partners\s+WHERE id IN/, () => [{ ...partnerRow('caramulo', 'prt'), featured: 1 }, partnerRow('swiss', 'che')]],
        [
          /FROM partner_contacts/,
          () => [
            { partner_id: 'swiss', name: 'A', title: 'Director', email: null, phone: null, fax: null },
            { partner_id: 'swiss', name: 'B', title: null, email: 'b@example.test', phone: null, fax: null },
            { partner_id: 'swiss', name: 'C', title: null, email: null, phone: '+41', fax: null },
          ],
        ],
      ])
    )
    await new PartnerExporter(context(db, out.dir)).export()

    const partners = out.read('partners.json') as Record<string, unknown>[]
    expect(partners[0]).toMatchObject({ id: 'caramulo', featured: true, contact_persons: [] })
    expect(partners[1]?.['featured']).toBe(false)
    expect(partners[1]?.['contact_persons']).toEqual([
      { name: 'A', title: 'Director' },
      { name: 'B', email: 'b@example.test' },
      { name: 'C', phone: '+41' },
    ])
    // The key order MySQL gives a JSON object, as the package always carried.
    expect(Object.keys((partners[1]?.['contact_persons'] as object[])[1]!)).toEqual(['name', 'email'])
  })

  it('fails loudly when the partner project has no museum', async () => {
    const db = fakeDb(routes([[/FROM partners WHERE project_id = \?/, () => []]]))
    await expect(new PartnerExporter(context(db, out.dir)).export()).rejects.toThrow(/no museum/)
  })
})

describe('parent_id (M16 J2)', () => {
  let out: ReturnType<typeof tempDir>
  beforeEach(() => {
    out = tempDir()
  })
  afterEach(() => out.cleanup())

  it("takes the parent from the member's project-tier row, in the partner project only", async () => {
    const routes: Route[] = [
      [/cp\.parent_partner_id IS NOT NULL/, () => [{ partner_id: 'caramulo', parent_partner_id: 'swiss' }]],
      LANGUAGES,
      [/FROM partners WHERE project_id = \?/, () => [{ id: 'swiss' }, { id: 'caramulo' }]],
      [/FROM partners\s+WHERE id IN/, () => [
        { id: 'caramulo', type: 'museum', internal_name: 'caramulo', backward_compatibility: null, country_id: 'prt', latitude: null, longitude: null, map_zoom: null, monument_item_id: null },
        { id: 'swiss', type: 'museum', internal_name: 'swiss', backward_compatibility: null, country_id: 'che', latitude: null, longitude: null, map_zoom: null, monument_item_id: null },
      ]],
      [/FROM partner_translations/, () => []],
      [/FROM partner_images/, () => []],
      [/FROM partner_contacts/, () => []],
      [/FROM links\s+WHERE linkable_type = 'partner'/, () => []],
      [/FROM partner_logos/, () => []],
      [/cp\.collection_type = 'project'/, () => []],
      [/FROM projects WHERE id = \?/, () => []],
      [/COUNT\(\*\) AS item_count/, () => []],
    ]
    const db = fakeDb(routes)
    await new PartnerExporter(context(db, out.dir)).export()

    const partners = out.read('partners.json') as Record<string, unknown>[]
    expect(partners.find(p => p['id'] === 'caramulo')?.['parent_id']).toBe('swiss')
    expect(partners.find(p => p['id'] === 'swiss')?.['parent_id']).toBeNull()
    const parents = db.calls.find(call => /cp\.parent_partner_id IS NOT NULL/.test(call.sql))
    expect(parents?.params[0]).toBe('galleries-project-uuid')
  })
})
