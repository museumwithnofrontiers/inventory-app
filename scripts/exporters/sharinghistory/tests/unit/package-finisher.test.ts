import { describe, expect, it } from 'vitest'

import {
  addDisplayLines,
  addExhibitionTree,
  addNameRanks,
  addOnDisplayIn,
  addPartnerFields,
  addSlots,
  addTimelineFields,
  finishPackage,
  type PackageData,
  removeEndingPoint,
} from '../../src/exporters/package-finisher.js'
import { itemBibliography, itemSortKeys, naturalCompare } from '../../src/exporters/item-exporter.js'
import { EVENT_TEXT_EXTRA_KEYS, pickKeys, timelineExtra, type TimelineTextRow } from '../../src/exporters/timeline-exporter.js'
import { collectionCreditFields } from '../../src/exporters/collection-exporter.js'

function pkg(overrides: Partial<PackageData> = {}): PackageData {
  return { items: [], collections: [], countries: [], partners: [], timelines: [], events: [], translations: {}, ...overrides }
}

describe('removeEndingPoint (as viewer-core)', () => {
  it('drops final full stops but keeps an abbreviation ending in C', () => {
    expect(removeEndingPoint('Rome.')).toBe('Rome')
    expect(removeEndingPoint('300 B.C.')).toBe('300 B.C.')
    expect(removeEndingPoint('No stop')).toBe('No stop')
  })
})

describe('item sort keys', () => {
  it('orders by country, then the working number in natural order', () => {
    expect(naturalCompare('PT 9', 'PT 10')).toBeLessThan(0)
    const keys = itemSortKeys([
      { id: 'c', country_id: 'prt', mwnf_reference: 'PT 10' },
      { id: 'a', country_id: 'aut', mwnf_reference: 'AT 2' },
      { id: 'b', country_id: 'prt', mwnf_reference: 'PT 9' },
    ])
    expect([...keys.entries()]).toEqual([['a', 1], ['b', 2], ['c', 3]])
  })

  it('takes the bibliography of the first text that has one', () => {
    expect(itemBibliography({ en: { name: 'x' }, fr: { structured_bibliography: { fr: ['B'] } } })).toEqual({ fr: ['B'] })
    expect(itemBibliography(undefined)).toBeNull()
  })
})

describe('timeline texts (B5, pass 10)', () => {
  const text = (language_id: string, fields: Partial<TimelineTextRow>): TimelineTextRow => ({
    timeline_id: 't1',
    language_id,
    title: null,
    subtitle: null,
    bibliography: null,
    ...fields,
  })

  it('ships each language bibliography split into its entries, keyed by language code', () => {
    const key = (id: string) => ({ eng: 'en', fra: 'fr' })[id] ?? id
    expect(
      timelineExtra([text('fra', { bibliography: 'B' }), text('eng', { title: 'T', bibliography: 'A1\n\nA2' })], key)
    ).toEqual({ title: 'T', bibliography: { en: ['A1', 'A2'], fr: ['B'] } })
    expect(timelineExtra([], key)).toBeNull()
  })

  it('takes the title and subtitle from the English text only', () => {
    const key = (id: string) => ({ eng: 'en' })[id] ?? id
    expect(timelineExtra([text('eng', { title: 'T', subtitle: 'S' })], key)).toEqual({ title: 'T', subtitle: 'S' })
    expect(timelineExtra([text('fra', { title: 'Titre' })], key)).toBeNull()
  })
})

describe('event text extra keys', () => {
  it('keeps the chronology columns the site reads, in a fixed order', () => {
    expect(pickKeys({ remarks: 'R', ongoing: '1', organisers: 'O', rea_cities: null }, EVENT_TEXT_EXTRA_KEYS)).toEqual({ organisers: 'O', remarks: 'R' })
    expect(pickKeys({ ongoing: '1' }, EVENT_TEXT_EXTRA_KEYS)).toBeNull()
    expect(pickKeys(['a'], EVENT_TEXT_EXTRA_KEYS)).toBeNull()
  })
})

