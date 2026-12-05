import { describe, expect, it } from 'vitest'

import { buildCollectionImageEntry, imageTextsById, mergePlacements } from '../../src/exporters/collection-exporter.js'
import { minisiteLanguages } from '../../src/exporters/manifest-exporter.js'
import type { MinisiteInstance } from '../../src/minisite/instance.js'
import { resolveScope } from '../../src/minisite/scope.js'
import { itemShipped } from '../../../shared/drafts.mjs'

/**
 * A Sharing History mini-site's package is read from the database, narrowed
 * to one exhibition: its themes and subthemes, the items they place with
 * their parent records, and the museums those items name.
 */
const ROOT = '00000000-0000-4000-8000-000000000001'
const MUSEUM = '00000000-0000-4000-8000-0000000000aa'
const ELSEWHERE_MUSEUM = '00000000-0000-4000-8000-0000000000bb'

const instance: MinisiteInstance = {
  kind: 'minisite',
  slug: 'sharinghistory-travelling',
  name: 'Travelling',
  exporter: 'sharinghistory',
  parent: 'sharinghistory',
  collectionId: ROOT,
  partnerIds: [],
  packageName: '@museumwnf/sharinghistory-travelling-data',
}

const collections = [
  { id: ROOT, parent_id: 'root' },
  { id: 'theme', parent_id: ROOT },
  { id: 'subtheme', parent_id: 'theme' },
  { id: 'national', parent_id: ROOT, purpose: 'national-context' },
  { id: 'elsewhere', parent_id: 'root' },
]
const items = [
  { id: 'monument', type: 'monument', parent_id: null, partner_id: null },
  { id: 'detail', type: 'detail', parent_id: 'monument', partner_id: null },
  { id: 'painting', type: 'object', parent_id: null, partner_id: MUSEUM },
  { id: 'other', type: 'object', parent_id: null, partner_id: ELSEWHERE_MUSEUM },
]
const placements = [
  { collection_id: ROOT, item_id: 'painting' },
  { collection_id: 'subtheme', item_id: 'detail' },
  { collection_id: 'elsewhere', item_id: 'other' },
  { collection_id: 'national', item_id: 'other' },
]

/** The few queries resolveScope makes, answered from the arrays above. */
const db = {
  query: async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
    const ids = new Set(params as string[])
    if (sql.includes('FROM collections WHERE id =')) return collections.filter(c => ids.has(c.id)).map(c => ({ id: c.id })) as T[]
    if (sql.includes('WHERE parent_id IN')) {
      const pages = collections.filter(c => !sql.includes("purpose <> 'national-context'") || c.purpose !== 'national-context')
      return pages.filter(c => ids.has(c.parent_id)).map(c => ({ id: c.id })) as T[]
    }
    if (sql.includes('FROM collection_item')) {
      return placements.filter(p => ids.has(p.collection_id)).map(p => ({ id: p.item_id })) as T[]
    }
    if (sql.includes('SELECT DISTINCT parent_id AS id FROM items')) {
      return items.filter(i => ids.has(i.id) && i.parent_id).map(i => ({ id: i.parent_id })) as T[]
    }
    if (sql.includes('SELECT DISTINCT partner_id AS id FROM items')) {
      return [...new Set(items.filter(i => ids.has(i.id) && i.partner_id).map(i => i.partner_id))].map(id => ({ id })) as T[]
    }
    if (sql.includes('FROM partners')) return [MUSEUM].filter(id => ids.has(id)).map(id => ({ id })) as T[]
    throw new Error(`unexpected query: ${sql}`)
  },
}

describe('resolveScope', () => {
  it('keeps the exhibition, its themes and subthemes, not its national contexts nor anything beside it', async () => {
    const scope = await resolveScope(db, instance)
    expect(scope.collectionIds).toEqual([ROOT, 'theme', 'subtheme'])
  })

  it('keeps the placed items with their parent records, and the museums they name', async () => {
    const scope = await resolveScope(db, instance)
    expect(scope.itemIds).toEqual(['detail', 'monument', 'painting'])
    expect(scope.partnerIds).toEqual([MUSEUM])
  })

  it('asks only for shipped items, and keeps its collections whatever their draft flag (M17 B3, the Sharing History exception)', async () => {
    const asked: string[] = []
    const scope = await resolveScope(
      {
        query: async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
          asked.push(sql)
          return db.query<T>(sql, params)
        },
      },
      instance
    )
    expect(scope.collectionIds).toEqual([ROOT, 'theme', 'subtheme'])
    expect(asked.find(sql => sql.includes('FROM collection_item'))).toContain(itemShipped('i'))
    expect(asked.some(sql => sql.includes('draft FROM collections'))).toBe(false)
  })

  it('fails on a partner the database does not have', async () => {
    await expect(
      resolveScope(db, { ...instance, partnerIds: ['00000000-0000-4000-8000-00000000ffff'] })
    ).rejects.toThrow('No partner')
  })
})

