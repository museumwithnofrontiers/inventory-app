import { describe, expect, it } from 'vitest'

import { FACET_CATEGORIES } from '../../src/exporters/tag-exporter.js'

/**
 * The facets are chosen by tag category alone (pass 6, A7): no exporter reads a
 * tag's legacy key to tell a facet from a keyword.
 */
describe('FACET_CATEGORIES', () => {
  it('names the five facet categories and not the free-text keywords', () => {
    expect(FACET_CATEGORIES).toEqual(['artist', 'dynasty', 'material', 'subject', 'type'])
    expect(FACET_CATEGORIES).not.toContain('keyword')
  })
})