describe('collection text columns', () => {
  it('ships the columns and credits under their own names', () => {
    expect(collectionCreditFields({ curated_by: 'X', source_text_author: '' })).toEqual({ curated_by: 'X', source_text_author: '' })
  })
})

describe('display lines', () => {
  it('composes the tile, location, place, holder and caption lines per language', () => {
    const data = pkg({
      items: [{ id: 'i', type: 'object', country_id: 'ita' }],
      countries: [{ id: 'ita', internal_name: 'Italy' }, { id: 'aut', internal_name: 'Austria' }],
      translations: {
        countries: { en: { ita: { name: 'Italy' }, aut: { name: 'Austria.' } } },
        items: { en: { i: { dates: '1900.', dynasty: 'Savoy', location: 'Rome\n', region: 'Lazio', holder: 'Museum.', country_id_present_days: 'aut' } } },
      },
    })
    addDisplayLines(data)
    expect(data.translations.items!.en!.i).toMatchObject({
      tile_dates: '1900, Savoy',
      location_line: 'Rome, Lazio, Italy',
      place_line: 'Rome, Italy',
      holder_line: 'Museum',
      caption_place: 'Museum., Rome, Austria, Italy',
    })
  })
})

function tree(): PackageData {
  return pkg({
    collections: [
      { id: 'root', purpose: 'exhibitions-root', parent_id: 'project', items: [] },
      { id: 'e2', type: 'exhibition', parent_id: 'root', display_order: 2, published: true, items: [] },
      { id: 'e1', type: 'exhibition', parent_id: 'root', display_order: 1, published: true, items: [{ id: 'x', curator_status: 'Y' }] },
      { id: 'hidden', type: 'exhibition', parent_id: 'root', display_order: 0, published: false, items: [{ id: 'x' }] },
      { id: 't1', type: 'theme', parent_id: 'e1', display_order: 1, published: true, items: [{ id: 'x', curator_status: 'N' }] },
      { id: 't0', type: 'theme', parent_id: 'e1', display_order: 0, published: true, items: [] },
      { id: 'c1', type: 'subtheme', parent_id: 't1', display_order: 1, published: true, items: [{ id: 'x' }] },
      { id: 'nc', type: 'collection', purpose: 'national-context', country_id: 'ita', parent_id: 'e1', published: true, items: [{ id: 'x' }] },
    ],
    items: [{ id: 'x' }],
    countries: [{ id: 'ita', internal_name: 'Italy' }],
    translations: {
      countries: { en: { ita: { name: 'Italy' } }, fr: { ita: { name: 'Italie' } } },
      collections: { en: { e1: { title: 'B' }, e2: { title: 'a' }, t1: { title: 'T1' }, t0: { title: '' }, c1: { title: 'C' } }, fr: {} },
    },
  })
}

