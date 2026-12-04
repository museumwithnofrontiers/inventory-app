/**
 * Orders computed on inventory fields, where legacy ordered by its record
 * keys (pass 1 of the legacy-free exporter). Each is a stable, total order:
 * the record id breaks what is left, so two exports of one database list
 * records alike.
 */

/** Case-insensitive text order, then binary, so that "a" and "A" still sort apart deterministically. */
export function compareText(a: string | null | undefined, b: string | null | undefined): number {
  const x = a ?? ''
  const y = b ?? ''
  const lx = x.toLowerCase()
  const ly = y.toLowerCase()
  if (lx !== ly) return lx < ly ? -1 : 1
  return x < y ? -1 : x > y ? 1 : 0
}

/** What a related record is ordered by: its type, country, partner's name, then its own name and id. */
export interface RelatedOrderKey {
  id: string
  type: string
  country_id: string | null
  partner_name: string | null
  internal_name: string
}

/**
 * The order of an item's related records until the links carry an order of
 * their own (inventory-app#2791): monuments before objects, then by country
 * (ISO 3166-1 alpha-3 id), the holding partner's name and the record's name.
 */
export function compareRelated(a: RelatedOrderKey, b: RelatedOrderKey): number {
  return (
    compareText(a.type, b.type) ||
    compareText(a.country_id, b.country_id) ||
    compareText(a.partner_name, b.partner_name) ||
    compareText(a.internal_name, b.internal_name) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}
