import { describe, expect, it } from 'vitest'

import { bibliographiesByLanguage } from '../../../shared/bibliography.mjs'
import { bibliographyBlocks, compareRelatedContent } from '../../src/exporters/related-content-exporter.js'
import { linkOrders } from '../../src/exporters/item-exporter.js'

/**
 * M3 (pass 10): an exhibition's Further Reading blocks are its texts'
 * `bibliography` column, the entries a blank line apart. They ship as before,
 * one `kind: "text"` entry per block, without the legacy id.
 */
describe('bibliographyBlocks', () => {
  const langCodeMap = new Map([
    ['eng', 'en'],
    ['fra', 'fr'],
  ])

  it('gives block n the n-th entry of each language, with Display order n', () => {
    const bibliographies = bibliographiesByLanguage([
      { language_id: 'fra', bibliography: '**Thème I**\n\n**Thème II**' },
      { language_id: 'eng', bibliography: '**Theme I**  \n  \nBlair, S.\n\n**Theme II**' },
    ])
    expect(bibliographyBlocks(bibliographies, langCodeMap)).toEqual([
      { category_id: 1, kind: 'text', display_order: 1, texts: { en: '**Theme I**  \n  \nBlair, S.', fr: '**Thème I**' } },
      { category_id: 1, kind: 'text', display_order: 2, texts: { en: '**Theme II**', fr: '**Thème II**' } },
    ])
  })

  it('leaves out a language outside the roster and ships nothing for no bibliography', () => {
    expect(bibliographyBlocks({ ita: ['A'] }, langCodeMap)).toEqual([])
    expect(bibliographyBlocks({}, langCodeMap)).toEqual([])
  })

  it('keeps the blocks in their order among the linked entries', () => {
    const blocks = bibliographyBlocks({ eng: ['B', 'A'] }, langCodeMap)
    const link: Record<string, unknown> = { id: 'l1', category_id: 2, kind: 'link', display_order: 1, titles: { en: 'X' } }
    const entries: Record<string, unknown>[] = [link, ...blocks]
    expect(entries.sort(compareRelatedContent).map(e => e['texts'] ?? e['titles'])).toEqual([
      { en: 'B' },
      { en: 'A' },
      { en: 'X' },
    ])
  })
})

describe('linkOrders (M1)', () => {
  it('keeps the lowest display order where two contexts link a pair', () => {
    const orders = linkOrders([
      { source_id: 's', target_id: 'a', display_order: 3 },
      { source_id: 's', target_id: 'a', display_order: 1 },
      { source_id: 's', target_id: 'b', display_order: 0 },
    ])
    expect(Object.fromEntries(orders.get('s')!)).toEqual({ a: 1, b: 0 })
  })
})