describe('exhibition tree, titles, on display in, ranks', () => {
  it('gives each published node its level and ordered children', () => {
    const data = tree()
    addExhibitionTree(data)
    const byId = Object.fromEntries(data.collections.map(c => [c['id'], c]))
    expect(byId['root']!['children']).toEqual(['e1', 'e2'])
    expect(byId['e1']!['children']).toEqual(['t0', 't1'])
    expect(byId['t1']).toMatchObject({ level: 'theme', children: ['c1'] })
    expect(byId['hidden']!['level']).toBeUndefined()
    expect(byId['nc']!['level']).toBeUndefined()
  })

  it("writes no title on a National Context page (the site shows its country's name)", () => {
    const data = tree()
    finishPackage(data)
    expect(data.translations.collections!.en!['nc']?.['title']).toBeUndefined()
    expect(data.translations.collections!.fr!['nc']?.['title']).toBeUndefined()
  })

  it("gives each node and place its address on the exhibition's mini-site", () => {
    const data = tree()
    addExhibitionTree(data)
    addOnDisplayIn(data, new Map([['e1', 'https://m.example/e1']]))
    const byId = Object.fromEntries(data.collections.map(c => [c['id'], c]))
    expect(byId['e1']!['url']).toBe('https://m.example/e1/#/')
    expect(byId['t1']!['url']).toBe('https://m.example/e1/#/theme/1')
    expect(byId['c1']!['url']).toBe('https://m.example/e1/#/theme/1/1')
    expect(byId['t0']!['url']).toBeUndefined()
    expect(byId['e2']!['url']).toBeUndefined()
    expect(data.items[0]!['on_display_in']).toEqual([
      { exhibition_id: 'e1', theme_id: null, at: 'introduction', url: 'https://m.example/e1/#/introduction' },
      { exhibition_id: 'e1', theme_id: 't1', at: { theme: 1, page: 0 }, url: 'https://m.example/e1/#/theme/1' },
    ])
  })

  it('lists confirmed placements, a chapter as its theme, numbered over titled themes', () => {
    const data = tree()
    addExhibitionTree(data)
    addOnDisplayIn(data)
    expect(data.items[0]!['on_display_in']).toEqual([
      { exhibition_id: 'e1', theme_id: null, at: 'introduction' },
      { exhibition_id: 'e1', theme_id: 't1', at: { theme: 1, page: 0 } },
    ])
  })

  it('ranks names per language, folding accents and case', () => {
    const data = pkg({
      countries: [{ id: 'a', internal_name: 'A' }, { id: 'b', internal_name: 'B' }],
      translations: { countries: { en: { a: { name: 'zeta' }, b: { name: 'Élan' } } } },
    })
    addNameRanks(data)
    expect(data.translations.countries!.en).toEqual({ a: { name: 'zeta', sort_key: 2 }, b: { name: 'Élan', sort_key: 1 } })
  })

  it('ranks a record with no name in the language by its English one, and one with none last', () => {
    const data = pkg({
      countries: [{ id: 'a', internal_name: 'A' }, { id: 'b', internal_name: 'B' }, { id: 'c', internal_name: 'C' }],
      translations: { countries: { en: { b: { name: 'Beta' } }, fr: { a: { name: 'Zêta' }, b: {}, c: {} } } },
    })
    addNameRanks(data)
    expect(data.translations.countries!.fr).toEqual({ a: { name: 'Zêta', sort_key: 2 }, b: { sort_key: 1 }, c: { sort_key: 3 } })
  })
})

