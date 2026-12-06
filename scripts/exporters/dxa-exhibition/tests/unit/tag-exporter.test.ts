import { describe, expect, it } from 'vitest'

import { FACET_CATEGORIES, isFacetTag } from '../../src/exporters/tag-exporter.js'

// Pass 6, after the re-import: a facet tag is chosen by its category, never by
// its legacy key, and the package ships no legacy tag id (the site maps old
// facet values in its own list, as the galleries do, N6).
describe('isFacetTag', () => {
  it('takes the five facet categories', () => {
    for (const category of FACET_CATEGORIES) expect(isFacetTag({ category })).toBe(true)
  })

  it('leaves keywords, image types and uncategorized tags out', () => {
    expect(isFacetTag({ category: 'keyword' })).toBe(false)
    expect(isFacetTag({ category: 'image-type' })).toBe(false)
    expect(isFacetTag({ category: null })).toBe(false)
  })
})
