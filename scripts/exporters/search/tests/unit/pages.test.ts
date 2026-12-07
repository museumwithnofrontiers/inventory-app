import { describe, expect, it } from 'vitest'

import { exploreMonuments, resolveItemPages } from '../../../shared/pages.mjs'
import type { Site, SiteLink } from '../../../shared/sites.mjs'

const LOC = 'a743b6f7-ecc4-5665-83e5-867604ed31a4'
const ISL_A = '039d2f5d-461a-5a1d-8e3f-0de426d00dc5'
const TRAVELS = '289ef8ef-f6b2-5883-932e-dfca0da0b55d'
const ISL_B = 'd5c5f093-ca34-5969-a805-e9d059622bea'

// Explore monument 529 in Saragossa (staging, 2026-11-13): an Islamic Art record
// listed first, the Travels record, and the Mudéjar part of the Aljafería,
// linked to each other in the Explore context; another monument beside them.
const KEYS = new Map([
  [ISL_B, 'virtualMuseum'],
  [ISL_A, 'virtualMuseum'],
  [TRAVELS, 'trails'],
  ['other', 'explore'],
])
const members = [ISL_B, ISL_A, TRAVELS, 'other'].map(item => ({
  location: LOC,
  item,
  order: item === 'other' ? 1 : null,
  source: KEYS.get(item) ?? null,
}))
const pairs = [
  [ISL_A, ISL_B],
  [ISL_A, TRAVELS],
  [ISL_B, TRAVELS],
]
const both = (list: string[][]) => {
  const links = new Map<string, Set<string>>()
  for (const [a, b] of list) {
    links.set(a!, (links.get(a!) ?? new Set()).add(b!))
    links.set(b!, (links.get(b!) ?? new Set()).add(a!))
  }
  return links
}
const relations = { children: new Map<string, string[]>(), links: both(pairs) }

// Each record's source (record-source.mjs), as the database would give it.
const sourcesOf = async () => KEYS

describe('exploreMonuments, as Explore groups a location', () => {
  it('opens every record of a monument on its best-ranked one', () => {
    const pages = exploreMonuments(members, relations)
    for (const id of [ISL_A, ISL_B, TRAVELS]) expect(pages.get(id)).toEqual([{ location: LOC, main: TRAVELS }])
    expect(pages.get('other')).toEqual([{ location: LOC, main: 'other' }])
  })

  it('keeps the membership order among records of one source', () => {
    const pages = exploreMonuments(members.filter(m => m.item !== TRAVELS), relations)
    expect(pages.get(ISL_B)).toEqual([{ location: LOC, main: ISL_A }])
  })

  it('groups only direct links: a record linked to a related record alone is a monument of its own', () => {
    const pages = exploreMonuments(members, { children: new Map(), links: both([[TRAVELS, ISL_A], [ISL_A, ISL_B]]) })
    expect(pages.get(ISL_A)).toEqual([{ location: LOC, main: TRAVELS }])
    expect(pages.get(ISL_B)).toEqual([{ location: LOC, main: ISL_B }])
  })

  it('leads with a complex item, opening its parts on it; a part placed in the location is also a monument', () => {
    const complex = [
      { location: LOC, item: 'haram', order: null, source: 'explore' },
      { location: LOC, item: 'stop', order: 1, source: 'trails' },
    ]
    const pages = exploreMonuments(complex, { children: new Map([['haram', ['dome', 'stop']]]), links: new Map() })
    expect(pages.get('haram')).toEqual([{ location: LOC, main: 'haram' }])
    expect(pages.get('dome')).toEqual([{ location: LOC, main: 'haram' }])
    expect(pages.get('stop')).toEqual([
      { location: LOC, main: 'stop' },
      { location: LOC, main: 'haram' },
    ])
  })
})

