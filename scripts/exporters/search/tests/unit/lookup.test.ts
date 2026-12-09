import { describe, expect, it } from 'vitest'

import {
  SCHEMA,
  buildDocuments,
  type BuildInput,
  type ItemRow,
  type TranslationRow,
} from '../../src/core/documents.js'
import {
  DESCRIPTION_MAX,
  capText,
  descriptionsByItem,
  lookupFiles,
  lookupShardOf,
  plainText,
} from '../../src/core/lookup.js'

const A = 'a1111111-1111-5111-8111-111111111111'
const A2 = 'a1ffffff-1111-5111-8111-111111111111'
const B = 'b2222222-2222-5222-8222-222222222222'
const C = 'c3333333-3333-5333-8333-333333333333'
const OWN = 'own00000-0000-5000-8000-000000000000'
const OTHER = 'oth00000-0000-5000-8000-000000000000'

const item = (id: string): ItemRow => ({
  id,
  type: 'object',
  parent_id: null,
  backward_compatibility: 'mwnf3:objects:ISL:eg:Mus01:12:en',
  mwnf_reference: null,
  owner_reference: null,
  start_date: null,
  end_date: null,
  partner_id: null,
  country_id: null,
  project_id: null,
})

const tr = (
  itemId: string,
  language: string,
  extra: Partial<TranslationRow> = {}
): TranslationRow => ({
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

const link = (id: string) => ({
  site: 'islamicart',
  path: `/item/${id}`,
  url: `https://x.test/islamicart/#/item/${id}`,
})

const build = (over: Partial<BuildInput>) => {
  const input: BuildInput = {
    items: [item(A), item(A2), item(B), item(C)],
    translations: [],
    tags: [],
    partners: [],
    countries: [],
    pictures: new Map([[A, 'pic-a.jpg']]),
    // C is on no site: it has no document, so no card.
    sites: new Map(
      [A, A2, B].map(id => [id, [link(id), { site: 'ceramics', path: `/item/${id}`, url: '' }]])
    ),
    siteNames: new Map([['islamicart', 'Discover Islamic Art']]),
    baseUrl: 'https://inventory.example',
    ...over,
  }
  return { input, documents: buildDocuments(input).documents }
}

describe('plainText', () => {
  it('takes out Markdown markers and tags and joins the lines, keeping the words as written', () => {
    expect(plainText('**Mill**  \nA water mill.')).toBe('Mill A water mill.')
    expect(plainText('## Title\n> quoted\n- one\n- two')).toBe('Title quoted one two')
    expect(plainText('See [the minaret](https://x.test/m) and ![a view](v.jpg).')).toBe(
      'See the minaret and a view.'
    )
    expect(plainText('<p>Bowl</p><script>x</script>')).toBe('Bowl x')
    expect(plainText('2\\*3 is __six__')).toBe('2*3 is six')
    expect(plainText('*Mosque of the Sultan, Cairo*')).toBe('Mosque of the Sultan, Cairo')
    expect(plainText('Table and two chairs (*Peškuns*)')).toBe('Table and two chairs (Peškuns)')
    expect(plainText('2 * 3 * 4, snake_case_name, 5*6')).toBe('2 * 3 * 4, snake_case_name, 5*6')
    expect(plainText('  محراب\t\tمن الخشب  ')).toBe('محراب من الخشب')
  })
})

describe('capText', () => {
  it('keeps a text that fits', () => {
    expect(capText('A bowl.')).toBe('A bowl.')
    expect(capText('x'.repeat(DESCRIPTION_MAX))).toBe('x'.repeat(DESCRIPTION_MAX))
  })

  it('cuts a long text at a word, with an ellipsis, within the cap', () => {
    const text = 'word '.repeat(100).trim()
    const capped = capText(text)
    expect(Array.from(capped).length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(capped.endsWith('word…')).toBe(true)
  })

  it('counts characters, not UTF-16 units, and cuts a text with no space where it must', () => {
    const capped = capText('𝔸'.repeat(400))
    expect(Array.from(capped)).toHaveLength(DESCRIPTION_MAX)
    expect(capped.endsWith('𝔸…')).toBe(true)
  })
})

describe('descriptionsByItem', () => {
  it("takes the short description, the item's own context first", () => {
    const rows = [
      tr(A, 'en', { context_id: OTHER, short_description: 'Other site.' }),
      tr(A, 'en', { short_description: '**Own** site.' }),
    ]
    expect(descriptionsByItem(rows).get(A)?.get('en')).toBe('Own site.')
  })

  it('falls back to the start of the description of the same language, never another language', () => {
    const long = 'A long description. '.repeat(30)
    const out = descriptionsByItem([
      tr(A, 'en', { description: long }),
      tr(A, 'fr', { short_description: 'Une coupe.' }),
    ])
    expect(out.get(A)?.get('en')?.startsWith('A long description.')).toBe(true)
    expect(Array.from(out.get(A)?.get('en') ?? '').length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(out.get(A)?.get('fr')).toBe('Une coupe.')
    expect(
      descriptionsByItem([tr(A, 'ar', { name: 'محراب' })])
        .get(A)
        ?.has('ar')
    ).toBe(false)
  })
})

describe('lookupFiles', () => {
  it('writes all 256 files, by the first two characters of the id, ids in order', () => {
    const { input, documents } = build({
      translations: [
        tr(A2, 'en', { name: 'Second' }),
        tr(A, 'en', { name: 'Bowl', short_description: 'A bowl.' }),
      ],
    })
    const files = lookupFiles(documents, input.translations)
    expect(files.size).toBe(256)
    expect([...files.keys()][0]).toBe('lookup/00.json')
    expect([...files.keys()][255]).toBe('lookup/ff.json')
    const a1 = files.get('lookup/a1.json')
    expect(a1?.schema).toBe(SCHEMA)
    expect(Object.keys(a1?.items ?? {})).toEqual([A, A2])
    expect(Object.keys(files.get('lookup/b2.json')?.items ?? {})).toEqual([B])
    expect(files.get('lookup/00.json')?.items).toEqual({})
  })

  it("holds the card: picture, the sites' slugs and routes (no address), and per language the name and description", () => {
    const { input, documents } = build({
      translations: [
        tr(A, 'en', { name: 'Bowl', short_description: 'A bowl.', description: 'Long text.' }),
        tr(A, 'ar', { name: 'زبدية' }),
        tr(A, 'fr', { name: '*Coupe*' }),
      ],
    })
    const card = lookupFiles(documents, input.translations).get('lookup/a1.json')?.items[A]
    expect(card).toEqual({
      picture: 'https://inventory.example/pub/pic-a.jpg',
      sites: [
        { site: 'islamicart', path: `/item/${A}` },
        { site: 'ceramics', path: `/item/${A}` },
      ],
      texts: {
        ar: { name: 'زبدية', description: '' },
        en: { name: 'Bowl', description: 'A bowl.' },
        fr: { name: 'Coupe', description: '' },
      },
    })
  })

  it('holds no card for an item no site shows, and never the legacy key', () => {
    const { input, documents } = build({ translations: [tr(C, 'en', { name: 'Hidden' })] })
    const files = lookupFiles(documents, input.translations)
    expect(files.get('lookup/c3.json')?.items).toEqual({})
    expect(JSON.stringify([...files.values()])).not.toMatch(/mwnf3:/)
  })

  it('leaves out a language with no name', () => {
    const { input, documents } = build({
      translations: [tr(B, 'fr', { short_description: 'Sans nom.' })],
    })
    expect(
      lookupFiles(documents, input.translations).get('lookup/b2.json')?.items[B]?.texts
    ).toEqual({})
  })
})

describe('lookupShardOf', () => {
  it('is the first two hexadecimal characters', () => {
    expect(lookupShardOf(A)).toBe('a1')
    expect(lookupShardOf('0F000000-0000-5000-8000-000000000000')).toBe('0f')
  })

  it.each(['', 'x', 'zz000000'])('refuses %j', id => {
    expect(() => lookupShardOf(id)).toThrow()
  })
})

describe('the package publishes the lookup', () => {
  it('lists lookup/ in its exports and files', async () => {
    const { PublishManager } = await import('../../src/core/publish-manager.js')
    const { Logger } = await import('../../src/core/logger.js')
    const manager = new PublishManager({
      outputDir: '/nowhere',
      dataPackagesDir: '/nowhere',
      packageName: '@museumwnf/search-data',
      projectKeys: ['search'],
      logger: new Logger('test'),
    })
    const pkg = manager.generatePackageJson('2.1.0') as {
      exports: Record<string, string>
      files: string[]
    }
    expect(pkg.exports['./lookup/*']).toBe('./lookup/*')
    expect(pkg.files).toContain('lookup/*.json')
    expect(manager.generateReadme('@museumwnf/search-data')).toMatch(/lookup\/<00-ff>\.json/)
  })
})
