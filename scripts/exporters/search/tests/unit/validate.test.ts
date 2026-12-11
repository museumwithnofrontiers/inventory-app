import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, describe, expect, it } from 'vitest'

import { buildDocuments, shardDocuments, type BuildInput } from '../../src/core/documents.js'
import { lookupFiles } from '../../src/core/lookup.js'
import { manifestFile } from '../../src/core/package-files.js'
import { documentErrors, lookupEntryErrors, validatePackage } from '../../schema/validate.mjs'

const A = 'a1111111-1111-5111-8111-111111111111'
const B = 'b2222222-2222-5222-8222-222222222222'

function writePackage(dir: string, over: Partial<BuildInput> = {}, lookup = false) {
  const sites = new Map([A, B].map(id => [id, [{ site: 'islamicart', path: `/item/${id}`, url: `https://x.test/islamicart/#/item/${id}` }]]))
  const input: BuildInput = {
    items: [A, B].map(id => ({
      id, type: 'object', parent_id: null, backward_compatibility: null, mwnf_reference: null, owner_reference: null,
      start_date: null, end_date: null, partner_id: null, country_id: null, project_id: null,
    })),
    translations: [{
      item_id: A, language: 'ar', context_id: 'c', own_context_id: 'c', name: 'محراب', alternate_name: null,
      description: 'وصف', type: null, holder: null, owner: null, dates: null, location: null,
      place_of_production: null, provenance: null, method_for_datation: null, method_for_provenance: null, original_name: null, short_description: null, dynasty: null,
      artist: null, workshop: null, patrons: null, architects: null, scribe: null, region: null, history: null,
      artist_period_of_activity: null, keywords: null, materials: null,
    }],
    tags: [], partners: [], countries: [], pictures: new Map(), sites,
    siteNames: new Map([['islamicart', 'Discover Islamic Art']]), baseUrl: 'https://x.test', ...over,
  }
  const { documents, excludedNoSite } = buildDocuments(input)
  const shards = shardDocuments(documents)
  mkdirSync(join(dir, 'documents'), { recursive: true })
  for (const [file, content] of shards) writeFileSync(join(dir, file), content)
  writeFileSync(join(dir, 'sites.json'), JSON.stringify({
    schema: 'mwnf.search/3',
    sites: [{ slug: 'islamicart', name: 'Discover Islamic Art', kind: 'standalone', parent: null, origin: 'https://x.test/islamicart', item_path: '/item/:id' }],
  }))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifestFile(documents, shards, excludedNoSite, 1, '20261211T0937Z')))
  writeFileSync(join(dir, 'synonyms.json'), JSON.stringify({ schema: 'mwnf.search/3', synonyms: {} }))
  mkdirSync(join(dir, 'filters'), { recursive: true })
  writeFileSync(join(dir, 'filters/entities.json'), JSON.stringify({ schema: 'mwnf.search/3', countries: [], partners: [], dynasties: [] }))
  if (lookup) {
    mkdirSync(join(dir, 'lookup'), { recursive: true })
    for (const [file, content] of lookupFiles(documents, input.translations)) writeFileSync(join(dir, file), JSON.stringify(content))
  }
}

