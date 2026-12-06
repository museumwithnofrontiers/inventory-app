import { describe, expect, it } from 'vitest'

import { loadTimelineCollections } from '../../src/core/instance.js'
import { hubTimelineScope, hubTimelineSource } from '../../src/exporters/timeline-exporter.js'

/**
 * The hub's timelines are the worldwide country chronology every DXA gallery
 * shows: Discover Islamic Art's 18 country chronologies and Sharing History
 * exhibition 2's 19. Since the pass-6 re-import each set is attached to a
 * collection, which the hub's instance file names; nothing reads a legacy key.
 */
describe('hubTimelineScope and hubTimelineSource (pass 6, M5)', () => {
  const named = [
    { collection_id: 'dia-root', source: 'mwnf3' as const },
    { collection_id: 'sh-exhibition-2', source: 'sharing_history' as const },
  ]

  it('selects by the named collections, with no legacy key', () => {
    const scope = hubTimelineScope(named)
    expect(scope.where).toBe('collection_id IN (?, ?)')
    expect(scope.params).toEqual(['dia-root', 'sh-exhibition-2'])
    expect(scope.where).not.toMatch(/backward_compatibility/)
  })

  it('selects nothing when the instance file names no collection', () => {
    expect(hubTimelineScope([])).toEqual({ where: '1 = 0', params: [] })
  })

  it('takes source from the collection', () => {
    expect(hubTimelineSource(named, { collection_id: 'sh-exhibition-2' })).toBe('sharing_history')
    expect(hubTimelineSource(named, { collection_id: 'dia-root' })).toBe('mwnf3')
    expect(hubTimelineSource(named, { collection_id: 'other' })).toBeNull()
    expect(hubTimelineSource(named, { collection_id: null })).toBeNull()
  })

  it("the hub's instance file names Discover Islamic Art's root collection and Sharing History exhibition 2", () => {
    expect(loadTimelineCollections('galleries')).toEqual([
      { collection_id: '0227731c-df1e-5f3e-8a97-45ca3e10bf2a', source: 'mwnf3' },
      { collection_id: '800eafca-271f-5e32-b26c-35205b5d53db', source: 'sharing_history' },
    ])
  })
})
