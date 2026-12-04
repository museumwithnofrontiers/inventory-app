import { describe, expect, it } from 'vitest'

import { legacyPaths, withScopeIds } from '../../src/core/legacy-paths.js'

/**
 * Pass 1 (S1, S8, S14, S19): the legacy ids the addresses and the site records
 * name resolve to shipped collection ids in the exporter.
 */
describe('legacyPaths', () => {
  it('maps each legacy kind to its collections, keys sorted, other keys left out', () => {
    expect(
      legacyPaths([
        { id: 'loc-b', backward_compatibility: 'mwnf3_explore:location:337' },
        { id: 'loc-a', backward_compatibility: 'mwnf3_explore:location:12' },
        { id: 'es', backward_compatibility: 'mwnf3_explore:country:es' },
        { id: 'root', backward_compatibility: 'mwnf3_explore:root' },
        { id: 'travels', backward_compatibility: 'mwnf3_travels:location:IAM:jo:1:V:1' },
        { id: 'panel', backward_compatibility: null },
      ])
    ).toEqual({
      thematiccycle: {},
      country: { es: 'es' },
      region: {},
      location: { '12': 'loc-a', '337': 'loc-b' },
      itinerary: {},
    })
  })
})

describe('withScopeIds', () => {
  const paths = legacyPaths([
    { id: 'theme-1', backward_compatibility: 'mwnf3_explore:thematiccycle:1' },
    { id: 'tr', backward_compatibility: 'mwnf3_explore:country:tr' },
    { id: 'cz', backward_compatibility: 'mwnf3_explore:country:cz' },
    { id: 'region-8', backward_compatibility: 'mwnf3_explore:region:8' },
    { id: 'loc-280', backward_compatibility: 'mwnf3_explore:location:280' },
    { id: 'it-97', backward_compatibility: 'mwnf3_explore:itinerary:97' },
  ])

  it('resolves every site record scope to ids beside the legacy one; monuments have none', () => {
    const extra = {
      explore_home: {
        featured_partnerships: [
          { id: 8, scope: { themes: [1], countries: ['tr', 'xx'], territories: [8], itineraries: [97, 97] } },
        ],
        banners: [{ id: 1, country: 'cz', location: 280, monument: 433 }],
      },
      explore_travel: {
        books: [{ id: 1, scope: { locations: [280], monuments: [1114] } }],
        accommodation_categories: [{ code: 'H', order: 1 }],
      },
      days: 3,
    }
    expect(withScopeIds(extra, paths)).toEqual({
      explore_home: {
        featured_partnerships: [
          {
            id: 8,
            scope: { themes: [1], countries: ['tr', 'xx'], territories: [8], itineraries: [97, 97] },
            scope_ids: { themes: ['theme-1'], countries: ['tr'], territories: ['region-8'], itineraries: ['it-97'] },
          },
        ],
        banners: [
          { id: 1, country: 'cz', location: 280, monument: 433, targets: { country: 'cz', location: 'loc-280' } },
        ],
      },
      explore_travel: {
        books: [{ id: 1, scope: { locations: [280], monuments: [1114] }, scope_ids: { locations: ['loc-280'] } }],
        accommodation_categories: [{ code: 'H', order: 1 }],
      },
      days: 3,
    })
  })

  it('leaves an extra without site records as it is', () => {
    const extra = { historical_background: ['k'] }
    expect(withScopeIds(extra, paths)).toBe(extra)
    expect(withScopeIds(null, paths)).toBeNull()
  })
})
