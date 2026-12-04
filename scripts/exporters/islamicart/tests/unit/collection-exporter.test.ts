import { describe, expect, it } from 'vitest'

import { buildCollectionItemEntry, underKey } from '../../src/exporters/collection-exporter.js'

/**
 * This package ships a placement's description as `detail_justification` and
 * a collection's introduction as `intro_text`, whatever the collection's
 * origin: a theme made in the panel carries them under the model's names.
 */
describe('underKey', () => {
  it('moves the text to the key the site reads, in MySQL key order', () => {
    const extra = { item_name: { en: 'Bowl' }, contextual_descriptions: { en: 'Why here' } }
    const moved = underKey(extra, 'contextual_descriptions', 'detail_justification') as Record<string, unknown>
    expect(moved).toEqual({ item_name: { en: 'Bowl' }, detail_justification: { en: 'Why here' } })
    expect(Object.keys(moved)).toEqual(['item_name', 'detail_justification'])
  })

  it('leaves extra as it came when the text is already under the key, or absent', () => {
    const imported = { detail_justification: { en: 'Why here' } }
    expect(underKey(imported, 'contextual_descriptions', 'detail_justification')).toBe(imported)
    expect(underKey(null, 'introduction', 'intro_text')).toBeNull()
    const both = { introduction: 'a', intro_text: 'b' }
    expect(underKey(both, 'introduction', 'intro_text')).toBe(both)
  })

  it('reads extra delivered as a JSON string (defensive mysql2 path)', () => {
    expect(underKey(JSON.stringify({ introduction: 'Hello' }), 'introduction', 'intro_text')).toEqual({ intro_text: 'Hello' })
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
})