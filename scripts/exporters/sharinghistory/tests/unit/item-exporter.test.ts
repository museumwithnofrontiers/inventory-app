import { describe, expect, it } from 'vitest'

import { isHbHcrOnly, pictureCredits } from '../../src/exporters/item-exporter.js'

/**
 * sh_display_status: 'N' ("HB/HCR illustration only") excludes an item
 * from database search and PC browse on the legacy site. The importer's
 * SH-specific step stamps it onto the item's Sharing History context row —
 * which is not always the row treated as "own" for content purposes: an
 * item also imported directly under a different project has its "own"
 * context resolved from that other project instead. Checking only "own"
 * missed the flag entirely for those items (confirmed live: 9 sharinghistory
 * monuments would have flipped from hidden to publicly visible).
 */
describe('isHbHcrOnly', () => {
  it('is true when the flag is on the only row', () => {
    expect(isHbHcrOnly([{ sh_display_status: 'N' }])).toBe(true)
  })

  it('is true when the flag is on a row other than the first one', () => {
    // Simulates: ownRow (this item's own project context) has no flag, but
    // its Sharing History context row — a different row for the same
    // item/language — does.
    expect(
      isHbHcrOnly([
        { sh_display_status: null },
        { sh_display_status: 'N' },
      ])
    ).toBe(true)
  })

  it('is false when no row carries the flag', () => {
    expect(isHbHcrOnly([{ sh_display_status: null }, { sh_display_status: 'A' }])).toBe(false)
  })

  it('is false for an item with no translation rows at all', () => {
    expect(isHbHcrOnly([])).toBe(false)
  })

  it('reads the status from any of the rows', () => {
    expect(isHbHcrOnly([{ sh_display_status: 'N' }])).toBe(true)
  })

  it('ignores a sh_display_status value other than N', () => {
    expect(isHbHcrOnly([{ sh_display_status: 'A' }])).toBe(false)
  })
})

/** A picture's credits come from its image row and the image's own texts, never from `extra`. */
describe('pictureCredits', () => {
  const image = { picture_id: 'pic', image_id: 'img', photographer: 'Ann', credit: null, copyright: '© Museum' }

  it('gives every language the image credits, without the burn mark', () => {
    expect(pictureCredits(image, [], 'fra')).toEqual({ photographer: 'Ann', copyright: 'Museum' })
  })

  it('prefers the image credit to its copyright', () => {
    expect(pictureCredits({ ...image, credit: 'Credit line' }, [], 'eng').copyright).toBe('Credit line')
  })

  it('uses the per-language texts where the image has them, leaving other languages empty', () => {
    const texts = [{ image_id: 'img', language_id: 'eng', photographer: null, copyright: 'EN credit' }]
    expect(pictureCredits(image, texts, 'eng')).toEqual({ photographer: 'Ann', copyright: 'EN credit' })
    expect(pictureCredits(image, texts, 'fra')).toEqual({ photographer: 'Ann', copyright: null })
  })

  it('has no credits without an image', () => {
    expect(pictureCredits(undefined, [], 'eng')).toEqual({ photographer: null, copyright: null })
  })
})
