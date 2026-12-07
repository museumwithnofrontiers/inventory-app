import { describe, expect, it } from 'vitest'
import {
  groupExploreMonuments,
  loadExploreMonumentRelations,
  loadMuseumBuildings,
} from '../../../shared/explore-monuments.mjs'

const member = (item: string, source: string, order: number | null = null, location = 'loc') => ({
  location,
  item,
  order,
  source,
})
const links = (pairs: Array<[string, string]>) => {
  const out = new Map<string, Set<string>>()
  for (const [a, b] of pairs) {
    out.set(a, (out.get(a) ?? new Set()).add(b))
    out.set(b, (out.get(b) ?? new Set()).add(a))
  }
  return out
}

describe('groupExploreMonuments (pass 10 M2)', () => {
  it('groups the records of one monument recorded several times on the best-ranked one', () => {
    const grouped = groupExploreMonuments(
      [member('vm', 'virtualMuseum'), member('tr', 'trails'), member('other', 'explore', 1)],
      { children: new Map(), links: links([['vm', 'tr']]) }
    )
    expect(grouped.get('loc')).toEqual([
      { main: 'tr', related: ['vm'], parts: [] },
      { main: 'other', related: [], parts: [] },
    ])
  })

  it('leads with a complex item, its parts in order, a placed part also a monument of its own', () => {
    const grouped = groupExploreMonuments(
      [member('stop', 'trails', 1), member('haram', 'explore')],
      { children: new Map([['haram', ['aqsa', 'stop']]]), links: new Map() }
    )
    expect(grouped.get('loc')).toEqual([
      { main: 'haram', related: [], parts: ['aqsa', 'stop'] },
      { main: 'stop', related: [], parts: [] },
    ])
  })

  it('groups direct links only: a museum building linked to a related record stays a monument', () => {
    const grouped = groupExploreMonuments(
      [member('tr', 'trails'), member('vm', 'virtualMuseum'), member('museum', 'virtualMuseum', 5)],
      { children: new Map(), links: links([['tr', 'vm'], ['vm', 'museum']]) }
    )
    expect(grouped.get('loc')?.map(m => m.main)).toEqual(['tr', 'museum'])
  })

  it('keeps each location apart and the membership order within one source', () => {
    const grouped = groupExploreMonuments(
      [member('b', 'virtualMuseum', 2, 'l2'), member('a', 'virtualMuseum', 1, 'l2'), member('a', 'virtualMuseum', null, 'l1')],
      { children: new Map(), links: links([['a', 'b']]) }
    )
    expect(grouped.get('l1')).toEqual([{ main: 'a', related: [], parts: [] }])
    expect(grouped.get('l2')).toEqual([{ main: 'a', related: ['b'], parts: [] }])
  })
})

describe('loadExploreMonumentRelations and loadMuseumBuildings', () => {
  it('reads shipped monument or object children and Explore-context links both ways', async () => {
    const sql: string[] = []
    const query = async (text: string) => {
      sql.push(text)
      if (text.includes('FROM items')) return [{ id: 'aqsa', parent_id: 'haram' }, { id: 'dome', parent_id: 'haram' }]
      if (text.includes('FROM item_item_links')) return [{ source_id: 'vm', target_id: 'tr' }]
      return [{ id: 'museum', monument_item_id: 'vm' }]
    }
    const relations = await loadExploreMonumentRelations(query, ['haram', 'vm'], 'explore-context')
    expect(relations.children.get('haram')).toEqual(['aqsa', 'dome'])
    expect([...(relations.links.get('tr') ?? [])]).toEqual(['vm'])
    expect(sql[0]).toContain("type NOT IN ('detail', 'picture')")
    expect(sql[0]).toContain('draft = 0')
    expect((await loadMuseumBuildings(query, ['vm'])).get('vm')).toEqual(['museum'])
  })
})