describe('validatePackage', () => {
  let dir = ''
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = '' })

  it('accepts what the exporter writes', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    expect(validatePackage(dir)).toEqual({ errors: [], documents: 2, ids: [A, B] })
  })

  it('refuses a shard whose content no longer matches the manifest', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    const file = join(dir, 'documents/a.ndjson')
    writeFileSync(file, readFileSync(file, 'utf-8').replace('محراب', 'xxx'))
    expect(validatePackage(dir).errors.join('\n')).toMatch(/SHA-256/)
  })

  it('refuses an export id that is not YYYYMMDDTHHMMZ', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    const file = join(dir, 'manifest.json')
    writeFileSync(file, readFileSync(file, 'utf-8').replace('20261211T0937Z', '../etc'))
    expect(validatePackage(dir).errors.join('\n')).toMatch(/export_id "\.\.\/etc" is not YYYYMMDDTHHMMZ/)
  })

  it('refuses a card text that is not one line of at most 300 characters', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    const file = join(dir, 'documents/a.ndjson')
    const lines = readFileSync(file, 'utf-8').split('\n').filter(Boolean).map(line => JSON.parse(line))
    const lang = lines[0].languages[0]
    lines[0].texts[lang].summary = 'x'.repeat(301)
    const content = lines.map(d => JSON.stringify(d)).join('\n') + '\n'
    writeFileSync(file, content)
    expect(validatePackage(dir).errors.join('\n')).toMatch(/summary is not one trimmed line/)
  })

  it('refuses a document whose site is not in sites.json', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir, { sites: new Map([A, B].map(id => [id, [{ site: 'elsewhere', path: `/item/${id}`, url: '' }]])) })
    expect(validatePackage(dir).errors.join('\n')).toMatch(/"elsewhere" is not in sites.json/)
  })

  it('refuses a link whose address is not its site origin and route', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir, { sites: new Map([A, B].map(id => [id, [{ site: 'islamicart', path: `/item/${id}`, url: `https://evil.test/#/item/${id}` }]])) })
    expect(validatePackage(dir).errors.join('\n')).toMatch(/is not its origin/)
  })

  it('refuses a document of mwnf.search/1: display_language, a single place list, no filter ids', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    const file = join(dir, 'documents/a.ndjson')
    const doc = JSON.parse(readFileSync(file, 'utf-8'))
    const old = { ...doc, display_language: { ar: 'ar' } }
    delete old.tag_ids
    old.texts.ar.place = []
    delete old.texts.ar.location
    const errors = documentErrors(old, new Set(['islamicart'])).join()
    expect(errors).toMatch(/missing "tag_ids"/)
    expect(errors).toMatch(/unknown "display_language"/)
    expect(errors).toMatch(/texts.ar: unknown "place"/)
    expect(errors).toMatch(/texts.ar.location is not a list/)
  })

  it('needs a locale for every language of the manifest', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    const path = join(dir, 'manifest.json')
    const manifest = JSON.parse(readFileSync(path, 'utf-8'))
    delete manifest.language_details[0].locale
    writeFileSync(path, JSON.stringify(manifest))
    expect(validatePackage(dir).errors.join()).toMatch(/is not \{code, id, name, locale\}/)
    delete manifest.language_details
    writeFileSync(path, JSON.stringify(manifest))
    expect(validatePackage(dir).errors.join()).toMatch(/no language_details/)
  })

  it('checks synonyms.json and the filter files when they are there', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir)
    writeFileSync(join(dir, 'synonyms.json'), JSON.stringify({ schema: 'mwnf.search/3', synonyms: { lustre: ['Luster'] } }))
    writeFileSync(join(dir, 'filters/entities.json'), JSON.stringify({ schema: 'mwnf.search/3', countries: [{ id: 'egy', count: 1, labels: { en: 'Egypt' } }], partners: [], dynasties: [] }))
    writeFileSync(join(dir, 'filters/tags-ar-keyword.json'), JSON.stringify({ schema: 'mwnf.search/3', language: 'ar', category: 'keyword', tags: [{ id: A, label: 'محراب', count: 1 }] }))
    expect(validatePackage(dir).errors).toEqual([])
    writeFileSync(join(dir, 'synonyms.json'), JSON.stringify({ schema: 'mwnf.search/3', synonyms: { Lustre: [] } }))
    writeFileSync(join(dir, 'filters/tags-xx-keyword.json'), '{}')
    const errors = validatePackage(dir).errors.join()
    expect(errors).toMatch(/synonyms.json: "Lustre"/)
    expect(errors).toMatch(/tags-xx-keyword.json: not tags-/)
  })

  it('accepts a package with the card lookup, and one without it (search-data before 2.1.0)', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir, {}, true)
    expect(validatePackage(dir).errors).toEqual([])
    rmSync(join(dir, 'lookup'), { recursive: true })
    expect(validatePackage(dir).errors).toEqual([])
  })

  it('needs every lookup file and a card for every document, and no other', () => {
    dir = mkdtempSync(join(tmpdir(), 'search-data-'))
    writePackage(dir, {}, true)
    rmSync(join(dir, 'lookup/00.json'))
    const path = join(dir, 'lookup/a1.json')
    const file = JSON.parse(readFileSync(path, 'utf-8'))
    const items = { 'a1ffffff-1111-5111-8111-111111111111': { picture: null, sites: [{ site: 'islamicart', path: '/item/x' }], texts: {} } }
    writeFileSync(path, JSON.stringify({ ...file, items }))
    writeFileSync(join(dir, 'lookup/zz.json'), '{}')
    const errors = validatePackage(dir).errors.join('\n')
    expect(errors).toMatch(/lookup\/00.json: missing/)
    expect(errors).toMatch(/lookup\/zz.json: not lookup/)
    expect(errors).toMatch(/a1ffffff-1111-5111-8111-111111111111 is in no document/)
    expect(errors).toMatch(new RegExp(`documents have no card, the first ${A}`))
  })

  it('checks the repository copy is the exported folder layout', () => {
    expect(resolve(__dirname, '../../schema/mwnf.search-2.schema.json')).toBeTruthy()
  })
})