describe('resolveItemPages', () => {
  const site = (slug: string, rule: Site['rule']): Site => ({
    slug, kind: 'standalone', name: slug, parent: null, origin: `https://x.test/${slug}`,
    itemPath: slug === 'explore' ? '/monument/:id' : '/item/:id', rule,
  })
  const sites = [
    site('islamicart', { type: 'project', projectIds: ['p'] }),
    site('explore', { type: 'tree', rootPurpose: 'explore-root', memberOf: null }),
    site('travels', { type: 'tree', rootPurpose: 'travels-root', memberOf: ['location'] }),
  ]
  const link = (slug: string, id: string): SiteLink => {
    const path = (slug === 'explore' ? '/monument/:id' : '/item/:id').replace(':id', id)
    return { site: slug, path, url: `https://x.test/${slug}/#${path}` }
  }
  const collections = [
    { id: 'root-e', parent_id: null, type: 'collection', purpose: 'explore-root' },
    { id: 'region', parent_id: 'root-e', type: 'region', purpose: null },
    { id: LOC, parent_id: 'region', type: 'location', purpose: null },
    { id: 'root-t', parent_id: null, type: 'collection', purpose: 'travels-root' },
    { id: 'trail', parent_id: 'root-t', type: 'exhibition trail', purpose: null },
    { id: 'itin', parent_id: 'trail', type: 'itinerary', purpose: null },
    { id: 'tloc', parent_id: 'itin', type: 'location', purpose: null },
  ]
  const query = async (sql: string, params: (string | number | null)[] = []) => {
    if (sql.startsWith('SELECT id, parent_id, type, purpose FROM collections')) return collections
    if (sql.includes('SELECT DISTINCT ci.collection_id')) return params.includes(ISL_B) || params.includes(TRAVELS) ? [{ collection_id: LOC }] : []
    if (sql.includes('SELECT ci.collection_id, ci.item_id, ci.display_order')) {
      return members.map(m => ({ collection_id: m.location, item_id: m.item, display_order: m.order }))
    }
    if (sql.startsWith('SELECT context_id FROM collections')) return [{ context_id: 'explore-context' }]
    if (sql.includes('FROM items') && sql.includes('parent_id IN')) return []
    if (sql.includes('FROM item_item_links')) return pairs.map(([source_id, target_id]) => ({ source_id, target_id }))
    if (sql.includes('SELECT ci.item_id, ci.collection_id')) return params.includes(TRAVELS) ? [{ item_id: TRAVELS, collection_id: 'tloc' }] : []
    throw new Error(`unexpected query ${sql}`)
  }

  it("sends Explore to the monument's main record, Travels to the itinerary's gallery, and keeps the others", async () => {
    const links = new Map([
      [ISL_B, [link('islamicart', ISL_B), link('explore', ISL_B)]],
      [TRAVELS, [link('explore', TRAVELS), link('travels', TRAVELS)]],
    ])
    const pages = await resolveItemPages(query, links, sites, new Map(), { sourcesOf })
    expect(pages.get(ISL_B)?.map(l => l.path)).toEqual([`/item/${ISL_B}`, `/monument/${TRAVELS}?location=${LOC}`])
    expect(pages.get(TRAVELS)?.map(l => l.path)).toEqual([`/monument/${TRAVELS}?location=${LOC}`, '/itinerary/itin?tab=vl'])
    expect(pages.get(TRAVELS)?.[1].url).toBe('https://x.test/travels/#/itinerary/itin?tab=vl')
  })

  it('drops a mini-site link: its items show on its exhibition pages, not on item pages', async () => {
    const withMini = [...sites, { ...site('islamicart-mudejar-art', { type: 'subtree', collectionId: 'c' }), kind: 'minisite' }]
    const links = new Map([[ISL_B, [link('islamicart', ISL_B), link('islamicart-mudejar-art', ISL_B)]]])
    const pages = await resolveItemPages(query, links, withMini, new Map(), { sourcesOf })
    expect(pages.get(ISL_B)?.map(l => l.site)).toEqual(['islamicart'])
  })

  it("opens a mini-site link on the first page placing the item when asked (the search), else drops it", async () => {
    const mudejar = { ...site('islamicart-mudejar-art', { type: 'subtree', collectionId: 'ex2' }), kind: 'minisite', parent: 'islamicart' }
    const intro = { ...site('islamicart-artistic-introduction', { type: 'subtree', collectionId: 'intro' }), kind: 'minisite', parent: 'islamicart' }
    const baroque = { ...site('baroqueart-devotion', { type: 'subtree', collectionId: 'bar' }), kind: 'minisite', parent: 'baroqueart' }
    const shared = { ...site('sharinghistory-migrations', { type: 'subtree', collectionId: 'sh' }), kind: 'minisite', parent: 'sharinghistory' }
    // Another product's exhibitions root first: each root is read alone.
    const tree = [
      { id: 'broot', parent_id: null, purpose: 'exhibitions-root', display_order: null },
      { id: 'bar', parent_id: 'broot', purpose: null, display_order: 1 },
      { id: 'bth', parent_id: 'bar', purpose: null, display_order: 1 },
      { id: 'bp', parent_id: 'bth', purpose: null, display_order: 1 },
      { id: 'shroot', parent_id: null, purpose: 'exhibitions-root', display_order: null },
      { id: 'sh', parent_id: 'shroot', purpose: null, display_order: 1 },
      { id: 'shth', parent_id: 'sh', purpose: null, display_order: 1 },
      { id: 'shp', parent_id: 'shth', purpose: null, display_order: 1 },
      { id: 'root', parent_id: null, purpose: 'exhibitions-root', display_order: null },
      { id: 'iroot', parent_id: null, purpose: 'artistic-introduction-root', display_order: null },
      { id: 'ex1', parent_id: 'root', purpose: null, display_order: 1 },
      { id: 'ex2', parent_id: 'root', purpose: null, display_order: 2 },
      { id: 'th1', parent_id: 'ex2', purpose: null, display_order: 1 },
      { id: 'th2', parent_id: 'ex2', purpose: null, display_order: 2 },
      { id: 'p21', parent_id: 'th2', purpose: null, display_order: 1 },
      { id: 'p22', parent_id: 'th2', purpose: null, display_order: 2 },
      { id: 'intro', parent_id: 'iroot', purpose: null, display_order: null },
      { id: 'it1', parent_id: 'intro', purpose: null, display_order: 1 },
      { id: 'ip1', parent_id: 'it1', purpose: null, display_order: 1 },
    ]
    const placed = [
      { collection_id: 'ip1', item_id: ISL_B },
      { collection_id: 'p22', item_id: ISL_B },
      { collection_id: 'p21', item_id: ISL_A },
      { collection_id: 'bp', item_id: ISL_A },
      { collection_id: 'shp', item_id: ISL_A },
    ]
    const sql: string[] = []
    const q = async (text: string, params: (string | number | null)[] = []) => {
      sql.push(text)
      if (text.startsWith('SELECT id, parent_id, purpose, display_order FROM collections')) return tree
      if (text.includes('AS placed')) return placed.filter(p => params.includes(p.item_id))
      return query(text, params)
    }
    const all = [...sites, mudejar, intro, baroque, shared]
    const links = new Map([
      [ISL_B, [link('islamicart', ISL_B), link('islamicart-mudejar-art', ISL_B), link('islamicart-artistic-introduction', ISL_B)]],
      [ISL_A, [link('islamicart-mudejar-art', ISL_A), link('baroqueart-devotion', ISL_A), link('sharinghistory-migrations', ISL_A)]],
    ])
    const pages = await resolveItemPages(q, links, all, new Map(), { minisitePages: true, sourcesOf })
    expect(pages.get(ISL_B)).toEqual([
      link('islamicart', ISL_B),
      { site: 'islamicart-mudejar-art', path: '/exhibition/2/2', url: 'https://x.test/islamicart-mudejar-art/#/exhibition/2/2' },
      { site: 'islamicart-artistic-introduction', path: '/page/1/1', url: 'https://x.test/islamicart-artistic-introduction/#/page/1/1' },
    ])
    // Baroque Art's mini-sites are numbered by the same rule; Sharing History's otherwise: dropped.
    expect(pages.get(ISL_A)?.map(l => `${l.site}${l.path}`)).toEqual(['islamicart-mudejar-art/exhibition/2/1', 'baroqueart-devotion/exhibition/1/1'])
    sql.length = 0
    const plain = await resolveItemPages(q, links, all, new Map(), { sourcesOf })
    expect(plain.get(ISL_B)?.map(l => l.site)).toEqual(['islamicart'])
    expect(sql.some(t => t.includes('display_order FROM collections'))).toBe(false)
  })

  it('opens a detail on its monument, and drops a link no page opens', async () => {
    const links = new Map([
      ['detail-1', [link('explore', 'detail-1')]],
      ['nowhere', [link('explore', 'nowhere'), link('travels', 'nowhere')]],
    ])
    const pages = await resolveItemPages(query, links, sites, new Map([['detail-1', ISL_B], ['nowhere', null]]), { sourcesOf })
    expect(pages.get('detail-1')?.map(l => l.path)).toEqual([`/monument/${TRAVELS}?location=${LOC}`])
    expect(pages.get('nowhere')).toEqual([])
  })
})
