import { describe, expect, it } from 'vitest'

import { byName, ownTranslationRow, rankItems } from '../../src/exporters/item-exporter.js'
import { hiddenPartnerIds } from '../../src/exporters/exhibition-exporter.js'
import { EXCLUDED_PARTNER_IDS, partnerLanguages } from '../../src/exporters/partner-exporter.js'
import { projectTone, siteHomeUrl } from '../../src/core/site-urls.js'

// Pass 6 of the exhibitions' readiness work: the package reads the model
// (instance files, contexts, Display orders, ids), never a legacy key, and
// invents no text.

describe('ownTranslationRow — no text from another context', () => {
  const rows = [
    { context_id: 'explore', name: 'Explore text' },
    { context_id: 'own', name: 'Own text' },
  ]

  it("takes the exhibition's own context first, then the item's project's", () => {
    expect(ownTranslationRow([...rows, { context_id: 'exh', name: 'Exhibition text' }], 'exh', 'own', undefined)?.name).toBe(
      'Exhibition text'
    )
    expect(ownTranslationRow(rows, 'exh', 'own', undefined)?.name).toBe('Own text')
  })

  it("never fills a missing language from another context's row", () => {
    expect(ownTranslationRow([rows[0]!], null, 'own', new Set(['explore', 'own']))).toBeUndefined()
  })

  it('reads an item with no project from the one context it has text in, none when several', () => {
    expect(ownTranslationRow([rows[0]!], null, null, new Set(['explore']))?.name).toBe('Explore text')
    expect(ownTranslationRow(rows, null, null, new Set(['explore', 'own']))).toBeUndefined()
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
  it("colours Explore's records in Explore's tone (exhibitions only), as the galleries' for the rest", () => {
    expect(projectTone('explore')).toBe('explore')
    expect(projectTone('islamicart')).toBe('isl')
    expect(projectTone('water-in-islam')).toBe('exh')
    expect(projectTone(null)).toBe('galleries')
  })

  it("gives an exhibition site's home page", () => {
    expect(siteHomeUrl('water-in-islam')).toMatch(/\/#\/$/)
  })
})
