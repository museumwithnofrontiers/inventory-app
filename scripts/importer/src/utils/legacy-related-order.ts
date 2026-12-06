/**
 * The order legacy showed an item's related records in (M1, pass 10), for
 * `item_item_links.display_order`.
 *
 * mwnf3's item sheet (database_item.php) read an object's related objects and
 * monuments, and a monument's, from the link tables by the item's key with no
 * ORDER BY: the unique index on both keys returned them by the related
 * record's key. So the list runs monuments before objects (as the record
 * types sort), then by project, country and museum (or institution), compared
 * as the tables' case-insensitive collation compares them, then by number as
 * a number. The islamicart exporter sorted by the same parts of the legacy
 * keys until pass 1 (#2860); the importer, which reads legacy, now writes the
 * position instead, and no exporter reads a legacy key.
 */

/** One end of a legacy mwnf3 link: the record's type and key parts. */
export interface LegacyRecordKey {
  type: 'monuments' | 'objects';
  project: string;
  country: string;
  /** The museum (an object) or the institution (a monument). */
  holder: string;
  number: number;
}

/** Orders two related records as legacy's link tables returned them. */
export function compareLegacyRelated(a: LegacyRecordKey, b: LegacyRecordKey): number {
  const text = (x: string, y: string): number => (x === y ? 0 : x < y ? -1 : 1);
  return (
    text(a.type, b.type) ||
    text(a.project.toUpperCase(), b.project.toUpperCase()) ||
    text(a.country.toUpperCase(), b.country.toUpperCase()) ||
    text(a.holder.toUpperCase(), b.holder.toUpperCase()) ||
    a.number - b.number
  );
}

/** A legacy record key as one string, to group the links of one source. */
export function legacyRecordKeyString(key: LegacyRecordKey): string {
  return [key.type, key.project, key.country, key.holder, key.number].join(':').toUpperCase();
}

/**
 * Each link's position among its source's related records, from 1, in
 * legacy's order. Links with the same source and target keep their input
 * order (the sort is stable).
 *
 * @param links every link, of every link table
 * @returns the link (by its `id` as given) → its display order
 */
export function legacyRelatedDisplayOrders(
  links: ReadonlyArray<{ id: string; source: LegacyRecordKey; target: LegacyRecordKey }>
): Map<string, number> {
  const bySource = new Map<string, typeof links[number][]>();
  for (const link of links) {
    const key = legacyRecordKeyString(link.source);
    const list = bySource.get(key) ?? [];
    list.push(link);
    bySource.set(key, list);
  }
  const orders = new Map<string, number>();
  for (const list of bySource.values()) {
    [...list]
      .sort((a, b) => compareLegacyRelated(a.target, b.target))
      .forEach((link, index) => orders.set(link.id, index + 1));
  }
  return orders;
}
