import { describe, expect, it } from 'vitest'

import {
  SCHEMA,
  buildDocuments,
  shardDocuments,
  shardOf,
  stringsOf,
  type BuildInput,
  type ItemRow,
  type TranslationRow,
} from '../../src/core/documents.js'

const A = 'a1111111-1111-5111-8111-111111111111'
const B = 'b2222222-2222-5222-8222-222222222222'
const C = 'c3333333-3333-5333-8333-333333333333'
const OWN = 'own00000-0000-5000-8000-000000000000'
const OTHER = 'oth00000-0000-5000-8000-000000000000'

const item = (id: string, extra: Partial<ItemRow> = {}): ItemRow => ({
  id,
  type: 'object',
  parent_id: null,
  backward_compatibility: 'mwnf3:objects:ISL:eg:Mus01:12:en',
  mwnf_reference: 'EG 12',
  owner_reference: 'Inv.no. 46/1980',
  start_date: 868,
  end_date: 905,
  partner_id: 'partner-1',
  country_id: 'egy',
  project_id: 'project-1',
  ...extra,
})

const tr = (itemId: string, language: string, extra: Partial<TranslationRow> = {}): TranslationRow => ({
  item_id: itemId,
  language,
  context_id: OWN,
  own_context_id: OWN,
  name: null,
  alternate_name: null,
  description: null,
  type: null,
  holder: null,
  owner: null,
  dates: null,
  location: null,
  place_of_production: null,
  provenance: null,
  method_for_datation: null,
  method_for_provenance: null,
  original_name: null,
  short_description: null,
  dynasty: null,
  artist: null,
  workshop: null,
  patrons: null,
  architects: null,
  scribe: null,
  region: null,
  history: null,
  artist_period_of_activity: null,
  keywords: null,
  materials: null,
  ...extra,
})

const input = (over: Partial<BuildInput> = {}): BuildInput => ({
  items: [item(A)],
  translations: [],
  tags: [],
  partners: [],
  countries: [],
  pictures: new Map(),
  sites: new Map([[A, [{ site: 'islamicart', path: `/item/${A}`, url: `https://x.test/islamicart/#/item/${A}` }]]]),
  siteNames: new Map([['islamicart', 'Discover Islamic Art']]),
  baseUrl: 'https://inventory.example',
  ...over,
})

const LINK_A = { site: 'islamicart', path: `/item/${A}`, name: 'Discover Islamic Art', url: `https://x.test/islamicart/#/item/${A}` }

