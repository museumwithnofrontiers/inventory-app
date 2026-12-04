import { describe, expect, it } from 'vitest'

import { barePlacements, computeUnpublishedExhibitionSubtree, minisiteCollections, withinNationalContext } from '../../src/exporters/collection-exporter.js'

/**
 * A draft collection (`collections.draft`) and its whole theme/page subtree
 * ship as titles and placements only.
 */
describe('computeUnpublishedExhibitionSubtree', () => {
  const collections = [
    { id: 'root', parent_id: null, draft: 0 },
    { id: 'exh-published', parent_id: 'root', draft: 0 },
    { id: 'exh-unpublished', parent_id: 'root', draft: 1 },
    { id: 'theme-1', parent_id: 'exh-unpublished', draft: 0 },
    { id: 'theme-2', parent_id: 'exh-unpublished', draft: 0 },
    { id: 'page-1', parent_id: 'theme-1', draft: 0 },
    { id: 'theme-published', parent_id: 'exh-published', draft: 0 },
  ]

  it('excludes a draft exhibition and all its descendants', () => {
    const excluded = computeUnpublishedExhibitionSubtree(collections)
    expect([...excluded].sort()).toEqual(['exh-unpublished', 'page-1', 'theme-1', 'theme-2'])
  })

  it('excludes nothing when no collection is a draft', () => {
    expect(computeUnpublishedExhibitionSubtree(collections.map(c => ({ ...c, draft: false }))).size).toBe(0)
  })
})

/**
 * An exhibition that is a mini-site of its own keeps in this site's package
 * only its titles and which items it places (inventory-app#2359); its
 * National Context collections are this site's pages and stay whole.
 */
describe('minisiteCollections', () => {
  const collections = [
    { id: 'root', parent_id: null, purpose: 'exhibitions-root' },
    { id: 'exh-a', parent_id: 'root', purpose: null },
    { id: 'exh-b', parent_id: 'root', purpose: null },
    { id: 'theme-a1', parent_id: 'exh-a', purpose: null },
    { id: 'sub-a1', parent_id: 'theme-a1', purpose: null },
    { id: 'nc-a', parent_id: 'exh-a', purpose: 'national-context' },
    { id: 'nc-a-page', parent_id: 'nc-a', purpose: null },
    { id: 'theme-b1', parent_id: 'exh-b', purpose: null },
  ]

  it('takes the mini-site exhibitions, their themes and subthemes, never a National Context', () => {
    expect([...minisiteCollections(collections, ['exh-a'])].sort()).toEqual(['exh-a', 'sub-a1', 'theme-a1'])
  })

  it('ignores a mini-site whose exhibition is not in the package', () => {
    expect(minisiteCollections(collections, ['missing']).size).toBe(0)
  })
})

/**
 * An unpublished exhibition (legacy's political context) ships its titles and
 * placements; its National Context pages, and what lies under them, do not.
 */
describe('withinNationalContext', () => {
  it('finds the National Context collections and their descendants among the ids', () => {
    const collections = [
      { id: 'exh', parent_id: null, purpose: null },
      { id: 'theme', parent_id: 'exh', purpose: null },
      { id: 'nc', parent_id: 'exh', purpose: 'national-context' },
      { id: 'nc-page', parent_id: 'nc', purpose: null },
    ]
    const ids = new Set(['exh', 'theme', 'nc', 'nc-page'])
    expect([...withinNationalContext(collections, ids)].sort()).toEqual(['nc', 'nc-page'])
  })
})

describe('barePlacements', () => {
  it('keeps each item once, at its first position, with its order and its curator status', () => {
    const entries = [
      { id: 'i1', display_order: 1, variant_order: 1, image_url: 'a.jpg', justifications: { en: { partner: 'p', curator: null } } },
      { id: 'i1', display_order: 1, variant_order: 2, image_url: 'b.jpg' },
      { id: 'i2', display_order: 2, variant_order: null, curator_status: 'Y' },
      { id: 'i3', display_order: 3, variant_order: null, curator_status: 'N' },
    ]
    expect(barePlacements(entries)).toEqual([
      { id: 'i1', display_order: 1, variant_order: null },
      { id: 'i2', display_order: 2, variant_order: null, curator_status: 'Y' },
      { id: 'i3', display_order: 3, variant_order: null, curator_status: 'N' },
    ])
  })
})
