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
 * The tie-break of an item's related records, after their links' display
 * order (M1, pass 10), and their whole order where the links carry none (0):
 * monuments before objects, then by country (ISO 3166-1 alpha-3 id), the
 * holding partner's name and the record's name.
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

/** What a catalogue row is ordered by: its start date, project, country, holder's name, then its own name and id. */
export interface CatalogueOrderKey {
  id: string
  start_date: number | null
  /** The project's position in the instance file's `project_ids` (the primary project first). */
  project_rank: number
  country_id: string | null
  partner_name: string | null
  internal_name: string
}

/**
 * The order of the site's catalogue lists (search results, galleries, a
 * partner's items), where legacy sorted by the parts of its record keys
 * (`start_date * 1, project, country, partner code, number`): the earliest
 * first, a record with no start date before every other, then the primary
 * project, the country (ISO 3166-1 alpha-3 id), the holder's name and the
 * record's name. Shipped as each item's `sort_key`.
 */
export function compareCatalogue(a: CatalogueOrderKey, b: CatalogueOrderKey): number {
  const start = (key: CatalogueOrderKey): number => (key.start_date === null ? -Infinity : key.start_date)
  return (
    (start(a) === start(b) ? 0 : start(a) < start(b) ? -1 : 1) ||
    a.project_rank - b.project_rank ||
    compareText(a.country_id, b.country_id) ||
    compareText(a.partner_name, b.partner_name) ||
    compareText(a.internal_name, b.internal_name) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}
