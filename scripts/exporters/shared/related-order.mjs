// @ts-check
/**
 * The order of an item's related items (M1, pass 10): the links'
 * `display_order` (the importer writes the order legacy showed, the panel
 * edits it), then the target's inventory name (case aside, numbers as
 * numbers), then its id, so two exports of one database come out the same.
 * No legacy key is read.
 *
 * A target linked to one source in two contexts takes the lower of its two
 * orders. The rows of one target keep their order among themselves (the
 * caller reads them by language), so only the targets move.
 *
 * Types are in `related-order.d.mts`.
 */

const NAME_ORDER = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/**
 * @template {{ source_id: string, target_id: string, display_order?: number | null, target_internal_name?: string | null }} T
 * @param {readonly T[]} rows link rows (one per link and language), any order
 * @returns {T[]} the rows by source, then the targets in display order
 */
export function orderRelatedLinks(rows) {
  /** @type {Map<string, number>} */
  const lowest = new Map()
  for (const row of rows) {
    const key = `${row.source_id}\u0000${row.target_id}`
    const order = row.display_order ?? 0
    const seen = lowest.get(key)
    if (seen === undefined || order < seen) lowest.set(key, order)
  }
  const orderOf = (/** @type {T} */ row) => lowest.get(`${row.source_id}\u0000${row.target_id}`) ?? 0
  const plain = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0)
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        plain(a.row.source_id, b.row.source_id) ||
        orderOf(a.row) - orderOf(b.row) ||
        NAME_ORDER.compare(a.row.target_internal_name ?? '', b.row.target_internal_name ?? '') ||
        plain(a.row.target_id, b.row.target_id) ||
        a.index - b.index
    )
    .map(({ row }) => row)
}
