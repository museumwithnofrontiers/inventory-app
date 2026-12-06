import { describe, expect, it } from 'vitest'

import { byName, rankItems, textContextOf } from '../../src/exporters/item-exporter.js'
import { hiddenPartnerIds } from '../../src/exporters/exhibition-exporter.js'
import { EXCLUDED_PARTNER_IDS, partnerLanguages } from '../../src/exporters/partner-exporter.js'
import { projectTone, siteHomeUrl } from '../../src/core/site-urls.js'
import { selectTimelines } from '../../src/exporters/timeline-exporter.js'

// Pass 6 of the exhibitions' readiness work: the package reads the model
// (instance files, contexts, Display orders, ids), never a legacy key, and
// invents no text.

describe('textContextOf — the whole record from one context (decision C)', () => {
  const contexts = (...ids: string[]) => new Set(ids)

  it("takes the exhibition's context first, then the item's project's, for every language at once", () => {
    expect(textContextOf(contexts('exh', 'own', 'explore'), 'exh', 'own', [])).toBe('exh')
    expect(textContextOf(contexts('own', 'explore'), 'exh', 'own', [])).toBe('own')
  })

  it("then the instance's text contexts, in the file's order", () => {
    expect(textContextOf(contexts('explore', 'travels'), 'exh', 'iam', ['travels', 'explore'])).toBe('travels')
    expect(textContextOf(contexts('explore'), 'exh', 'iam', ['travels', 'explore'])).toBe('explore')
  })

  it('never another context than those: no text when none of them holds one', () => {
    expect(textContextOf(contexts('explore', 'travels'), 'exh', 'iam', [])).toBeUndefined()
    expect(textContextOf(undefined, 'exh', 'iam', ['travels'])).toBeUndefined()
  })

  it('reads an item with no project from the one context it has text in, none when several', () => {
    expect(textContextOf(contexts('explore'), null, null, [])).toBe('explore')
    expect(textContextOf(contexts('explore', 'own'), null, null, [])).toBeUndefined()
    expect(textContextOf(contexts('explore', 'travels'), null, null, ['travels'])).toBe('travels')
  })
})

describe('sort_key', () => {
  it('ranks by English country, English partner, placement Display order, internal name, id — no legacy key', () => {
    const items = [
      { id: 'd', internal_name: 'b', country_id: 'aut', partner_id: 'p1' },
      { id: 'c', internal_name: 'a', country_id: 'aut', partner_id: 'p1' },
      { id: 'b', internal_name: 'z', country_id: 'aut', partner_id: 'p1' },
      { id: 'a', internal_name: 'a', country_id: 'dza', partner_id: 'p1' },
    ]
    const ranks = rankItems(
      items,
      new Map([['aut', 'Austria'], ['dza', 'Algeria']]),
      new Map([['p1', 'Museum']]),
      new Map([['b', 1], ['c', null], ['d', null]])
    )
    expect([...ranks].sort((x, y) => x[1] - y[1]).map(([id]) => id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('related items by name (rule M3)', () => {
  it('orders by English name in English collation, then id, unnamed last', () => {
    const names = new Map([['x', 'élan'], ['y', 'Arch'], ['z', 'arch']])
    const sorted = [{ id: 'n' }, { id: 'x' }, { id: 'z' }, { id: 'y' }].sort(byName(names))
    expect(sorted.map(e => e.id)).toEqual(['y', 'z', 'x', 'n'])
  })
})

describe('hidden partners', () => {
  it("reads each entry's partner_id, in order, once, never the legacy key", () => {
    expect(
      hiddenPartnerIds([
        { partner_id: 'b', backward_compatibility: 'mwnf3:museums:B:x' },
        { backward_compatibility: 'mwnf3:museums:C:x' },
        { partner_id: 'a' },
        { partner_id: 'b' },
      ])
    ).toEqual(['b', 'a'])
    expect(hiddenPartnerIds(undefined)).toEqual([])
  })
})

describe('partners', () => {
  it("drops legacy's two partners by id", () => {
    expect(EXCLUDED_PARTNER_IDS).toEqual(['6515b7b4-bcb4-5653-a776-ebb7bb63c3cc', 'ebb386cd-acd2-5c63-af99-2adb2508017c'])
  })

  it("lists a Sharing History partner's languages only where it has a description, by project not key", () => {
    const byLang = { en: { name: 'A', description: 'Text' }, fr: { name: 'A', description: null } }
    expect(partnerLanguages(true, byLang)).toEqual(['en'])
    expect(partnerLanguages(false, byLang)).toEqual(['en', 'fr'])
  })
})

describe('project tone', () => {
  it("colours a project by its home site, as the galleries' exporter does", () => {
    expect(projectTone('islamicart')).toBe('isl')
    expect(projectTone('water-in-islam')).toBe('exh')
    expect(projectTone(null)).toBe('galleries')
  })

  it("gives an exhibition site's home page", () => {
    expect(siteHomeUrl('water-in-islam')).toMatch(/\/#\/$/)
  })
})

describe('selectTimelines — the worldwide timelines by collection (X7)', () => {
  const fakeDb = (rows: Record<string, unknown[]>) => {
    const sqls: string[] = []
    return {
      sqls,
      db: {
        query: async (sql: string, params: unknown[] = []) => {
          sqls.push(sql)
          if (sql.includes('WHERE collection_id = ?')) return rows[String(params[0])] ?? []
          if (sql.includes('WHERE collection_id IN')) return params.flatMap(id => rows[String(id)] ?? [])
          return []
        },
      } as unknown as Parameters<typeof selectTimelines>[0],
    }
  }
  const timeline = (id: string, collection_id: string, country_id: string | null) =>
    ({ id, internal_name: id, backward_compatibility: null, country_id, collection_id })
  const homeSites = { byProject: new Map(), bySiteCollection: new Map() }

  it("ships the exhibition's own and the named collections' timelines, reading no legacy key", async () => {
    const { db, sqls } = fakeDb({ exh: [timeline('own', 'exh', null)], dia: [timeline('dz', 'dia', 'dza')] })
    const shipped = await selectTimelines(db, 'exh', homeSites, ['dia'])
    expect(shipped.map(t => [t.id, t.source])).toEqual([['own', 'thg_local'], ['dz', 'mwnf3']])
    expect(sqls.join(' ')).not.toMatch(/backward_compatibility LIKE|LIKE/)
  })

  it('ships no worldwide timeline when the instance names no collection', async () => {
    const { db } = fakeDb({ exh: [timeline('own', 'exh', null)], dia: [timeline('dz', 'dia', 'dza')] })
    expect((await selectTimelines(db, 'exh', homeSites, undefined)).map(t => t.id)).toEqual(['own'])
  })
})
