import { describe, expect, it } from 'vitest'

import { buildCollectionItemEntry } from '../../src/exporters/collection-exporter.js'

/**
 * An exhibition placement links the picture child item legacy showed; the
 * query hands its parent item and that picture's image path to the entry.
 */
describe('buildCollectionItemEntry', () => {
  const url = (path: string) => `https://example.org/pub/${path}`

  it("carries the image of the picture the placement shows", () => {
    const entry = buildCollectionItemEntry(
      { collection_id: 'page', item_id: 'item', display_order: 1, variant_order: 2, extra: null, picture_path: 'abc.jpg' },
      url
    )
    expect(entry).toMatchObject({ id: 'item', display_order: 1, variant_order: 2, image_url: 'https://example.org/pub/abc.jpg' })
  })

  it('carries no image when the placement links the item itself', () => {
    const entry = buildCollectionItemEntry(
      { collection_id: 'page', item_id: 'item', display_order: 1, variant_order: 1, extra: null, picture_path: null },
      url
    )
    expect(entry).not.toHaveProperty('image_url')
  })
})

/**
 * Pass 6 (N1): a placement's caption comes from its texts under the model's
 * names (placementTexts); the description ships as `justification` whatever
 * the collection's origin, and no legacy key is read.
 */
describe('a placement caption from its texts', () => {
  const url = (path: string) => `https://example.org/pub/${path}`

  it('maps each text to its caption field, in caption order', () => {
    const entry = buildCollectionItemEntry(
      {
        collection_id: 'page',
        item_id: 'item',
        display_order: 1,
        extra: null,
        picture_path: null,
        texts: {
          en: { description: 'Why here', title: 'Detail', item_name: 'Bowl', item_museum: 'Museum' },
          fr: { item_name: 'Bol' },
        },
      },
      url
    )
    expect(entry.caption).toEqual({
      en: { name: 'Bowl', museum: 'Museum', detail_name: 'Detail', justification: 'Why here' },
      fr: { name: 'Bol' },
    })
    expect(Object.keys(entry.caption!.en!)).toEqual(['name', 'museum', 'detail_name', 'justification'])
  })

  it('keeps a detail view caption from extra', () => {
    const entry = buildCollectionItemEntry(
      {
        collection_id: 'page',
        item_id: 'item',
        display_order: 1,
        picture_path: null,
        texts: { en: { item_name: 'Bowl' } },
        extra: { details: [{ picture_details: 'd.jpg', detail_name: { en: 'Close-up' } }] },
      },
      url
    )
    expect(entry.caption).toEqual({ en: { name: 'Bowl' } })
    expect(entry.details?.[0]).toEqual({ image_url: 'https://example.org/pub/d.jpg', caption: { en: { detail_name: 'Close-up' } } })
  })
})
