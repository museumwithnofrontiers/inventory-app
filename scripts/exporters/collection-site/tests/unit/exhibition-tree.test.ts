import { describe, expect, it } from 'vitest'
import { buildTree } from '../../src/core/exhibition-tree.js'

const items = new Map(
  [
    { id: 'obj', type: 'object', parent_id: null },
    { id: 'pic', type: 'picture', parent_id: 'obj' },
    { id: 'mon', type: 'monument', parent_id: null },
  ].map(i => [i.id, i])
)

describe('buildTree', () => {
  const collections = [
    { id: 'root', parent_id: null, cover_item_id: 'obj' },
    { id: 'theme-b', parent_id: 'root', display_order: 2 },
    { id: 'theme-a', parent_id: 'root', display_order: 1 },
    { id: 'theme-z', parent_id: 'root' },
    { id: 'sub-2', parent_id: 'theme-a', display_order: 5 },
    { id: 'sub-1', parent_id: 'theme-a', display_order: 3 },
    { id: 'deep', parent_id: 'sub-1' },
  ]

  it('puts the About node first, from the root, and numbers themes 2, 3… in their order', () => {
    const { nodes } = buildTree(collections, [], items)
    expect(nodes.map(n => [n.id, n.display_order])).toEqual([
      ['root', 1],
      ['theme-a', 2],
      ['theme-b', 3],
      ['theme-z', 4],
    ])
    expect(nodes[0]!.cover_picture_item_id).toBe('obj')
  })

  it('numbers sub-themes 1, 2… among themselves and reports deeper collections', () => {
    const { nodes, tooDeep } = buildTree(collections, [], items)
    expect(nodes[1]!.sub_themes!.map(n => [n.id, n.display_order])).toEqual([
      ['sub-1', 1],
      ['sub-2', 2],
    ])
    expect(tooDeep).toEqual(['deep'])
  })

  it('numbers pictures by position; a placed picture links to its object, a placed object stands for itself', () => {
    const placements = [
      { id: 'p2', collection_id: 'theme-a', item_id: 'mon', member_id: 'mon', display_order: 7 },
      { id: 'p1', collection_id: 'theme-a', item_id: 'pic', member_id: 'obj', display_order: 4 },
      { id: 'p0', collection_id: 'root', item_id: 'obj', member_id: 'obj', display_order: 1, picture_item_id: 'pic' },
    ]
    const { nodes } = buildTree(collections, placements, items)
    expect(nodes[1]!.pictures).toEqual([
      { placement_id: 'p1', picture_item_id: 'pic', parent_item_id: 'obj', display_order: 1 },
      { placement_id: 'p2', picture_item_id: 'mon', parent_item_id: 'mon', display_order: 2 },
    ])
    // A placement naming its picture shows that picture; items placed on the root are the About page's.
    expect(nodes[0]!.pictures).toEqual([{ placement_id: 'p0', picture_item_id: 'pic', parent_item_id: 'obj', display_order: 1 }])
  })

  it('fails without a root collection', () => {
    expect(() => buildTree([{ id: 'x', parent_id: 'y' }], [], items)).toThrow(/no root/)
  })
})
