import { describe, expect, it } from 'vitest'

import {
  artistLine,
  catalogueUrl,
  exportFilename,
  itemTextFields,
  listsAbout,
  partnerLists,
  patronsShown,
  placeLine,
  removeEndingPoint,
  timelineFacts,
  type PartnerText,
} from '../../src/core/site-fields.js'
import { collectionTextFields, parentOrigin } from '../../src/minisite/fields-exporter.js'
import { showsCountry } from '../../../shared/no-country.mjs'

describe('removeEndingPoint', () => {
  it("cuts the ending periods as viewer-core's does", () => {
    expect(removeEndingPoint('Brno.')).toBe('Brno')
    expect(removeEndingPoint('Brno... ')).toBe('Brno')
    expect(removeEndingPoint('18th c.')).toBe('18th c')
    expect(removeEndingPoint('A.C.')).toBe('A.C.')
    expect(removeEndingPoint('A.C..')).toBe('A.C.')
    expect(removeEndingPoint('Brno')).toBe('Brno')
    expect(removeEndingPoint(null)).toBe('')
  })
})

describe('item fields', () => {
  it('names the Word file by type and id', () => {
    expect(exportFilename({ type: 'object', id: 'abc' })).toBe('object_abc')
  })

  it('shows the country except for the Jerusalem rule', () => {
    expect(showsCountry({ type: 'object', partner_id: 'p' })).toBe(true)
    expect(showsCountry({ type: 'object', partner_id: '325b7505-1527-5442-99ea-6a40f8c43d3f' })).toBe(false)
    expect(showsCountry({ type: 'monument', mwnf_reference: 'PA 05' })).toBe(false)
    expect(showsCountry({ type: 'monument', mwnf_reference: 'PA 12' })).toBe(true)
  })

  it('composes the artist line as the sheet printed it', () => {
    expect(artistLine({})).toBe('')
    expect(artistLine({ artist: ' Bach ' })).toBe('Bach')
    expect(
      artistLine({ artist: 'Bach', artist_birthdate: '1660', artist_birthplace: 'Chemnitz', artist_deathdate: '1736', artist_deathplace: 'Augsburg' })
    ).toBe('Bach\u00a0(1660, Chemnitz-1736, Augsburg)')
    expect(artistLine({ artist: 'Bach', artist_birthplace: 'Chemnitz' })).toBe('Bach\u00a0(, Chemnitz)')
  })

  it('composes the place line, with or without the country', () => {
    const text = { location: 'Governor\'s Palace, Brno.', province: 'Moravia.\n' }
    expect(placeLine(text, 'Czech Republic', true)).toBe("Governor's Palace, Brno, Moravia, Czech Republic")
    expect(placeLine(text, 'Czech Republic', false)).toBe("Governor's Palace, Brno, Moravia")
    expect(placeLine({}, '', true)).toBe('')
  })

  it('takes the first owner when a monument has no patrons, and cuts the catalogue link', () => {
    expect(patronsShown({ patrons: 'Maria Theresa', initial_owner: 'X' })).toBe('Maria Theresa')
    expect(patronsShown({ initial_owner: 'X' })).toBe('X')
    expect(patronsShown({})).toBeNull()
    expect(catalogueUrl({ catalogue_holding_link: 'https://example.org/1.' })).toBe('https://example.org/1')
    expect(catalogueUrl({})).toBeNull()
  })

  it('adds only the lines a text has', () => {
    expect(itemTextFields({ artist: 'Bach' }, 'Austria', true)).toEqual({ place_line: 'Austria', artist_line: 'Bach' })
    expect(itemTextFields({}, '', true)).toEqual({})
  })
})

