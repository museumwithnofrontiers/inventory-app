import { describe, expect, it } from 'vitest'

import { withScopeIds } from '../../src/core/site-records.js'

describe('withScopeIds', () => {
  // The instance file names the pages by collection id (pass 6, G4/G5).
  const shipped = new Set(['theme-1', 'tr', 'cz', 'region-8', 'loc-280', 'it-97'])

  it('ships every site record scope as scope_ids, collections that ship nowhere left out; monuments by item id (pass 10 M2)', () => {
    const extra = {
      explore_home: {
        featured_partnerships: [
          { id: 8, scope: { themes: ['theme-1'], countries: ['tr', 'xx'], territories: ['region-8'], itineraries: ['it-97', 'it-97'] } },
        ],
        banners: [
          { id: 1, country: 'cz', location: 'loc-280', monument: 'item-433' },
          { id: 2, country: 'cz', location: null, monument: 'draft-item' },
        ],
      },
      explore_travel: {
        books: [{ id: 1, scope: { locations: ['loc-280'], monuments: ['item-1114', 'draft-item'] } }],
        accommodation_categories: [{ code: 'H', order: 1 }],
      },
      days: 3,
    }
    expect(withScopeIds(extra, shipped, new Set(['item-433', 'item-1114']))).toEqual({
      explore_home: {
        featured_partnerships: [
          {
            id: 8,
            scope_ids: { themes: ['theme-1'], countries: ['tr'], territories: ['region-8'], itineraries: ['it-97'] },
          },
        ],
        banners: [
          { id: 1, targets: { country: 'cz', location: 'loc-280', monument: 'item-433' } },
          { id: 2, targets: { country: 'cz', location: null, monument: null } },
        ],
      },
      explore_travel: {
        books: [{ id: 1, scope_ids: { locations: ['loc-280'], monuments: ['item-1114'] } }],
        accommodation_categories: [{ code: 'H', order: 1 }],
      },
      days: 3,
    })
  })

  it('leaves an extra without site records as it is', () => {
    const extra = { historical_background: ['k'] }
    expect(withScopeIds(extra, shipped)).toBe(extra)
    expect(withScopeIds(null, shipped)).toBeNull()
  })
})
