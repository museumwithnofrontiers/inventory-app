import { describe, expect, it } from 'vitest'

import { resolveDetailParents, type DetailRow } from '../../src/exporters/item-exporter.js'

/**
 * #1515: monument details are embedded as details[] on their parent monument,
 * never exported as top-level items. A detail belongs to the item its
 * parent_id names; a detail with no exported parent is an orphan the exporter
 * drops with a warning. Legacy keys play no part (pass 1, legacy-free).
 */
describe('resolveDetailParents', () => {
  const detail = (overrides: Partial<DetailRow>): DetailRow => ({
    id: 'detail-1',
    internal_name: 'Detail',
    backward_compatibility: null,
    parent_id: null,
    display_order: null,
    ...overrides,
  })

  const parents = [{ id: 'mon-1' }, { id: 'mon-2' }]

  it('assigns a detail to its parent via parent_id', () => {
    const d = detail({ parent_id: 'mon-1' })
    const { byParent, orphans } = resolveDetailParents([d], parents)
    expect(byParent.get('mon-1')).toEqual([d])
    expect(orphans).toEqual([])
  })

  it('does not recover a parent from the legacy key', () => {
    const d = detail({ backward_compatibility: 'mwnf3:monument_details:bar:es:inst02:7:4' })
    const { byParent, orphans } = resolveDetailParents([d], parents)
    expect(byParent.size).toBe(0)
    expect(orphans).toEqual([d])
  })

  it('treats a parent_id outside the export as an orphan', () => {
    const d = detail({ parent_id: 'not-exported' })
    const { byParent, orphans } = resolveDetailParents([d], parents)
    expect(byParent.size).toBe(0)
    expect(orphans).toEqual([d])
  })

  it('keeps sibling details in input order under their shared parent', () => {
    const d1 = detail({ id: 'd1', parent_id: 'mon-1' })
    const d2 = detail({ id: 'd2', parent_id: 'mon-1' })
    const { byParent } = resolveDetailParents([d1, d2], parents)
    expect(byParent.get('mon-1')?.map(d => d.id)).toEqual(['d1', 'd2'])
  })
})
