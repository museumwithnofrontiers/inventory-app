import { describe, expect, it } from 'vitest'

import { isHidden } from '../../src/exporters/exhibition-exporter.js'
import { placementTheme } from '../../src/exporters/theme-exporter.js'
import type { Theme } from '../../src/core/types.js'
import {
  compareRelatedContent,
  relatedContentKind,
  relatedContentLegacyId,
} from '../../src/exporters/related-content-exporter.js'

// Visibility is whether the site exists, not legacy's `status`, which is
// not imported. Legacy's `featured` flag no longer ships (pass 8, E2a).
describe('isHidden', () => {
  it('hides a gallery or exhibition only when it has no website', () => {
    const sites = new Set(['water-uuid'])
    expect(isHidden('water-uuid', sites)).toBe(false)
    expect(isHidden('doubts-uuid', sites)).toBe(true)
  })
})

/**
 * Gap E5: some related pictures are curated under a DIFFERENT theme. The link
 * is kept, and the viewer tells an in-theme neighbour from a cross-theme jump
 * by `theme_id`: the theme placing the target, one placing the source too
 * first, then the tree's order (pass 6: no key segment).
 */
describe('placementTheme', () => {
  const theme = (id: string, displayOrder: number, parentId = 'exh'): Theme => ({
    id, backwardCompatibility: null, internalName: id, displayOrder, parentId, coverPictureItemId: null,
  })
  const themes = [theme('t2', 2), theme('t1', 1), theme('t1-sub', 1, 't1')]

  it('prefers a theme that also places the source picture', () => {
    const themeOf = placementTheme(themes, 'exh', [
      { collection_id: 't1', item_id: 'target' },
      { collection_id: 't2', item_id: 'target' },
      { collection_id: 't2', item_id: 'source' },
    ])
    expect(themeOf('source', 'target')).toBe('t2')
  })

  it('prefers the theme showing the source picture when it places the target', () => {
    const themeOf = placementTheme(themes, 'exh', [
      { collection_id: 't1', item_id: 'target' },
      { collection_id: 't2', item_id: 'target' },
      { collection_id: 't1', item_id: 'source' },
      { collection_id: 't2', item_id: 'source' },
    ])
    expect(themeOf('source', 'target', 't2')).toBe('t2')
    expect(themeOf('source', 'target', 't1')).toBe('t1')
    expect(themeOf('source', 'target', 't1-sub')).toBe('t1')
  })

  it('else takes the first in the tree order, a theme before its sub-themes', () => {
    const themeOf = placementTheme(themes, 'exh', [
      { collection_id: 't2', item_id: 'target' },
      { collection_id: 't1-sub', item_id: 'target' },
      { collection_id: 't1', item_id: 'target' },
    ])
    expect(themeOf('elsewhere', 'target')).toBe('t1')
  })

  it('is null for a picture no theme of the exhibition places', () => {
    expect(placementTheme(themes, 'exh', [{ collection_id: 'other-exhibitions-theme', item_id: 'target' }])('s', 'target')).toBeNull()
  })
})

/**
 * Pass 6 (D3): related content is the collection's categorized links read as
 * they are — the importer writes each entry once (inventory-app#2924) — so
 * nothing pairs base and translated rows on a legacy id.
 */
describe('relatedContentLegacyId / relatedContentKind / compareRelatedContent', () => {
  it('passes the legacy id through from either keyspace (output only)', () => {
    expect(relatedContentLegacyId('mwnf3_thematic_gallery:exhibition_related_content:6:link')).toBe('6')
    expect(relatedContentLegacyId('mwnf3_thematic_gallery:exhibition_related_content_i18n:6:en:link')).toBe('6')
    expect(relatedContentLegacyId(null)).toBeNull()
  })

  it('separates an external link from a legacy-hosted document by the url, not a legacy key', () => {
    expect(relatedContentKind('https://www.vam.ac.uk/articles/x')).toBe('link')
    expect(relatedContentKind('thematic_gallery/thg_galleries/47/related/a.pdf')).toBe('document')
    expect(relatedContentKind(null)).toBeNull()
  })

  it('orders by category, Display order, title, then id', () => {
    const entries = [
      { id: 'b', category_id: 3, display_order: 1, titles: { en: 'B' } },
      { id: 'a', category_id: 3, display_order: 1, titles: { en: 'B' } },
      { id: 'c', category_id: 3, display_order: 1, titles: { en: 'A' } },
      { id: 'd', category_id: 2, display_order: 9, titles: {} },
      { legacy_id: '7', category_id: 3, display_order: 0, texts: { en: 'x' } },
    ]
    expect([...entries].sort(compareRelatedContent).map(e => e.id ?? e.legacy_id)).toEqual(['d', '7', 'c', 'a', 'b'])
  })
})
