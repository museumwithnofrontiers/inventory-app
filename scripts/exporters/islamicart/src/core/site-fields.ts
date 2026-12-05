/**
 * Fields the site used to work out for itself, computed once from the
 * package (site pillar, pass 3). Each is read from the records the export has
 * already written, so a field never disagrees with the records it describes;
 * none reads a legacy key.
 *
 * - `partners[].is_further_associated` (V14): legacy's "Further Associated
 *   Museums" entries, by their English name.
 * - `dynasties[].sort_rank`, `object_count`, `monument_count` (V15): the
 *   dynasties in the order they rose (`from_ad`, an undated one last), and
 *   the package's objects and monuments linked to each.
 * - `timeline_events[].sort_rank` (V19): the events by their first year, then
 *   their own order.
 * - item texts' `dynasty_line` (V26): the period/dynasty line of the sheet,
 *   the free text without its ending point, else the linked dynasties' names
 *   in that language.
 * - item texts' `patrons_line` (V27): a monument's patrons, else its
 *   original owner, as the sheet printed them.
 *
 * - `items[].holder_partner_id` (V20): the partner an object's holder text
 *   links to, or null for an associated partner (legacy's
 *   `associated_museums`), which gets no link; null on a monument. The same
 *   field baroqueart ships.
 *
 * The mini-site addresses (V33) are `shared/minisite-links.mjs`.
 */

export interface DynastyRecord {
  id: string
  from_ad?: number | null
  [key: string]: unknown
}

export interface EventRecord {
  id: string
  year_from?: number | null
  display_order?: number | null
  [key: string]: unknown
}

export interface ItemRecord {
  id: string
  type: string
  partner_id?: string | null
  dynasty_ids?: string[]
  [key: string]: unknown
}

/** The order the site gave a dynasty with no `from_ad`. */
const UNDATED = 9999

/** Legacy's base name of the "Further Associated Museums" entries (pm_partner_list.php). */
const FURTHER_ASSOCIATED = /^further associated /i

export function isFurtherAssociated(englishName: unknown): boolean {
  return typeof englishName === 'string' && FURTHER_ASSOCIATED.test(englishName)
}

/** The `sort_rank` of every dynasty, 1 first: by `from_ad`, undated last, else package order. */
export function dynastyRanks(dynasties: readonly DynastyRecord[]): Map<string, number> {
  const from = (d: DynastyRecord): number => (typeof d.from_ad === 'number' ? d.from_ad : UNDATED)
  const sorted = [...dynasties].sort((a, b) => from(a) - from(b))
  return new Map(sorted.map((d, index) => [d.id, index + 1]))
}

/** The package's objects and monuments linked to each dynasty. */
export function dynastyCounts(items: readonly ItemRecord[]): Map<string, { object_count: number; monument_count: number }> {
  const out = new Map<string, { object_count: number; monument_count: number }>()
  for (const item of items) {
    if (item.type !== 'object' && item.type !== 'monument') continue
    for (const id of item.dynasty_ids ?? []) {
      const counts = out.get(id) ?? { object_count: 0, monument_count: 0 }
      if (item.type === 'object') counts.object_count++
      else counts.monument_count++
      out.set(id, counts)
    }
  }
  return out
}

/** The `sort_rank` of every event, 1 first: by its first year (none as 0), then `display_order`, else package order. */
export function eventRanks(events: readonly EventRecord[]): Map<string, number> {
  const year = (e: EventRecord): number => Number(e.year_from) || 0
  const order = (e: EventRecord): number => Number(e.display_order) || 0
  const sorted = [...events].sort((a, b) => year(a) - year(b) || order(a) - order(b))
  return new Map(sorted.map((e, index) => [e.id, index + 1]))
}

/**
 * A text without its ending point, as legacy's PHP printed it (viewer-core's
 * `removeEndingPoint`): the trailing dots go, except an ellipsis's last one
 * and the one after a "C" (as in "B.C.").
 */
export function removeEndingPoint(text: unknown): string {
  if (typeof text !== 'string') return ''
  const body = text.trimEnd()
  let start = body.length
  while (start > 0 && body[start - 1] === '.') start--
  if (start === body.length) return text
  if (start === 0 || body[start - 1] === 'C') return body.length - start > 1 ? body.slice(0, start + 1) : text
  return body.slice(0, start)
}

/** The sheet's period/dynasty line: the free text, else the names of the linked dynasties that have one in this language. */
export function dynastyLine(
  dynasty: unknown,
  dynastyIds: readonly string[],
  names: Readonly<Record<string, { name?: unknown } | undefined>>
): string {
  const own = removeEndingPoint(dynasty)
  if (own) return own
  return dynastyIds
    .map(id => names[id]?.name)
    .filter((name): name is string => typeof name === 'string' && name !== '')
    .join(', ')
}

/** A monument sheet's patrons line: its patrons, else its original owner. Null when it has neither. */
export function patronsLine(text: { patrons?: unknown; initial_owner?: unknown }): string | null {
  const value = text.patrons ?? text.initial_owner
  return typeof value === 'string' ? value : null
}

/** The partner an object's holder text links to: its partner, unless that is an associated partner. */
export function holderPartnerId(
  item: ItemRecord,
  partners: ReadonlyMap<string, { id: string; level?: string | null }>
): string | null {
  if (item.type !== 'object') return null
  const partner = item.partner_id ? partners.get(item.partner_id) : undefined
  return partner && partner.level !== 'associated_partner' ? partner.id : null
}
