import { describe, expect, it } from 'vitest'

import { selectWorldwideTimelines, timelineSources } from '../../src/exporters/timeline-exporter.js'
import type { TimelineRow } from '../../src/exporters/timeline-exporter.js'
import type { Database } from '../../src/core/database.js'
import type { HomeSites } from '../../src/core/instance.js'

/**
 * The gallery timeline is legacy's merge of two chronologies: Discover Islamic
 * Art's country timelines and Sharing History's exhibition 2. Since the pass 6
 * re-import each belongs to a collection, and the instance file names those
 * collections (`timeline_collection_ids`, M5). No legacy key is read.
 */
const DIA = '0227731c-df1e-5f3e-8a97-45ca3e10bf2a'
const SH2 = '800eafca-271f-5e32-b26c-35205b5d53db'

const timeline = (id: string, collectionId: string | null): TimelineRow => ({
  id,
  internal_name: id,
  backward_compatibility: null,
  country_id: 'esp',
  collection_id: collectionId,
})

describe('selectWorldwideTimelines', () => {
  it('selects the timelines of the named collections, by collection id only', async () => {
    const asked: { sql: string; params: unknown[] }[] = []
    const db = {
      query: async (sql: string, params: unknown[] = []) => {
        asked.push({ sql, params })
        return [timeline('t1', DIA)]
      },
    } as unknown as Database
    const rows = await selectWorldwideTimelines(db, [DIA, SH2])
    expect(rows.map(r => r.id)).toEqual(['t1'])
    expect(asked[0]!.sql).toContain('collection_id IN (?, ?)')
    expect(asked[0]!.sql).not.toContain('backward_compatibility LIKE')
    expect(asked[0]!.params).toEqual([DIA, SH2])
  })

  it('ships no timeline when the instance names no collection', async () => {
    const db = {
      query: async () => {
        throw new Error('no query expected')
      },
    } as unknown as Database
    expect(await selectWorldwideTimelines(db, [])).toEqual([])
  })
})

describe('timelineSources', () => {
  const homeSites: HomeSites = {
    byProject: new Map([
      ['sh-project', 'sharinghistory'],
      ['isl-project', 'islamicart'],
    ]),
    bySiteCollection: new Map(),
    exhibitionSites: new Map(),
  }

  it("labels a timeline Sharing History's when its collection is in a Sharing History project's context", async () => {
    const asked: unknown[][] = []
    const db = {
      query: async (_sql: string, params: unknown[] = []) => {
        asked.push(params)
        return [{ id: SH2 }]
      },
    } as unknown as Database
    const sources = await timelineSources(db, [timeline('dia', DIA), timeline('sh', SH2)], homeSites)
    expect(sources.get('dia')).toBe('mwnf3')
    expect(sources.get('sh')).toBe('sharing_history')
    expect(asked[0]).toEqual([DIA, SH2, 'sh-project'])
  })
})
