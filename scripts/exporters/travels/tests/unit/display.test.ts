import { describe, expect, it } from 'vitest'

import {
  buildDisplay,
  itineraryNumber,
  lines,
  slugOf,
  toRoman,
  type DisplayInput,
  withoutLegacyExtra,
} from '../../src/core/display.js'

const IAM = 'iam-project'
const GPA = 'gpa-project'

function input(overrides: Partial<DisplayInput> = {}): DisplayInput {
  return {
    collections: [
      { id: 'root', type: 'collection', parent_id: null, country_id: null },
      {
        id: 'trail-tn',
        type: 'exhibition trail',
        parent_id: 'root',
        country_id: 'tun',
        images: [{ url: 'https://x/cover.jpg', display_order: 1 }],
        publications: [
          { url: 'https://x/publications/#/publication/p1', titles: { en: 'Book', fr: 'Livre' } },
        ],
      },
      { id: 'trail-pt', type: 'exhibition trail', parent_id: 'root', country_id: 'prt' },
      { id: 'trail-dz', type: 'exhibition trail', parent_id: 'root', country_id: 'dza' },
      {
        id: 'it-1',
        type: 'itinerary',
        parent_id: 'trail-tn',
        country_id: null,
        backward_compatibility: 'k:itinerary:IAM:tn:1:I',
        display_order: 1,
      },
      {
        id: 'it-2',
        type: 'itinerary',
        parent_id: 'trail-tn',
        country_id: null,
        backward_compatibility: 'k:itinerary:IAM:tn:1:II',
        display_order: 2,
      },
      {
        id: 'loc-b',
        type: 'location',
        parent_id: 'it-1',
        country_id: null,
        images: [{ url: 'https://x/loc.jpg', display_order: 1, alt_text: 'Location' }],
        items: [{ id: 'mon-1' }],
      },
      { id: 'loc-a', type: 'location', parent_id: 'it-1', country_id: null, items: [] },
      { id: 'it-pt', type: 'itinerary', parent_id: 'trail-pt', country_id: null },
      {
        id: 'loc-pt',
        type: 'location',
        parent_id: 'it-pt',
        country_id: null,
        items: [{ id: 'mon-pt' }],
      },
      { id: 'it-dz', type: 'itinerary', parent_id: 'trail-dz', country_id: null },
      {
        id: 'loc-dz',
        type: 'location',
        parent_id: 'it-dz',
        country_id: null,
        items: [{ id: 'mon-dz' }],
      },
    ],
    items: [
      {
        id: 'mon-1',
        type: 'monument',
        parent_id: null,
        project_id: IAM,
        images: [
          { url: 'https://x/2.jpg', display_order: 2, captions: { en: 'Two' } },
          { url: 'https://x/1.jpg', display_order: 1, captions: { en: 'One', fr: 'Un' } },
        ],
      },
      {
        id: 'detail-1',
        type: 'detail',
        parent_id: 'mon-1',
        project_id: IAM,
        images: [{ url: 'https://x/d.jpg', display_order: 1 }],
      },
      { id: 'mon-pt', type: 'monument', parent_id: null, project_id: GPA },
      { id: 'mon-dz', type: 'monument', parent_id: null, project_id: IAM },
    ],
    languages: [
      { code: 'en', names: { en: 'English' } },
      { code: 'fr', names: { fr: 'Français', en: 'French' } },
    ],
    siteLanguages: ['en', 'fr'],
    texts: {
      en: {
        'trail-tn': { title: 'Tunisia', subtitle: 'Sub', extra: { subtitle: 'Old', region_territory: 'North' } },
        'it-1': { title: 'First' },
        'loc-b': { title: 'Kairouan' },
        'loc-a': { title: 'Tunis' },
      },
      fr: {
        'trail-tn': { title: 'Tunisie' },
        'it-1': { title: 'Premier' },
        'loc-b': { title: 'Kairouan' },
      },
    },
    countryNames: {
      en: { tun: 'Tunisia', prt: 'Portugal', dza: 'Algeria' },
      fr: { tun: 'Tunisie' },
    },
    projectNames: { [IAM]: { en: 'Islamic Art' }, [GPA]: { en: 'Great Patrons' } },
    projectSlugs: { [IAM]: 'Islamic Art in the Mediterranean' },
    credits: new Map([['trail-tn', { en: { curators: ['A', 'B'], photographers: [], local_coordinators: ['C'] } }]]),
    settings: {
      hidden_project_ids: [GPA],
      theme_styles: { [IAM]: 'yellow' },
      menu_hidden_country_ids: ['dza'],
    },
    booksUrl: 'https://x/publications/',
    ...overrides,
  }
}