describe('buildDocuments', () => {
  it('carries the reference numbers, the picture and each site as slug, route, name and address', () => {
    const { documents } = buildDocuments(input({ pictures: new Map([[A, 'abc.jpg']]) }))
    expect(documents).toHaveLength(1)
    const doc = documents[0]
    expect(doc.id).toBe(A)
    expect(doc.mwnf_reference).toBe('EG 12')
    expect(doc.owner_reference).toBe('Inv.no. 46/1980')
    expect(doc.picture).toBe('https://inventory.example/pub/abc.jpg')
    expect(doc.sites).toEqual([LINK_A])
  })

  it('gives each language a card text: the short description, else the start of the description, as plain text', () => {
    const long = 'word '.repeat(100).trim()
    const { documents } = buildDocuments(
      input({
        translations: [
          tr(A, 'en', { short_description: 'A *glazed* bowl.', description: 'Not this.' }),
          tr(A, 'fr', { description: long }),
          tr(A, 'ar', {}),
        ],
      })
    )
    const texts = documents[0].texts
    expect(texts.en.summary).toBe('A glazed bowl.')
    expect(Array.from(texts.fr.summary).length).toBeLessThanOrEqual(300)
    expect(texts.fr.summary.endsWith('…')).toBe(true)
    expect(texts.ar.summary).toBe('')
  })

  it('ships the legacy key for comparison, as the item holds it, and nothing else uses it', () => {
    const { documents } = buildDocuments(input())
    expect(documents[0].backward_compatibility).toBe('mwnf3:objects:ISL:eg:Mus01:12:en')
    const keyless = buildDocuments(input({ items: [item(A, { backward_compatibility: null })] })).documents[0]
    expect({ ...keyless, backward_compatibility: documents[0].backward_compatibility }).toEqual(documents[0])
  })

  it('gives the last year the dates cover: the end, else the start', () => {
    const { documents } = buildDocuments(
      input({
        items: [item(A), item(B, { end_date: null }), item(C, { start_date: null, end_date: null })],
        sites: new Map([A, B, C].map(id => [id, [{ site: 'islamicart', path: `/item/${id}`, url: '' }]])),
      })
    )
    expect(documents.map(d => d.date_to)).toEqual([905, 868, null])
  })

  it("chooses no display language: each language's texts ship as they are, and the site falls back at runtime", () => {
    const { documents } = buildDocuments(
      input({ translations: [tr(A, 'en', { name: 'Bowl' }), tr(A, 'fr', { name: 'Coupe' })] })
    )
    expect(documents[0]).not.toHaveProperty('display_language')
    expect(Object.keys(documents[0].texts)).toEqual(['en', 'fr'])
  })

  it('ships the project, the Dynasty records and the tag ids, sorted, for the filters', () => {
    const D1 = 'd1111111-1111-5111-8111-111111111111'
    const D2 = 'd2222222-2222-5222-8222-222222222222'
    const { documents } = buildDocuments(
      input({
        translations: [tr(A, 'en', { name: 'Bowl' })],
        dynastyLinks: [{ item_id: A, dynasty_id: D2 }, { item_id: A, dynasty_id: D1 }, { item_id: B, dynasty_id: D1 }],
        tags: [
          { item_id: A, tag_id: 't2', category: 'material', label: 'Gold', language: 'en' },
          { item_id: A, tag_id: 't1', category: 'keyword', label: 'Bowl', language: 'de' },
        ],
      })
    )
    expect(documents[0].project_id).toBe('project-1')
    expect(documents[0].dynasty_ids).toEqual([D1, D2])
    expect(documents[0].tag_ids).toEqual(['t1', 't2'])
  })

  it('leaves out an item no site shows, and counts it', () => {
    const result = buildDocuments(input({ items: [item(A), item(B)] }))
    expect(result.documents.map(d => d.id)).toEqual([A])
    expect(result.excludedNoSite).toBe(1)
  })

  it("opens a detail with no page of its own on its monument's page", () => {
    const monument = item(A, { type: 'monument' })
    const detail = item(B, { type: 'detail', parent_id: A })
    const orphan = item(C, { type: 'detail', parent_id: null })
    const { documents, excludedNoSite } = buildDocuments(input({ items: [monument, detail, orphan] }))
    expect(documents.map(d => d.id)).toEqual([A, B])
    expect(documents[1].sites).toEqual([LINK_A])
    expect(excludedNoSite).toBe(1)
  })

  it("still opens a detail on its monument's page when an exhibition page places it, then that page", () => {
    const page = { site: 'baroqueart-devotion', path: '/theme/1/1', url: 'https://x.test/baroqueart-devotion/#/theme/1/1' }
    const monumentPage = { site: 'baroqueart-devotion', path: '/theme/2/1', url: '' }
    const { documents } = buildDocuments(
      input({
        items: [item(A, { type: 'monument' }), item(B, { type: 'detail', parent_id: A })],
        sites: new Map([[A, [LINK_A, monumentPage]], [B, [page]]]),
        minisites: new Set(['baroqueart-devotion']),
      })
    )
    expect(documents[1].sites.map(l => l.path)).toEqual([LINK_A.path, page.path])
  })

  it("names the item as its own project's context does, and keeps every other name", () => {
    const { documents } = buildDocuments(
      input({
        translations: [
          tr(A, 'en', { context_id: OTHER, name: 'Gallery title' }),
          tr(A, 'en', { context_id: OWN, name: 'Own title', alternate_name: 'Alias' }),
        ],
      })
    )
    const en = documents[0].texts['en']
    expect(en.name).toBe('Own title')
    expect(en.names).toEqual(['Gallery title', 'Alias'])
  })

  it('reads the descriptive columns by their own names, and leaves out credits and bibliography', () => {
    const { documents } = buildDocuments(
      input({
        translations: [
          tr(A, 'ar', {
            name: 'خمس قطع من النسيج.',
            alternate_name: 'نسيج',
            original_name: 'Textile',
            description: 'خمس قطع من نسيج الصوف',
            location: 'القاهرة',
            region: 'مصر السفلى',
            short_description: 'تعدَّدت مصانع النسيج',
            keywords: 'زخرفة حيوانية؛ صوف',
            materials: 'صوف',
            dynasty: 'العصر الطولوني',
            artist: 'Ahmad',
            workshop: 'Tiraz',
            scribe: 'Ali',
            dates: '9th century',
            artist_period_of_activity: '868–905',
            history: 'Found in Fustat',
          }),
        ],
      })
    )
    const ar = documents[0].texts['ar']
    expect(ar.name).toBe('خمس قطع من النسيج.')
    expect(ar.names).toEqual(['نسيج', 'Textile'])
    expect(ar.description).toEqual(['خمس قطع من نسيج الصوف'])
    expect(ar.short_description).toEqual(['تعدَّدت مصانع النسيج'])
    expect(ar.keywords).toEqual(['زخرفة حيوانية؛ صوف'])
    expect(ar.materials).toEqual(['صوف'])
    expect(ar.dynasty).toEqual(['العصر الطولوني'])
    expect(ar.artist).toEqual(['Ahmad', 'Tiraz', 'Ali'])
    expect(ar.location).toEqual(['القاهرة', 'مصر السفلى'])
    expect(ar.dates).toEqual(['9th century', '868–905'])
    expect(ar.history).toEqual(['Found in Fustat'])
  })

  it('puts a tag in its own language, and a tag of no language on the document', () => {
    const { documents } = buildDocuments(
      input({
        translations: [tr(A, 'en', { name: 'Bowl' }), tr(A, 'fr', { name: 'Coupe' })],
        tags: [
          { item_id: A, tag_id: 't1', category: 'keyword', label: 'Lustre', language: 'en' },
          { item_id: A, tag_id: 't2', category: 'keyword', label: 'Lustre métallique', language: 'fr' },
          { item_id: A, tag_id: 't3', category: 'keyword', label: 'Fatimid', language: null },
          { item_id: A, tag_id: 't4', category: 'keyword', label: 'Tag of a language the item lacks', language: 'de' },
        ],
      })
    )
    const doc = documents[0]
    expect(doc.texts['en'].tags).toEqual(['Lustre'])
    expect(doc.texts['fr'].tags).toEqual(['Lustre métallique'])
    expect(doc.tags).toEqual(['Fatimid'])
    expect(doc.languages).toEqual(['en', 'fr'])
  })

  it('names the partner and the country in each language', () => {
    const { documents } = buildDocuments(
      input({
        translations: [tr(A, 'en', { name: 'Bowl' }), tr(A, 'ar', { name: 'زبدية' })],
        partners: [
          { id: 'partner-1', language: 'en', name: 'Museum of Islamic Art' },
          { id: 'partner-1', language: 'ar', name: 'متحف الفن الإسلامي' },
        ],
        countries: [{ id: 'egy', language: 'ar', name: 'مصر' }],
      })
    )
    expect(documents[0].texts['en'].partner).toEqual(['Museum of Islamic Art'])
    expect(documents[0].texts['ar'].partner).toEqual(['متحف الفن الإسلامي'])
    expect(documents[0].texts['ar'].country).toBe('مصر')
    expect(documents[0].texts['en'].country).toBeNull()
  })

  it('gives the same documents whatever the row order of the items', () => {
    const sites = new Map(
      [A, B, C].map(id => [id, [{ site: 'explore', path: `/item/${id}`, url: '' }]])
    )
    const one = buildDocuments(input({ items: [item(C), item(A), item(B)], sites }))
    const two = buildDocuments(input({ items: [item(B), item(C), item(A)], sites }))
    expect(one.documents.map(d => d.id)).toEqual([A, B, C])
    expect(JSON.stringify(one)).toBe(JSON.stringify(two))
  })
})

describe('stringsOf', () => {
  it('flattens strings, arrays and objects, dropping blanks', () => {
    expect(stringsOf(' a ')).toEqual(['a'])
    expect(stringsOf(['a', '', ['b', { c: 'c' }], 3, null])).toEqual(['a', 'b', 'c'])
    expect(stringsOf(null)).toEqual([])
  })
})

describe('shardDocuments', () => {
  it('writes 16 shards by the first character of the id, one line per document', () => {
    const sites = new Map([A, B].map(id => [id, [{ site: 'explore', path: `/item/${id}`, url: '' }]]))
    const { documents } = buildDocuments(input({ items: [item(B), item(A)], sites }))
    const shards = shardDocuments(documents)
    expect([...shards.keys()]).toHaveLength(16)
    expect(shards.get('documents/a.ndjson')).toBe(JSON.stringify(documents[0]) + '\n')
    expect(shards.get('documents/b.ndjson')).toBe(JSON.stringify(documents[1]) + '\n')
    expect(shards.get('documents/0.ndjson')).toBe('')
  })

  it('refuses an id that is not a UUID', () => {
    expect(() => shardOf('zz')).toThrow()
  })

  it('declares the schema', () => {
    expect(SCHEMA).toBe('mwnf.search/3')
  })
})
