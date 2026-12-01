/**
 * The exhibition contract's theme tree (`themes.json`), built from a
 * collection-site package: the collection tree and its placements
 * (inventory-app#2727, spec `dxa-exhibition-data-package.md`, "Legacy-free
 * producer").
 *
 * The exhibition viewer finds the About page as the node with
 * `display_order` 1, routes `/theme/:id` on `display_order - 1` and a
 * picture on its `display_order`. So every number here is a position,
 * recomputed on each export: the About node is 1, the root's children 2, 3…,
 * sub-themes 1, 2… among themselves, pictures 1, 2… in placement order.
 */

type Rec = Record<string, unknown> & { id: string }

/** One picture on a theme page. */
export interface TreePicture {
  /** The placement it comes from. */
  placement_id: string
  /** The picture shown: a `picture` or `detail` item, or a placed object or monument standing for itself. */
  picture_item_id: string
  /** The object or monument whose sheet the picture links to. */
  parent_item_id: string
  display_order: number
}

/** One node of the tree, before the writer adds texts, images and links. */
export interface TreeNode {
  id: string
  display_order: number
  cover_picture_item_id: string | null
  pictures: TreePicture[]
  sub_themes?: TreeNode[]
}

export interface TreeResult {
  nodes: TreeNode[]
  /** Collections deeper than a sub-theme: the contract has no place for them. */
  tooDeep: string[]
}

const order = (row: Rec): number => (typeof row['display_order'] === 'number' ? row['display_order'] : Number.MAX_SAFE_INTEGER)

/** Siblings in their order; unordered ones last, then by id, so the result never depends on file order. */
export function bySiblingOrder<T extends Rec>(rows: T[]): T[] {
  return [...rows].sort((a, b) => order(a) - order(b) || a.id.localeCompare(b.id))
}

/**
 * The tree: the About node from the root, then each child of the root as a
 * theme, each grandchild as a sub-theme.
 *
 * @param collections the package's collections, root first (`parent_id` null)
 * @param placements the package's placements, each with its `member_id`
 * @param itemsById the package's items, to tell a placed picture from a placed object
 */
export function buildTree(collections: Rec[], placements: Rec[], itemsById: Map<string, Rec>): TreeResult {
  const root = collections.find(c => c['parent_id'] === null || c['parent_id'] === undefined)
  if (!root) throw new Error('the package has no root collection')
  const children = new Map<string, Rec[]>()
  for (const c of collections) {
    const parent = c['parent_id']
    if (typeof parent !== 'string') continue
    const list = children.get(parent)
    if (list) list.push(c)
    else children.set(parent, [c])
  }
  const placementsOf = new Map<string, Rec[]>()
  for (const p of placements) {
    const key = String(p['collection_id'])
    const list = placementsOf.get(key)
    if (list) list.push(p)
    else placementsOf.set(key, [p])
  }

  const pictures = (collectionId: string): TreePicture[] =>
    [...(placementsOf.get(collectionId) ?? [])]
      .sort(
        (a, b) =>
          order(a) - order(b) ||
          Number(a['variant_order'] ?? 0) - Number(b['variant_order'] ?? 0) ||
          a.id.localeCompare(b.id)
      )
      .map((p, index) => {
        const member = String(p['member_id'] ?? p['item_id'])
        return {
          placement_id: p.id,
          picture_item_id: shownItem(p, member, itemsById),
          parent_item_id: member,
          display_order: index + 1,
        }
      })

  const cover = (c: Rec): string | null => {
    const id = c['cover_item_id']
    return typeof id === 'string' && itemsById.has(id) ? id : null
  }

  const tooDeep: string[] = []
  const collectDeeper = (id: string) => {
    for (const c of children.get(id) ?? []) {
      tooDeep.push(c.id)
      collectDeeper(c.id)
    }
  }

  const about: TreeNode = { id: root.id, display_order: 1, cover_picture_item_id: cover(root), pictures: pictures(root.id), sub_themes: [] }
  const themes = bySiblingOrder(children.get(root.id) ?? []).map(
    (theme, index): TreeNode => ({
      id: theme.id,
      display_order: index + 2,
      cover_picture_item_id: cover(theme),
      pictures: pictures(theme.id),
      sub_themes: bySiblingOrder(children.get(theme.id) ?? []).map((sub, subIndex): TreeNode => {
        collectDeeper(sub.id)
        return { id: sub.id, display_order: subIndex + 1, cover_picture_item_id: cover(sub), pictures: pictures(sub.id) }
      }),
    })
  )
  return { nodes: [about, ...themes], tooDeep }
}

/**
 * The item a placement shows. A placement may name its picture
 * (`picture_item_id`); otherwise the placed item itself: a picture or a
 * detail shows itself, and an object or monument stands for itself.
 */
function shownItem(placement: Rec, member: string, itemsById: Map<string, Rec>): string {
  const chosen = placement['picture_item_id']
  if (typeof chosen === 'string' && itemsById.has(chosen)) return chosen
  const placed = String(placement['item_id'])
  return itemsById.has(placed) ? placed : member
}