describe('the display stage', () => {
  it("gives each trail its theme from its monuments' project, and whether the lists and the menu show it", () => {
    const display = buildDisplay(input())
    expect(display.collections.get('trail-tn')).toMatchObject({
      theme_id: IAM,
      listed: true,
      in_menu: true,
      cover_url: 'https://x/cover.jpg',
    })
    expect(display.collections.get('trail-pt')).toMatchObject({
      theme_id: GPA,
      listed: false,
      in_menu: false,
    })
    expect(display.collections.get('trail-dz')).toMatchObject({
      theme_id: IAM,
      listed: true,
      in_menu: false,
    })
    expect(display.manifest.themes).toEqual([
      {
        id: IAM,
        slug: 'islamic-art-in-the-mediterranean',
        style: 'yellow',
        names: { en: 'Islamic Art' },
        trail_ids: ['trail-tn', 'trail-dz'],
      },
    ])
  })

  it('lists the countries of the listed trails per language, sorted by their names there, the menu without its hidden ones', () => {
    const display = buildDisplay(input())
    expect(display.manifest.countries['en']!.map(c => c.id)).toEqual(['dza', 'tun'])
    expect(display.manifest.menu_countries['en']).toEqual([
      { id: 'tun', name: 'Tunisia', trail_ids: ['trail-tn'] },
    ])
    expect(display.manifest.menu_countries['fr']).toEqual([
      { id: 'tun', name: 'Tunisie', trail_ids: ['trail-tn'] },
    ])
    expect(display.manifest.books_url).toBe('https://x/publications/')
    expect(display.manifest.root_id).toBe(input().collections.find(c => !c.parent_id)!.id)
  })

  it("builds an itinerary's gallery, number, neighbours and location names", () => {
    const display = buildDisplay(input())
    const first = display.collections.get('it-1')!
    expect(first).toMatchObject({
      number: 'I',
      previous_id: null,
      next_id: 'it-2',
      // No cover item and no image of its own: no main picture (pass 10, N9).
      cover_url: null,
    })
    expect(first['gallery']).toEqual([
      { url: 'https://x/loc.jpg', captions: {}, alt_text: 'Location' },
      { url: 'https://x/1.jpg', captions: { en: 'One', fr: 'Un' } },
      { url: 'https://x/2.jpg', captions: { en: 'Two' } },
      { url: 'https://x/d.jpg', captions: {} },
    ])
    expect(display.collections.get('it-2')).toMatchObject({
      number: 'II',
      previous_id: 'it-1',
      next_id: null,
    })
    expect(display.texts['en']!['it-1']).toEqual({ location_names: ['Kairouan', 'Tunis'] })
    expect(display.texts['fr']!['it-1']).toEqual({ location_names: ['Kairouan'] })
  })

  it("covers an itinerary with its cover item's picture, else its own first image (pass 8, D5)", () => {
    const withCover = input()
    const it1 = withCover.collections.find(c => c.id === 'it-1')!
    it1.images = [{ url: 'https://x/main.jpg', display_order: 1 }]
    expect(buildDisplay(withCover).collections.get('it-1')).toMatchObject({ cover_url: 'https://x/main.jpg' })
    it1.cover_image = { url: 'https://x/1.jpg' }
    it1.images = []
    const display = buildDisplay(withCover)
    expect(display.collections.get('it-1')).toMatchObject({ cover_url: 'https://x/1.jpg' })
    // The cover picture is not added to the gallery a second time.
    expect((display.collections.get('it-1')!['gallery'] as { url: string }[]).filter(p => p.url === 'https://x/1.jpg')).toHaveLength(1)
  })

  it("gives a trail's texts their country, main locations, book link, region and credits under named fields", () => {
    const display = buildDisplay(input())
    // The subtitle is the text's own column (input), never read from `extra`.
    expect(display.texts['en']!['trail-tn']).toEqual({
      country_name: 'Tunisia',
      cover_url: 'https://x/cover.jpg',
      main_locations: ['Kairouan', 'Tunis'],
      book_url: 'https://x/publications/#/publication/p1/en',
      region: 'North',
      credits: { curators: ['A', 'B'], photographers: [], local_coordinators: ['C'] },
    })
    expect(display.collections.get('trail-tn')).toMatchObject({
      languages: [
        { code: 'en', label: 'English' },
        { code: 'fr', label: 'Français' },
      ],
      book_languages: [
        { code: 'en', label: 'English' },
        { code: 'fr', label: 'Français' },
      ],
    })
  })

  it('numbers itineraries by display order once every one has its own', () => {
    const a = {
      id: 'a',
      type: 'itinerary',
      parent_id: 't',
      country_id: null,
      display_order: 2,
      backward_compatibility: 'k:V',
    }
    const b = { id: 'b', type: 'itinerary', parent_id: 't', country_id: null, display_order: 1 }
    expect(itineraryNumber(a, [a, b])).toBe('II')
    expect(itineraryNumber(b, [a, b])).toBe('I')
    expect(
      itineraryNumber({ ...b, display_order: null }, [{ ...b, display_order: null }])
    ).toBeNull()
    // No legacy key stands in for a missing display order (pass 6, D3).
    const keyed = { ...a, display_order: null, backward_compatibility: 'mwnf3_travels:itinerary:IAM:es:1:V' }
    expect(itineraryNumber(keyed, [keyed, b])).toBeNull()
  })

  it('writes Roman numbers, splits credit lines and makes slugs', () => {
    expect([1, 4, 9, 14].map(toRoman)).toEqual(['I', 'IV', 'IX', 'XIV'])
    expect(lines('Pedro Dias  \nDalila Rodrigues\n\n')).toEqual(['Pedro Dias', 'Dalila Rodrigues'])
    expect(slugOf('Islamic Art in the Mediterranean')).toBe('islamic-art-in-the-mediterranean')
  })
})

