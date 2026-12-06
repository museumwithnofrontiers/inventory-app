import { describe, expect, it } from 'vitest'

import { orderRelatedLinks } from '../../../shared/related-order.mjs'

/**
 * M1 (pass 10): an item's related items follow the links' display order, then
 * the target's name, then its id; no legacy key and no UUID order.
 */
describe('orderRelatedLinks', () => {
  const row = (source_id: string, target_id: string, display_order: number, target_internal_name: string, language_id = 'eng') => ({
    source_id,
    target_id,
    display_order,
    target_internal_name,
    language_id,
  })

  it('orders the targets by display order, then name (numbers as numbers), then id', () => {
    const rows = [
      row('s', 'a', 2, 'Bowl'),
      row('s', 'b', 1, 'Vase'),
      row('s', 'c', 0, 'item 10'),
      row('s', 'd', 0, 'Item 9'),
      row('s', 'f', 0, 'item 9'),
      row('r', 'e', 5, 'Lamp'),
    ]
    expect(orderRelatedLinks(rows).map(r => `${r.source_id}:${r.target_id}`)).toEqual(['r:e', 's:d', 's:f', 's:c', 's:b', 's:a'])
  })

  it('keeps a target together, at its lower order, with its rows in their order', () => {
    const rows = [
      row('s', 'a', 1, 'A', 'eng'),
      row('s', 'b', 3, 'B', 'eng'),
      row('s', 'b', 3, 'B', 'fra'),
      row('s', 'b', 0, 'B', 'ara'),
    ]
    expect(orderRelatedLinks(rows).map(r => `${r.target_id}:${r.language_id}`)).toEqual(['b:eng', 'b:fra', 'b:ara', 'a:eng'])
  })
})
