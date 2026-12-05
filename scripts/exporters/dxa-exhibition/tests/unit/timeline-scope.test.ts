import { describe, expect, it } from 'vitest'

import {
  GLOBAL_TIMELINE_LIKE_PATTERNS,
  isGlobalCountryTimeline,
  orderTimelines,
  selectTimelines,
} from '../../src/exporters/timeline-exporter.js'
import type { Database } from '../../src/core/database.js'

/**
 * The DXA global timeline is a MERGE of two chronologies, and both halves of the
 * rule are easy to get wrong in opposite directions:
 *
 *  - too narrow (`mwnf3:hcr:country:%` alone, which is what the amulets fork
 *    ships) loses the Sharing History "Political Context" chronology: 8 of the
 *    26 countries the live API serves disappear and 315 of its 1,390 events go
 *    with them;
 *  - too wide (`mwnf3:hcr:%`) pulls in the Baroque Art chronology, which is a
 *    different site's data.
 *
 * These cases pin both edges. `isGlobalCountryTimeline` evaluates the very same
 * `GLOBAL_TIMELINE_LIKE_PATTERNS` array the SQL binds, so a change to the query
 * cannot pass while leaving the rule here untouched.
 */
describe('isGlobalCountryTimeline', () => {
  it('accepts the Discover Islamic Art country chronologies', () => {
    expect(isGlobalCountryTimeline('mwnf3:hcr:country:dz')).toBe(true)
    expect(isGlobalCountryTimeline('mwnf3:hcr:country:uk')).toBe(true)
  })

  it('accepts the Sharing History chronology, but only exhibition 2', () => {
    // "Political Context" — the exhibition dxa-api hardcodes in
    // app/MWNF/SQL/sh/Events.blade.php.
    expect(isGlobalCountryTimeline('mwnf3_sharing_history:sh_hcr:country:at:exhibition:2')).toBe(
      true
    )
    expect(isGlobalCountryTimeline('mwnf3_sharing_history:sh_hcr:country:gr:exhibition:2')).toBe(
      true
    )
  })

  it('rejects the other Sharing History exhibitions', () => {
    for (const exhibition of [1, 3, 4, 5, 8, 9, 10, 11]) {
      expect(
        isGlobalCountryTimeline(`mwnf3_sharing_history:sh_hcr:country:at:exhibition:${exhibition}`)
      ).toBe(false)
    }
  })

  /**
   * North Macedonia is the proof that filtering on exhibition 2 is the real
   * rule rather than a coincidence: it has exhibitions 4, 5, 8 and 9 and no
   * exhibition 2, and the live `/events/count?ic[]=mc` answers 0.
   */
  it('excludes a country whose only Sharing History exhibitions are not 2', () => {
    expect(isGlobalCountryTimeline('mwnf3_sharing_history:sh_hcr:country:mc:exhibition:4')).toBe(
      false
    )
    expect(isGlobalCountryTimeline('mwnf3_sharing_history:sh_hcr:country:mc:exhibition:9')).toBe(
      false
    )
  })

  it('rejects the Baroque Art chronology, which a bare mwnf3:hcr:% would catch', () => {
    expect(isGlobalCountryTimeline('mwnf3:hcr:bar:country:cz')).toBe(false)
    expect(isGlobalCountryTimeline('mwnf3:hcr:bar:country:pt')).toBe(false)
  })

  it('rejects the THG-local exhibition timelines', () => {
    expect(isGlobalCountryTimeline('mwnf3_thematic_gallery:timeline:47')).toBe(false)
  })

  it('rejects absent keys instead of matching everything', () => {
    expect(isGlobalCountryTimeline(null)).toBe(false)
    expect(isGlobalCountryTimeline(undefined)).toBe(false)
    expect(isGlobalCountryTimeline('')).toBe(false)
  })

  /**
   * The `_` in `sh_hcr` is a LIKE single-character wildcard unless escaped, so
   * an unescaped pattern would also match `sh-hcr`, `shXhcr` and friends.
   */
  it('escapes the underscores in the Sharing History keyspace', () => {
    expect(GLOBAL_TIMELINE_LIKE_PATTERNS[1]).toContain('\\_')
    expect(isGlobalCountryTimeline('mwnf3-sharing-history:shXhcr:country:at:exhibition:2')).toBe(
      false
    )
  })
})

/**
 * Pass 6: the exhibition's own chronology is the timeline whose collection is
 * the exhibition; `source` comes from the model (collection equality, the
 * project a Sharing History collection belongs to), never a key prefix; and an
 * instance file's `timeline_collection_ids` replaces the legacy selection.
 */
describe('selectTimelines', () => {
  const homeSites = { byProject: new Map([['sh-project', 'sharinghistory']]), bySiteCollection: new Map() }
  const stub = (rows: { own: unknown[]; legacy: unknown[]; byCollection: unknown[]; sh: unknown[] }) => {
    const calls: { sql: string; params: unknown[] }[] = []
    const db = {
      query: async (sql: string, params: unknown[] = []) => {
        calls.push({ sql, params })
        if (sql.includes('WHERE collection_id = ?')) return rows.own
        if (sql.includes('backward_compatibility LIKE')) return rows.legacy
        if (sql.includes('WHERE collection_id IN')) return rows.byCollection
        if (sql.includes('JOIN projects')) return rows.sh
        return []
      },
    } as unknown as Database
    return { db, calls }
  }
  const t = (id: string, country: string | null, collection: string | null, name = id) => ({
    id, internal_name: name, backward_compatibility: `legacy:${id}`, country_id: country, collection_id: collection,
  })

  it('takes the own chronology by collection and labels the worldwide ones from the model', async () => {
    const { db } = stub({
      own: [t('own', null, 'exh')],
      legacy: [t('dia-dz', 'dza', null), t('sh-dz', 'dza', 'sh-exhibition-2'), t('dia-at', 'aut', null)],
      byCollection: [],
      sh: [{ id: 'sh-exhibition-2' }],
    })
    const timelines = await selectTimelines(db, 'exh', homeSites, undefined)
    expect(timelines.map(x => [x.id, x.source])).toEqual([
      ['own', 'thg_local'],
      ['dia-at', 'mwnf3'],
      ['dia-dz', 'mwnf3'],
      ['sh-dz', 'sharing_history'],
    ])
  })

  it('ships the timelines of the collections of the instance file instead of the legacy selection', async () => {
    const { db, calls } = stub({
      own: [],
      legacy: [t('legacy', 'dza', null)],
      byCollection: [t('chosen', 'aut', 'col-1')],
      sh: [],
    })
    const timelines = await selectTimelines(db, 'exh', homeSites, ['col-1'])
    expect(timelines.map(x => x.id)).toEqual(['chosen'])
    expect(calls.some(c => c.sql.includes('backward_compatibility LIKE'))).toBe(false)
  })
})

describe('orderTimelines', () => {
  it('puts the country-less chronology first, then countries, own before DIA before Sharing History', () => {
    const rows = [
      { id: 'b', internal_name: 'b', country_id: 'aut', source: 'sharing_history' as const },
      { id: 'a', internal_name: 'a', country_id: 'aut', source: 'mwnf3' as const },
      { id: 'z', internal_name: 'z', country_id: null, source: 'thg_local' as const },
    ]
    expect(orderTimelines(rows).map(r => r.id)).toEqual(['z', 'a', 'b'])
  })
})