describe('the legacy extra keys', () => {
  it('drops the keys the named fields replace, and an extra left empty', () => {
    const trail = {
      title: 'IFRIQIYA',
      subtitle: 'Thirteen Centuries',
      extra: { subtitle: 'Thirteen Centuries', region_territory: 'all', curated_by: 'A', photo_by: 'B', local_coordinator: 'C' },
    }
    expect(withoutLegacyExtra(trail)).toEqual({ title: 'IFRIQIYA', subtitle: 'Thirteen Centuries', extra: { local_coordinator: 'C' } })
    expect(withoutLegacyExtra({ title: 'x', extra: { subtitle: 's' } })).toEqual({ title: 'x' })
    expect(withoutLegacyExtra({ title: 'x' })).toEqual({ title: 'x' })
  })
})

/** M4 (pass 10): pictures made for one language. */
describe('per-language pictures', () => {
  const trailWith = (images: { url: string; display_order: number; language?: string | null }[]) => {
    const base = input()
    const trail = base.collections.find(c => c.id === 'trail-tn')!
    trail.images = images
    return base
  }

  it("gives each language's trail text the cover made for it, and keeps the collection's first image", () => {
    const display = buildDisplay(
      trailWith([
        { url: 'https://x/cover-de.jpg', display_order: 1, language: 'de' },
        { url: 'https://x/cover-en.jpg', display_order: 2, language: 'en' },
        { url: 'https://x/cover-fr.jpg', display_order: 3, language: 'fr' },
        { url: 'https://x/title.jpg', display_order: 4, language: null },
      ])
    )
    expect(display.texts['en']!['trail-tn']!['cover_url']).toBe('https://x/cover-en.jpg')
    expect(display.texts['fr']!['trail-tn']!['cover_url']).toBe('https://x/cover-fr.jpg')
    expect(display.collections.get('trail-tn')!['cover_url']).toBe('https://x/cover-de.jpg')
  })

  it('leaves the cover out of a language with no picture of its own, so the site falls back by whole record', () => {
    const display = buildDisplay(
      trailWith([
        { url: 'https://x/cover-en.jpg', display_order: 1, language: 'en' },
        { url: 'https://x/title.jpg', display_order: 2, language: null },
      ])
    )
    expect(display.texts['en']!['trail-tn']!['cover_url']).toBe('https://x/cover-en.jpg')
    expect(display.texts['fr']!['trail-tn']).not.toHaveProperty('cover_url')
  })

  it("keeps a sketch's language in the itinerary's gallery", () => {
    const base = input()
    const it1 = base.collections.find(c => c.id === 'it-1')!
    it1.images = [
      { url: 'https://x/sketch-en.jpg', display_order: 1, language: 'en' },
      { url: 'https://x/sketch-fr.jpg', display_order: 2, language: 'fr' },
    ]
    const gallery = buildDisplay(base).collections.get('it-1')!['gallery'] as { url: string; language?: string }[]
    expect(gallery.filter(p => p.url.includes('sketch'))).toEqual([
      { url: 'https://x/sketch-en.jpg', captions: {}, language: 'en' },
      { url: 'https://x/sketch-fr.jpg', captions: {}, language: 'fr' },
    ])
    // A picture of every language carries no `language`.
    expect(gallery.find(p => p.url === 'https://x/1.jpg')).not.toHaveProperty('language')
  })

  it("gives each language's itinerary text the sketch made for it as its main picture", () => {
    const base = input()
    const it1 = base.collections.find(c => c.id === 'it-1')!
    it1.images = [
      { url: 'https://x/sketch-de.jpg', display_order: 1, language: 'de' },
      { url: 'https://x/sketch-en.jpg', display_order: 2, language: 'en' },
    ]
    const display = buildDisplay(base)
    expect(display.texts['en']!['it-1']!['cover_url']).toBe('https://x/sketch-en.jpg')
    expect(display.texts['fr']!['it-1']).not.toHaveProperty('cover_url')
    expect(display.collections.get('it-1')!['cover_url']).toBe('https://x/sketch-de.jpg')
  })

  it('gives an itinerary with no per-language picture no text cover', () => {
    const display = buildDisplay(input())
    for (const byId of Object.values(display.texts)) expect(byId['it-1'] ?? {}).not.toHaveProperty('cover_url')
  })
})