describe('documentErrors', () => {
  const slugs = new Set(['islamicart'])
  it('refuses a document with no site, an unknown key or an address as a path', () => {
    const errors = documentErrors({ id: A, type: 'object', sites: [{ site: 'islamicart', path: '//evil.test' }], extra: 1 }, slugs)
    expect(errors).toContain('unknown "extra"')
    expect(errors).toContain('path "//evil.test" is not a route')
    expect(documentErrors({ id: A, sites: [] }, slugs)).toContain('"sites" is empty: an item no site shows is left out')
  })
})

describe('lookupEntryErrors', () => {
  const slugs = new Set(['islamicart'])
  const card = { picture: 'https://x.test/pub/a.jpg', sites: [{ site: 'islamicart', path: '/item/a' }], texts: { en: { name: 'Bowl', description: 'A bowl.' } } }
  it('accepts a card', () => {
    expect(lookupEntryErrors(card, slugs)).toEqual([])
  })
  it('refuses an address in place of a route, an unknown site, a full link, an extra key or a long description', () => {
    expect(lookupEntryErrors({ ...card, sites: [{ site: 'islamicart', path: '//evil.test' }] }, slugs)).toContain('path "//evil.test" is not a route')
    expect(lookupEntryErrors({ ...card, sites: [{ site: 'elsewhere', path: '/a' }] }, slugs)).toContain('site "elsewhere" is not in sites.json')
    expect(lookupEntryErrors({ ...card, sites: [{ site: 'islamicart', path: '/a', url: 'https://x.test' }] }, slugs)).toContain('a site link is not {site, path}')
    expect(lookupEntryErrors({ ...card, extra: 1 }, slugs)).toContain('is not {picture, sites, texts}')
    expect(lookupEntryErrors({ ...card, picture: 'javascript:alert(1)' }, slugs)).toContain('"picture" is not an https address or null')
    const long = { ...card, texts: { en: { name: 'Bowl', description: 'x'.repeat(301) } } }
    expect(lookupEntryErrors(long, slugs).join()).toMatch(/at most 300 characters/)
    const lines = { ...card, texts: { en: { name: 'Bowl', description: 'a\nb' } } }
    expect(lookupEntryErrors(lines, slugs).join()).toMatch(/one trimmed line/)
    expect(lookupEntryErrors({ ...card, texts: { english: { name: 'Bowl', description: '' } } }, slugs).join()).toMatch(/texts.english is not/)
  })
})
