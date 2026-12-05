import { describe, expect, it } from 'vitest'
import {
  dynastyCounts,
  dynastyLine,
  dynastyRanks,
  eventRanks,
  holderPartnerId,
  isFurtherAssociated,
  patronsLine,
  removeEndingPoint,
} from '../../src/core/site-fields.js'
import { exhibitionLinks, introductionLinks, minisiteOrigins } from '../../../shared/minisite-links.mjs'

describe('site fields (pass 3)', () => {
  it('finds the "Further Associated" entries by their English name', () => {
    expect(isFurtherAssociated('Further Associated Museums')).toBe(true)
    expect(isFurtherAssociated('further associated museums')).toBe(true)
    expect(isFurtherAssociated('Museum of Islamic Art')).toBe(false)
    expect(isFurtherAssociated(undefined)).toBe(false)
  })

  it('ranks dynasties by from_ad, undated last, else package order', () => {
    const ranks = dynastyRanks([
      { id: 'undated', from_ad: null },
      { id: 'b', from_ad: 750 },
      { id: 'a', from_ad: 661 },
      { id: 'b2', from_ad: 750 },
    ])
    expect([...ranks.entries()]).toEqual([
      ['a', 1],
      ['b', 2],
      ['b2', 3],
      ['undated', 4],
    ])
  })

  it('counts objects and monuments per dynasty', () => {
    const counts = dynastyCounts([
      { id: '1', type: 'object', dynasty_ids: ['d'] },
      { id: '2', type: 'monument', dynasty_ids: ['d', 'e'] },
      { id: '3', type: 'picture', dynasty_ids: ['d'] },
    ])
    expect(counts.get('d')).toEqual({ object_count: 1, monument_count: 1 })
    expect(counts.get('e')).toEqual({ object_count: 0, monument_count: 1 })
  })

  it('ranks events by first year, then display order', () => {
    const ranks = eventRanks([
      { id: 'late', year_from: 900, display_order: 1 },
      { id: 'second', year_from: 700, display_order: 2 },
      { id: 'first', year_from: 700, display_order: 1 },
      { id: 'none', year_from: null, display_order: 1 },
    ])
    expect([...ranks.keys()]).toEqual(['none', 'first', 'second', 'late'])
  })

  it('removes the ending point as viewer-core does', () => {
    expect(removeEndingPoint('Umayyad.')).toBe('Umayyad')
    expect(removeEndingPoint('3rd century B.C.')).toBe('3rd century B.C.')
    expect(removeEndingPoint('and so on...')).toBe('and so on')
    expect(removeEndingPoint('.')).toBe('.')
    expect(removeEndingPoint(null)).toBe('')
  })

  it('writes the dynasty line from the free text, else the linked names in that language', () => {
    const names = { d1: { name: 'Umayyads' }, d2: { name: 'Abbasids' }, d3: {} }
    expect(dynastyLine('Umayyad period.', ['d1'], names)).toBe('Umayyad period')
    expect(dynastyLine('', ['d1', 'd3', 'd2'], names)).toBe('Umayyads, Abbasids')
    expect(dynastyLine(undefined, [], names)).toBe('')
  })

  it("writes a monument's patrons, else its original owner", () => {
    expect(patronsLine({ patrons: 'Caliph', initial_owner: 'Owner' })).toBe('Caliph')
    expect(patronsLine({ initial_owner: 'Owner' })).toBe('Owner')
    expect(patronsLine({})).toBeNull()
  })
})

describe('holder partner', () => {
  it("links an object's holder to its partner, not an associated one, never a monument's", () => {
    const partners = new Map([
      ['p', { id: 'p', level: 'partner' }],
      ['a', { id: 'a', level: 'associated_partner' }],
    ])
    expect(holderPartnerId({ id: '1', type: 'object', partner_id: 'p' }, partners)).toBe('p')
    expect(holderPartnerId({ id: '2', type: 'object', partner_id: 'a' }, partners)).toBeNull()
    expect(holderPartnerId({ id: '3', type: 'monument', partner_id: 'p' }, partners)).toBeNull()
    expect(holderPartnerId({ id: '4', type: 'object', partner_id: null }, partners)).toBeNull()
  })
})

describe('mini-site links', () => {
  const origin = 'https://example.org/islamicart-water'
  const sites = [
    { slug: 'islamicart-water', kind: 'minisite', name: 'Water', parent: 'islamicart', origin, itemPath: '/item/:id', rule: { type: 'subtree', collectionId: 'exh' } },
    { slug: 'islamicart-intro', kind: 'minisite', name: 'Intro', parent: 'islamicart', origin: 'https://example.org/intro', itemPath: '/item/:id', rule: { type: 'subtree', collectionId: 'intro' } },
    { slug: 'other', kind: 'minisite', name: 'Other', parent: 'baroqueart', origin: 'https://example.org/other', itemPath: '/item/:id', rule: { type: 'subtree', collectionId: 'x' } },
  ] as never

  it('names the mini-sites of one parent', () => {
    expect([...minisiteOrigins(sites, 'islamicart').entries()]).toEqual([
      ['exh', origin],
      ['intro', 'https://example.org/intro'],
    ])
  })

  it('addresses an exhibition and lists, per item, the first page of each theme placing it', () => {
    const collections = [
      { id: 'root', parent_id: 'project', purpose: 'exhibitions-root' },
      { id: 'exh', parent_id: 'root', display_order: 1 },
      { id: 't2', parent_id: 'exh', display_order: 2 },
      { id: 't1', parent_id: 'exh', display_order: 1 },
      { id: 'p1', parent_id: 't1', display_order: 1, items: [{ id: 'i' }] },
      { id: 'p2', parent_id: 't1', display_order: 2, items: [{ id: 'i' }] },
      { id: 'p3', parent_id: 't2', items: ['i'] },
    ]
    const { urls, onDisplayIn } = exhibitionLinks(collections, minisiteOrigins(sites, 'islamicart'))
    expect(urls.get('exh')).toBe(`${origin}/#/`)
    expect(urls.get('t2')).toBe(`${origin}/#/exhibition/2/1`)
    expect(urls.get('p2')).toBe(`${origin}/#/exhibition/1/2`)
    expect(onDisplayIn.get('i')).toEqual([
      { exhibition_id: 'exh', theme_id: 't1', url: `${origin}/#/exhibition/1/1` },
      { exhibition_id: 'exh', theme_id: 't2', url: `${origin}/#/exhibition/2/1` },
    ])
  })

  it("addresses the introduction under the marker's one child", () => {
    const collections = [
      { id: 'marker', parent_id: 'project', purpose: 'artistic-introduction-root' },
      { id: 'intro', parent_id: 'marker' },
      { id: 'theme', parent_id: 'intro', display_order: 1 },
      { id: 'page', parent_id: 'theme', display_order: 1 },
    ]
    const urls = introductionLinks(collections, minisiteOrigins(sites, 'islamicart'))
    expect(urls.get('intro')).toBe('https://example.org/intro/#/')
    expect(urls.get('theme')).toBe('https://example.org/intro/#/page/1/1')
    expect(urls.get('page')).toBe('https://example.org/intro/#/page/1/1')
  })
})