describe('minisiteLanguages', () => {
  it('keeps a language only when every page of the exhibition has a title in it', () => {
    const titled = [
      { collection_id: ROOT, code: 'ar' },
      { collection_id: ROOT, code: 'en' },
      { collection_id: ROOT, code: 'es' },
      { collection_id: 'theme', code: 'en' },
      { collection_id: 'subtheme', code: 'en' },
    ]
    expect(minisiteLanguages(titled, [ROOT, 'theme', 'subtheme'])).toEqual(['en'])
  })

  it('leaves out a collection with no title at all: legacy listed it as no page', () => {
    const titled = [
      { collection_id: ROOT, code: 'en' },
      { collection_id: 'theme', code: 'en' },
    ]
    expect(minisiteLanguages(titled, [ROOT, 'theme', 'untitled'])).toEqual(['en'])
  })
})

describe('mergePlacements', () => {
  it("gives each picture its item's justification, and lists a related item once otherwise", () => {
    const justifications = { en: { partner: 'P', curator: 'C' } }
    expect(
      mergePlacements([
        { id: 'painting', display_order: 1, variant_order: 1, image_url: 'p1.jpg' },
        { id: 'print', display_order: 1, variant_order: 2, image_url: 'p2.jpg' },
        { id: 'painting', display_order: 1, variant_order: null, justifications, curator_status: 'Y' },
        { id: 'coin', display_order: 2, variant_order: null, justifications },
      ])
    ).toEqual([
      { id: 'painting', display_order: 1, variant_order: 1, image_url: 'p1.jpg', justifications, curator_status: 'Y' },
      { id: 'print', display_order: 1, variant_order: 2, image_url: 'p2.jpg' },
      { id: 'coin', display_order: 2, variant_order: null, justifications },
    ])
  })
})

describe('buildCollectionImageEntry', () => {
  it("carries an image's role, never a link from extra (pass 3)", () => {
    expect(
      buildCollectionImageEntry(
        { id: 'i1', alt_text: null, display_order: 1, extra: { link: 'https://example.org/partner' } },
        'logo',
        'https://img/logo.png'
      )
    ).toEqual({ id: 'i1', url: 'https://img/logo.png', alt_text: null, display_order: 1, type: 'logo' })
    expect(buildCollectionImageEntry({ id: 'i0', alt_text: null, display_order: 0, extra: null }, null, 'u', {})).toEqual({
      id: 'i0',
      url: 'u',
      alt_text: null,
      display_order: 0,
    })
  })
})

describe('imageTextsById (pass 6, N8)', () => {
  it("gives each image its own texts by language code, only the fields that hold one", () => {
    const rows = [
      { image_id: 'm1', language_id: 'eng', caption: 'A map', name: null, date: null, museum: null, location: null },
      { image_id: 'm1', language_id: 'fra', caption: 'Une carte', name: '', date: null, museum: null, location: null },
      { image_id: 'p1', language_id: 'eng', caption: null, name: 'Portrait', date: '1850', museum: 'Museum', location: 'Vienna' },
      { image_id: 'p1', language_id: 'xxx', caption: 'Unknown language', name: null, date: null, museum: null, location: null },
      { image_id: 'e1', language_id: 'eng', caption: '  ', name: null, date: null, museum: null, location: null },
    ]
    const texts = imageTextsById(rows, new Map([['eng', 'en'], ['fra', 'fr']]))
    expect(texts.get('m1')).toEqual({ en: { caption: 'A map' }, fr: { caption: 'Une carte' } })
    expect(texts.get('p1')).toEqual({ en: { name: 'Portrait', date: '1850', museum: 'Museum', location: 'Vienna' } })
    expect(texts.has('e1')).toBe(false)
    expect(buildCollectionImageEntry({ id: 'm1', alt_text: null, display_order: 2, extra: null }, 'map', 'u', texts.get('m1'))).toMatchObject({
      texts: { en: { caption: 'A map' } },
    })
  })
})
