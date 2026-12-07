import { describe, expect, it } from 'vitest'

import { legacyMediaUrl } from '../../../shared/legacy-media.mjs'
import { newSiteUrl, withNewSiteLinks } from '../../../shared/new-site-links.mjs'
import { withCountryTextIds, withItineraryCountryIds } from '../../src/core/site-records.js'
import { recordSource } from '../../src/core/sources.js'
import { withTravelDisplay } from '../../src/exporters/collection-exporter.js'

/** Pass 3: what the package ships ready, so the site holds no legacy knowledge. */

const sites = [
  { slug: 'publications', origin: 'https://example.test/publications' },
  { slug: 'travels', origin: 'https://example.test/travels' },
]
// A stand-in for viewer-core's legacyAddressRoute.
const resolve = (href: string) =>
  href.startsWith('https://books.museumwnf.org/book/7')
    ? { slug: 'publications', route: '/publication/p7/en' }
    : href.startsWith('https://travels.museumwnf.org/')
      ? { slug: 'travels', route: '/' }
      : href.startsWith('https://ceramics.museumwnf.org/')
        ? { slug: 'ceramics', route: '/' }
        : null

describe('new-site links (B1)', () => {
  it('puts a legacy address on its new site, and leaves anything else', () => {
    expect(newSiteUrl('https://books.museumwnf.org/book/7/en', sites, resolve)).toBe(
      'https://example.test/publications/#/publication/p7/en'
    )
    // A site no instance file declares, and an address with no new site.
    expect(newSiteUrl('https://ceramics.museumwnf.org/', sites, resolve)).toBeNull()
    expect(newSiteUrl('https://www.museumwnf.org/', sites, resolve)).toBeNull()
  })

  it('rewrites whole addresses and addresses inside texts, at any depth, keeping punctuation', () => {
    const value = {
      read_more: 'https://books.museumwnf.org/book/7/en',
      text: 'See [the book](https://books.museumwnf.org/book/7/en). Also https://travels.museumwnf.org/.',
      list: ['https://www.museumwnf.org/', 3, null],
    }
    expect(withNewSiteLinks(value, sites, resolve)).toEqual({
      read_more: 'https://example.test/publications/#/publication/p7/en',
      text: 'See [the book](https://example.test/publications/#/publication/p7/en). Also https://example.test/travels/#/.',
      list: ['https://www.museumwnf.org/', 3, null],
    })
  })
})

describe('legacy media addresses (B3)', () => {
  it('joins a path to the legacy media server in a size, and keeps an address', () => {
    expect(legacyMediaUrl('travels/37/120.jpg')).toBe('https://images.museumwnf.org/hi_res/travels/37/120.jpg')
    expect(legacyMediaUrl('/books/3/en/31/book/2.jpg', 'small')).toBe(
      'https://images.museumwnf.org/small/books/3/en/31/book/2.jpg'
    )
    expect(legacyMediaUrl('https://example.test/a.jpg')).toBe('https://example.test/a.jpg')
    expect(legacyMediaUrl('')).toBeNull()
    expect(legacyMediaUrl(null)).toBeNull()
  })

  it('ships the travel layer with named categories and picture paths only (S12; pass 8, D4)', () => {
    const extra = {
      explore_home: { banners: [] },
      explore_travel: {
        books: [{ id: 1, texts: { eng: { cover: 'books/1.jpg', title: 'A' }, ita: { title: 'B' } } }],
        tours: [{ id: 2, image: 'travels/37/120.jpg' }, { id: 3, image: null }],
        accommodations: [{ id: 4, category: 'H', image: 'explore/a.jpg' }, { id: 5, category: 'X' }],
        accommodation_categories: [{ code: 'H', order: 1, names: { eng: 'Hotel', ita: 'Albergo' } }],
      },
    }
    expect(withTravelDisplay(extra)).toEqual({
      explore_home: { banners: [] },
      explore_travel: {
        books: [
          {
            id: 1,
            texts: {
              eng: { cover: 'books/1.jpg', title: 'A' },
              ita: { title: 'B' },
            },
          },
        ],
        tours: [{ id: 2, image: 'travels/37/120.jpg' }, { id: 3, image: null }],
        accommodations: [
          {
            id: 4,
            category: 'H',
            image: 'explore/a.jpg',
            category_names: { eng: 'Hotel', ita: 'Albergo' },
          },
          { id: 5, category: 'X' },
        ],
        accommodation_categories: [{ code: 'H', order: 1, names: { eng: 'Hotel', ita: 'Albergo' } }],
      },
    })
    expect(withTravelDisplay({ historical_background: [] })).toEqual({ historical_background: [] })
  })
})

describe('countries by collection id (A3, A4)', () => {
  const countries = new Map([['esp', 'es'], ['prt', 'pt']])

  it("names each theme country text's country collection", () => {
    expect(
      withCountryTextIds(
        { country_texts: [{ country_id: 'esp', langId: 'en', text: 'x' }, { country_id: 'zzz', langId: 'en', text: 'y' }] },
        countries
      )
    ).toEqual({
      country_texts: [
        { country_id: 'esp', langId: 'en', text: 'x', countryCollectionId: 'es' },
        { country_id: 'zzz', langId: 'en', text: 'y', countryCollectionId: null },
      ],
    })
    expect(withCountryTextIds({ contacts: 1 }, countries)).toEqual({ contacts: 1 })
  })

  it("ships a thematic itinerary's own ISO-3 countries by country collection, in order, once each", () => {
    const countryCollections = new Map([['prt', 'col-pt'], ['esp', 'col-es']])
    expect(
      withItineraryCountryIds({ explore_itinerary: { type: '4', countries: ['prt', 'esp', 'zzz', 'prt'] } }, countryCollections)
    ).toEqual({ explore_itinerary: { type: '4', countries: ['prt', 'esp', 'zzz', 'prt'], country_ids: ['col-pt', 'col-es'] } })
    expect(withItineraryCountryIds({ explore_itinerary: { type: '1' } }, countryCollections)).toEqual({ explore_itinerary: { type: '1' } })
  })
})

describe('recordSource', () => {
  it('derives the source from the project, the sites showing the record and the home site', () => {
    expect(recordSource({ project_id: null }, [], null)).toBe('explore')
    expect(recordSource({ project_id: 'iam' }, ['travels'], null)).toBe('trails')
    expect(recordSource({ project_id: 'awe' }, ['sharinghistory'], 'sharinghistory')).toBe('sharingHistory')
    expect(recordSource({ project_id: 'isl' }, ['islamicart'], 'islamicart')).toBe('virtualMuseum')
    expect(recordSource({ project_id: 'galex5' }, [], null)).toBe('virtualMuseum')
  })

  it("keeps Explore's own project's records Explore's (pass 11)", () => {
    const own = new Set(['explore'])
    expect(recordSource({ project_id: 'explore' }, [], null, own)).toBe('explore')
    expect(recordSource({ project_id: 'explore' }, ['explore'], null)).toBe('virtualMuseum')
    expect(recordSource({ project_id: 'isl' }, ['islamicart'], 'islamicart', own)).toBe('virtualMuseum')
  })
})