describe('timelines and partners', () => {
  it('adds kinds, event order, pictures with captions and date labels', () => {
    const data = pkg({
      countries: [{ id: 'gbr' }, { id: 'fra' }],
      timelines: [{ id: 'p', collection_id: null, exhibition_id: 'ex' }, { id: 't', collection_id: 'e1', exhibition_id: 'e1' }],
      items: [{ id: 'i', internal_name: 'I', images: [{ url: 'i.jpg', alt_text: '<b>Cap</b>' }] }],
      events: [
        { id: 'b', timeline_id: 't', country_id: 'gbr', year_from: 1850, year_to: 1860, date_from: '1850', images: [], item_ids: ['i'] },
        { id: 'a', timeline_id: 'p', country_id: 'gbr', year_from: 1802, year_to: 1802, date_from: '1802', images: [{ url: 'own.jpg', alt_text: 'Own', display_order: 1 }], item_ids: [] },
      ],
      translations: { timeline_events: { en: { a: { date_from_description: 'Early 1802' }, b: {} } } },
    })
    addTimelineFields(data)
    expect(data.countries.map(c => c['has_timeline'])).toEqual([true, false])
    expect(data.timelines.map(t => [t['kind'], t['gallery_collection_id']])).toEqual([['political', 'ex'], ['thematic', 'e1']])
    expect(data.events.map(e => e['sort_key'])).toEqual([2, 1])
    expect(data.events[0]!['pictures']).toEqual([{ url: 'i.jpg', item_id: 'i' }])
    expect(data.translations.timeline_events!.en).toEqual({
      a: { date_from_description: 'Early 1802', date_label: 'Early 1802 - 1802', picture_captions: ['Own'] },
      b: { date_label: '1850 - 1860', picture_captions: ['Cap'] },
    })
  })

  it("merges each country's timeline bibliographies, each entry once, and invents no caption", () => {
    const data = pkg({
      countries: [{ id: 'gbr' }, { id: 'fra' }],
      languages: [{ id: 'eng', code: 'en' }],
      timelines: [
        { id: 'p', country_id: 'gbr', collection_id: null, extra: { bibliography: { en: ['Smith 1990', 'Ábel 2001'] } } },
        { id: 't', country_id: 'gbr', collection_id: 'e1', extra: { bibliography: { en: ['Smith 1990', 'Brown 1985'] } } },
      ],
      items: [
        { id: 'i', internal_name: 'I', images: [{ url: 'i.jpg', alt_text: '' }] },
        { id: 'j', internal_name: 'J', images: [{ url: 'j.jpg', alt_text: '' }] },
      ],
      events: [
        {
          id: 'e', timeline_id: 't', country_id: 'gbr', year_from: 1850, year_to: 1850, images: [], item_ids: ['i', 'j'],
          item_extras: { i: { texts: { eng: { detail_justification: 'Why' } } } },
        },
      ],
      translations: { items: { en: { j: { name: 'Item name' } } }, timeline_events: { en: { e: {} }, fr: { e: {} } } },
    })
    addTimelineFields(data)
    expect(data.countries[0]!['timeline_bibliography']).toEqual({ en: ['Ábel 2001', 'Brown 1985', 'Smith 1990'] })
    expect(data.countries[1]!['timeline_bibliography']).toBeUndefined()
    expect(data.translations.timeline_events!.en!.e!['picture_captions']).toEqual(['Why', ''])
    // No text in French for the relation: no other language's stands in.
    expect(data.translations.timeline_events!.fr!.e!['picture_captions']).toEqual(['', ''])
  })

  it("marks listed partners and what their items link opens", () => {
    const data = pkg({
      partners: [{ id: 'p1', country_id: 'aut' }, { id: 'p2', country_id: null }, { id: 'p3', country_id: 'ita' }],
      items: [
        { id: 'a', partner_id: 'p1', type: 'monument', searchable: true },
        { id: 'b', partner_id: 'p3', type: 'object', searchable: false },
      ],
      translations: { partners: { en: { p1: { name: 'One' }, p2: { name: 'Two' }, p3: {} } } },
    })
    addPartnerFields(data)
    expect(data.partners.map(p => [p['listed'], p['items_kind']])).toEqual([[true, 'monument'], [false, null], [false, null]])
  })
})

describe('mini-site slots', () => {
  it('groups approved pictures by position, a slot per main view', () => {
    const collections = [
      {
        id: 'page',
        items: [
          { id: 'a', display_order: 2, variant_order: 1, image_url: 'a', curator_status: 'Y' },
          { id: 'b', display_order: 1, variant_order: 2, image_url: 'b', curator_status: 'Y' },
          { id: 'c', display_order: 1, variant_order: 1, image_url: 'c', curator_status: 'Y' },
          { id: 'd', display_order: 1, variant_order: 1, image_url: 'd', curator_status: 'N' },
          { id: 'e', display_order: 3, variant_order: 1, curator_status: 'Y' },
        ],
      },
    ]
    addSlots(collections)
    expect((collections[0] as Record<string, unknown>)['slots']).toEqual([
      { position: 1, variants: [2, 1] },
      { position: 2, variants: [0] },
    ])
  })
})
