import { describe, expect, it } from 'vitest'

import {
  buildCollectionItemEntry,
  asIntroText,
  groupDetailViews,
  unplacedDetailViews,
} from '../../src/exporters/collection-exporter.js'

/**
 * A collection text's introduction is read under `intro_text` on this site,
 * whatever the text's legacy key (shared/collection-columns.mjs restores it as
 * `introduction` on a text without a `mwnf3:` key).
 */
describe('asIntroText', () => {
  it('renames introduction to intro_text', () => {
    expect(asIntroText({ subtitle: 'S', introduction: 'Intro' })).toEqual({ subtitle: 'S', intro_text: 'Intro' })
  })

  it('keeps an existing intro_text', () => {
    expect(asIntroText({ intro_text: 'A' })).toEqual({ intro_text: 'A' })
  })

  it('leaves null and non-objects alone', () => {
    expect(asIntroText(null)).toBeNull()
    expect(asIntroText('x')).toBe('x')
  })
})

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

  it('ships its detail views as details, each with the record it shows, its image and caption', () => {
    const entry = buildCollectionItemEntry(
      { collection_id: 'page', item_id: 'monument', display_order: 4, variant_order: 2, extra: null, picture_path: null },
      url,
      [
        { collection_id: 'page', record_id: 'detail', owner_id: null, display_order: 4, variant_order: 2, parent_variant_order: 2, extra: { item_name: { en: 'High altar' } }, picture_path: 'd1.jpg' },
        { collection_id: 'page', record_id: null, owner_id: null, display_order: 4, variant_order: 3, parent_variant_order: 2, extra: null, picture_path: null },
      ]
    )
    expect(entry.details).toEqual([
      { id: 'detail', image_url: 'https://example.org/pub/d1.jpg', caption: { en: { name: 'High altar' } } },
      { image_url: null },
    ])
  })

  it('has no details without detail views', () => {
    const entry = buildCollectionItemEntry(
      { collection_id: 'page', item_id: 'item', display_order: 1, variant_order: 1, extra: null, picture_path: null },
      url
    )
    expect(entry).not.toHaveProperty('details')
  })

  it('carries the artist and material lines Baroque Art captions print', () => {
    const entry = buildCollectionItemEntry(
      {
        collection_id: 'page',
        item_id: 'item',
        display_order: 1,
        variant_order: 1, extra: { item_artist: { en: 'Andrea Pozzo' }, item_material: { en: 'Fresco' } },
        picture_path: null,
      },
      url
    )
    expect(entry.caption).toEqual({ en: { artist: 'Andrea Pozzo', material: 'Fresco' } })
  })
})

describe('groupDetailViews', () => {
  it('groups views by page, position and the n2 of the placement they belong to, in order', () => {
    const views = [
      { collection_id: 'page', record_id: null, owner_id: null, display_order: 4, variant_order: 2, parent_variant_order: 2, extra: null, picture_path: 'a.jpg' },
      { collection_id: 'page', record_id: null, owner_id: null, display_order: 4, variant_order: 3, parent_variant_order: 2, extra: null, picture_path: 'b.jpg' },
      { collection_id: 'page', record_id: null, owner_id: null, display_order: 4, variant_order: 1, parent_variant_order: 1, extra: null, picture_path: 'c.jpg' },
      { collection_id: 'other', record_id: null, owner_id: null, display_order: 4, variant_order: 2, parent_variant_order: 2, extra: null, picture_path: 'd.jpg' },
    ]
    const groups = groupDetailViews(views)
    expect(groups.get('page|4|2')?.map(v => v.picture_path)).toEqual(['a.jpg', 'b.jpg'])
    expect(groups.get('page|4|1')?.map(v => v.picture_path)).toEqual(['c.jpg'])
    expect(groups.get('other|4|2')?.map(v => v.picture_path)).toEqual(['d.jpg'])
  })
})
describe('unplacedDetailViews', () => {
  it('gives the views a placement whose own link the inventory merged into another a placement of the monument they show', () => {
    const views = [
      { collection_id: 'page', record_id: 'hall', owner_id: 'palace', display_order: 2, variant_order: 2, parent_variant_order: 2, extra: null, picture_path: 'a.jpg' },
      { collection_id: 'page', record_id: 'hall', owner_id: 'palace', display_order: 2, variant_order: 3, parent_variant_order: 2, extra: null, picture_path: 'b.jpg' },
      { collection_id: 'page', record_id: 'altar', owner_id: 'church', display_order: 4, variant_order: 2, parent_variant_order: 2, extra: null, picture_path: 'c.jpg' },
      { collection_id: 'page', record_id: null, owner_id: null, display_order: 5, variant_order: 2, parent_variant_order: 2, extra: null, picture_path: 'd.jpg' },
    ]
    const placements = unplacedDetailViews(groupDetailViews(views), new Set(['page|4|2']))
    expect(placements).toEqual([
      { key: 'page|2|2', collection_id: 'page', item_id: 'palace', display_order: 2, variant_order: 2, extra: null, picture_path: null },
    ])
    const entry = buildCollectionItemEntry(placements[0], p => `/pub/${p}`, groupDetailViews(views).get('page|2|2'))
    expect(entry).toMatchObject({ id: 'palace', display_order: 2, variant_order: 2 })
    expect(entry.details?.map(d => d.image_url)).toEqual(['/pub/a.jpg', '/pub/b.jpg'])
  })
})
