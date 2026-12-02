import { describe, expect, it } from 'vitest'

import { languageKeyer } from '../../src/core/language-keys.js'
import { buildCollectionItemEntry } from '../../src/exporters/collection-exporter.js'

// The package keys languages by their ISO 639-1 code. A placement's captions
// hold language ids since #2394, and come out keyed by the ISO code.
const key = languageKeyer(
  new Map([
    ['eng', 'en'],
    ['swe', 'sv'],
  ])
)
const url = (path: string) => `https://example.org/pub/${path}`

describe('language keys in a placement', () => {
  it('captions keyed by language id come out keyed by the ISO code', () => {
    const entry = buildCollectionItemEntry(
      {
        collection_id: 'page',
        item_id: 'item',
        display_order: 1,
        picture_path: null,
        extra: {
          item_name: { eng: 'Name', swe: 'Namn' },
          details: [{ picture_details: 'd.jpg', detail_name: { eng: 'Detail' } }],
        },
      },
      url,
      key
    )
    expect(entry.caption).toEqual({
      en: { name: 'Name' },
      sv: { name: 'Namn' },
    })
    expect(entry.details?.[0]?.caption).toEqual({
      en: { detail_name: 'Detail' },
    })
  })

  it('captions keyed by a two-letter code come out as they went in', () => {
    const entry = buildCollectionItemEntry(
      {
        collection_id: 'page',
        item_id: 'item',
        display_order: 1,
        picture_path: null,
        extra: { item_name: { en: 'Name', fr: 'Nom' } },
      },
      url,
      key
    )
    expect(entry.caption).toEqual({
      en: { name: 'Name' },
      fr: { name: 'Nom' },
    })
  })
})
