import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import type { SearchDocument } from '../../src/core/documents.js'
import { entitiesFile, synonymsFile, tagFiles } from '../../src/core/filters.js'
import { searchedSites } from '../../src/core/package-files.js'
import type { Site } from '../../../shared/sites.mjs'

const A = 'a1111111-1111-5111-8111-111111111111'
const B = 'b2222222-2222-5222-8222-222222222222'
const T1 = 'f1111111-1111-5111-8111-111111111111'
const T2 = 'f2222222-2222-5222-8222-222222222222'

const doc = (id: string, over: Partial<SearchDocument> = {}) =>
  ({ id, partner_id: null, country_id: null, dynasty_ids: [], ...over }) as SearchDocument

describe('entitiesFile', () => {
  it('lists the countries, partners and dynasties the documents point to, with their names as written and counts', () => {
    const file = entitiesFile([doc(A, { country_id: 'egy', partner_id: 'p1', dynasty_ids: ['d1'] }), doc(B, { country_id: 'egy' })], {
      countries: [
        { id: 'egy', language: 'fr', name: 'Égypte' },
        { id: 'egy', language: 'en', name: 'Egypt' },
        { id: 'tur', language: 'en', name: 'Turkey' },
      ],
      partners: [{ id: 'p1', language: 'en', name: ' Museum ' }, { id: 'p1', language: 'en', name: 'Second name' }],
      dynasties: [{ id: 'd1', language: 'ar', name: null }],
    })
    expect(file.countries).toEqual([{ id: 'egy', count: 2, labels: { en: 'Egypt', fr: 'Égypte' } }])
    expect(file.partners).toEqual([{ id: 'p1', count: 1, labels: { en: 'Museum' } }])
    // A record with no name in any language is left out: nothing is invented.
    expect(file.dynasties).toEqual([])
  })
})

describe('tagFiles', () => {
  it("writes one list per language and category, of the shipped documents' tags, by label", () => {
    const files = tagFiles(
      [doc(A), doc(B)],
      [
        { item_id: A, tag_id: T2, category: 'keyword', label: 'Zellige', language: 'en' },
        { item_id: B, tag_id: T2, category: 'keyword', label: 'Zellige', language: 'en' },
        { item_id: A, tag_id: T1, category: 'keyword', label: 'Arabesque', language: 'en' },
        { item_id: A, tag_id: 'x', category: 'material', label: 'ذهب', language: 'ar' },
        { item_id: 'not-shipped', tag_id: 'y', category: 'material', label: 'Gold', language: 'en' },
      ]
    )
    expect([...files.keys()]).toEqual(['ar-material', 'en-keyword'])
    expect(files.get('en-keyword')?.tags).toEqual([
      { id: T1, label: 'Arabesque', count: 1 },
      { id: T2, label: 'Zellige', count: 2 },
    ])
    expect(files.get('ar-material')).toMatchObject({ language: 'ar', category: 'material' })
  })
})

describe('synonymsFile', () => {
  it("makes each glossary spelling search its term's other spellings, in every language", () => {
    const { synonyms } = synonymsFile([
      { glossary_id: 'g1', spelling: 'Abbasid' },
      { glossary_id: 'g1', spelling: 'Abbasiler' },
      { glossary_id: 'g1', spelling: 'abbasid' },
      { glossary_id: 'g2', spelling: 'Mihrab' },
      { glossary_id: 'g3', spelling: 'Iplik' },
      { glossary_id: 'g4', spelling: 'Iplik' },
      { glossary_id: 'g4', spelling: 'Ablaq' },
    ])
    expect(synonyms).toEqual({
      abbasid: ['Abbasiler'],
      abbasiler: ['Abbasid'],
      ablaq: ['Iplik'],
      iplik: ['Ablaq'],
    })
  })
})

describe('searchedSites', () => {
  const site = (slug: string) => ({ slug }) as Site

  it("leaves out the sites the search's instance file excludes, and refuses an unknown slug", () => {
    const dir = mkdtempSync(join(tmpdir(), 'instances-'))
    try {
      writeFileSync(join(dir, 'search.json'), JSON.stringify({ kind: 'search', slug: 'search', excluded_sites: ['comics-library'] }))
      expect(searchedSites([site('islamicart'), site('comics-library')], dir).map(s => s.slug)).toEqual(['islamicart'])
      expect(() => searchedSites([site('islamicart')], dir)).toThrow(/no instance file has/)
      writeFileSync(join(dir, 'search.json'), JSON.stringify({ kind: 'search', slug: 'search' }))
      expect(searchedSites([site('comics-library')], dir)).toHaveLength(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reads the real search instance file: the comics library is no MWNF product', () => {
    expect(searchedSites([site('islamicart'), site('comics-library')]).map(s => s.slug)).toEqual(['islamicart'])
  })
})