describe('partner lists', () => {
  const partners = [
    { id: 'a', type: 'museum', level: 'partner', country_id: 'aut', parent_id: null },
    { id: 'b', type: 'museum', level: 'partner', country_id: 'aut', parent_id: null },
    { id: 'c', type: 'museum', level: 'partner', country_id: 'ita', parent_id: null },
    { id: 'd', type: 'museum', level: 'associated_partner', country_id: 'aut', parent_id: 'a' },
    { id: 'e', type: 'museum', level: 'associated_partner', country_id: 'aut', parent_id: 'a' },
    { id: 'f', type: 'institution', level: 'partner', country_id: 'aut', parent_id: null },
    { id: 'g', type: 'museum', level: 'partner', country_id: 'aut', parent_id: null },
  ]
  const english = new Map<string, PartnerText>([
    ['a', { name: 'Zeta Museum', city: 'Graz' }],
    ['b', { name: 'Älpha Museum', city: 'Wien' }],
    ['c', { name: 'Museo', city: 'Bologna' }],
    ['d', { name: 'Further Associated Museums', city: 'Graz' }],
    ['e', { name: 'Beta', city: 'Linz' }],
    ['f', { name: 'Institut' }],
  ])
  const names: Record<string, string> = { aut: 'Austria', ita: 'Italy' }
  const country = (id: string | null | undefined): string => (id ? names[id] ?? id : '')

  it('groups by country and region, sorts as legacy did and lists the associated last', () => {
    const local = new Map<string, PartnerText>([['c', { region: 'Emilia-Romagna' }]])
    expect(partnerLists(partners, 'museum', english, local, country)).toEqual([
      {
        label: 'Austria',
        main: [
          { id: 'b', label: 'Älpha Museum, Wien' },
          { id: 'a', label: 'Zeta Museum, Graz' },
        ],
        associated: [
          { id: 'e', label: 'Beta, Linz' },
          { id: 'd', label: 'Further Associated Museums' },
        ],
      },
      { label: 'Italy / Emilia-Romagna', main: [{ id: 'c', label: 'Museo, Bologna' }], associated: [] },
    ])
  })

  it('gives no About tab to a "Further Associated" entry', () => {
    expect(listsAbout(english.get('d'))).toBe(false)
    expect(listsAbout(english.get('a'))).toBe(true)
    expect(listsAbout(undefined)).toBe(true)
  })
})

describe('timeline facts', () => {
  it('lists the countries with events, those with objects, and their event years', () => {
    const events = [
      { country_id: 'aut', year_from: 1600 },
      { country_id: 'aut', year_from: 1450 },
      { country_id: 'ita', year_from: '1700' },
      { country_id: null, year_from: 1500 },
    ]
    const items = [
      { id: '1', type: 'object', country_id: 'aut' },
      { id: '2', type: 'monument', country_id: 'ita' },
    ]
    expect(timelineFacts(events, items)).toEqual({
      countries: ['aut', 'ita'],
      countries_with_objects: ['aut'],
      years: { aut: [1450, 1600], ita: [1700, 1700] },
    })
  })
})

describe('mini-site fields', () => {
  it('names the exhibition texts and flags a placeholder title', () => {
    expect(
      collectionTextFields({ title: 'Theme 5', extra: { intro_text: 'Intro', intro_header: '', exhibition_credits: 'Credits' } })
    ).toEqual({ intro_text: 'Intro', exhibition_credits: 'Credits', title_placeholder: true })
    expect(collectionTextFields({ title: 'Devotion', extra: null })).toEqual({})
    expect(collectionTextFields({ title: 'Artintro Page 15' })).toEqual({ title_placeholder: true })
  })

  it('finds the parent site by its slug', () => {
    const sites = [
      { slug: 'baroqueart', kind: 'standalone', origin: 'https://example.org/baroqueart' },
      { slug: 'baroqueart-devotion', kind: 'minisite', origin: 'https://example.org/baroqueart-devotion' },
    ] as never
    expect(parentOrigin('baroqueart', sites)).toBe('https://example.org/baroqueart')
    expect(parentOrigin('nowhere', sites)).toBeNull()
  })
})
