import { describe, expect, it } from 'vitest'

import {
  exhibitionLinks,
  holderPartnerId,
  partnerItemIds,
  profileLanguages,
  sortRanks,
  type CollectionRecord,
  type ItemRecord,
} from '../../src/core/site-fields.js'
import { minisiteOrigins } from '../../src/exporters/site-fields-exporter.js'

const item = (id: string, overrides: Partial<ItemRecord> = {}): ItemRecord => ({
  id,
  type: 'object',
  partner_id: null,
  start_date: null,
  mwnf_reference: null,
  ...overrides,
})

describe('sortRanks', () => {
  it('orders by start date, a record with none first, then the MWNF reference, then the id', () => {
    const ranks = sortRanks([
      item('c', { start_date: 1700, mwnf_reference: 'HU 2' }),
      item('b', { start_date: 1700, mwnf_reference: 'CZ 10' }),
      item('a', { start_date: 1700, mwnf_reference: 'CZ 9' }),
      item('z', { start_date: null, mwnf_reference: 'IT 1' }),
      item('d', { start_date: 1650, mwnf_reference: 'PT 1' }),
    ])
    expect([...ranks.entries()].sort((x, y) => x[1] - y[1]).map(([id]) => id)).toEqual([
      'z',
      'd',
      'a',
      'b',
      'c',
    ])
  })
})

describe('holderPartnerId', () => {
  const partners = new Map([
    ['p1', { id: 'p1', type: 'museum', level: 'partner' }],
    ['p2', { id: 'p2', type: 'museum', level: 'associated_partner' }],
  ])
  it('links the partner', () =>
    expect(holderPartnerId(item('i', { partner_id: 'p1' }), partners)).toBe('p1'))
  it('does not link an associated partner', () =>
    expect(holderPartnerId(item('i', { partner_id: 'p2' }), partners)).toBeNull())
  it('is null for a partner outside the package', () =>
    expect(holderPartnerId(item('i', { partner_id: 'p9' }), partners)).toBeNull())
})

describe('exhibitionLinks', () => {
  const collections: CollectionRecord[] = [
    { id: 'root', parent_id: null, purpose: 'exhibitions-root' },
    { id: 'ex1', parent_id: 'root', display_order: 1 },
    { id: 'ex2', parent_id: 'root', display_order: 2 },
    // Themes of ex1, given out of order: the second is display_order 1.
    { id: 't2', parent_id: 'ex1', display_order: 2 },
    { id: 't1', parent_id: 'ex1', display_order: 1 },
    { id: 'p1', parent_id: 't1', display_order: 1, items: [{ id: 'i1' }] },
    { id: 'p2', parent_id: 't1', display_order: 2, items: [{ id: 'i1' }, { id: 'i2' }] },
    { id: 'p3', parent_id: 't2', display_order: 1, items: [{ id: 'i2' }] },
    { id: 'u1', parent_id: 'ex2', display_order: 1 },
    { id: 'q1', parent_id: 'u1', display_order: 1, items: [{ id: 'i1' }] },
  ]
  const minisites = new Map([['ex1', 'https://example.org/ex-one']])
  const { urls, onDisplayIn } = exhibitionLinks(collections, minisites)

  it('addresses an exhibition, a theme and a page on the mini-site, 1-based', () => {
    expect(urls.get('ex1')).toBe('https://example.org/ex-one/#/')
    expect(urls.get('t1')).toBe('https://example.org/ex-one/#/exhibition/1/1')
    expect(urls.get('t2')).toBe('https://example.org/ex-one/#/exhibition/2/1')
    expect(urls.get('p2')).toBe('https://example.org/ex-one/#/exhibition/1/2')
    expect(urls.get('p3')).toBe('https://example.org/ex-one/#/exhibition/2/1')
  })

  it('gives no address to an exhibition without a mini-site', () => {
    expect(urls.has('ex2')).toBe(false)
    expect(urls.has('q1')).toBe(false)
  })

  it('lists the first page of each exhibition and theme that places the item', () => {
    expect(onDisplayIn.get('i1')).toEqual([
      { exhibition_id: 'ex1', theme_id: 't1', url: 'https://example.org/ex-one/#/exhibition/1/1' },
      { exhibition_id: 'ex2', theme_id: 'u1', url: null },
    ])
    expect(onDisplayIn.get('i2')).toEqual([
      { exhibition_id: 'ex1', theme_id: 't1', url: 'https://example.org/ex-one/#/exhibition/1/2' },
      { exhibition_id: 'ex1', theme_id: 't2', url: 'https://example.org/ex-one/#/exhibition/2/1' },
    ])
  })

  it('is empty without an exhibitions root', () => {
    expect(exhibitionLinks([{ id: 'x', parent_id: null }], minisites).urls.size).toBe(0)
  })
})

describe('partnerItemIds', () => {
  it("lists a museum's objects and an institution's monuments, in rank order", () => {
    const items = [
      item('o2', { partner_id: 'm' }),
      item('o1', { partner_id: 'm' }),
      item('mon', { partner_id: 'm', type: 'monument' }),
      item('mon2', { partner_id: 'inst', type: 'monument' }),
    ]
    const ranks = new Map([
      ['o1', 1],
      ['o2', 2],
      ['mon', 3],
      ['mon2', 4],
    ])
    expect(partnerItemIds({ id: 'm', type: 'museum' }, items, ranks)).toEqual(['o1', 'o2'])
    expect(partnerItemIds({ id: 'inst', type: 'institution' }, items, ranks)).toEqual(['mon2'])
  })
})

describe('profileLanguages', () => {
  it('keeps the languages whose text has a description, in the given order', () => {
    const texts = new Map([
      ['en', { p: { description: 'About' } }],
      ['de', { p: { description: '' } }],
      ['it', { p: { description: 'Informazioni' } }],
    ])
    expect(profileLanguages('p', ['it', 'de', 'en', 'cs'], texts)).toEqual(['it', 'en'])
  })
})

describe('minisiteOrigins', () => {
  it("maps each of this site's mini-sites from its collection to its origin", () => {
    const origins = minisiteOrigins()
    expect(origins.get('7b1abeea-6930-5264-b1ee-9c77bec1e5b9')).toBe(
      'https://museumwithnofrontiers.github.io/baroqueart-absolutism'
    )
    expect(origins.size).toBe(8)
  })
})
