/**
 * Where a record comes from, as Explore names it (pass 3): an Exhibition
 * Trails (Travels) record, a Virtual Museum one, a Sharing History one or
 * Explore's own. Explore orders a monument's records by it and labels its
 * search results with it. The site read it from the record's legacy key
 * prefix; the exporter derives it from the model and the sites instead:
 *
 * - no project: Explore's own record (its monuments' texts);
 * - shown by the Travels site (an item of its trails' locations): `trails`;
 * - its project's home site is Sharing History: `sharingHistory`;
 * - any other project: `virtualMuseum`.
 */
export type RecordSource = 'trails' | 'virtualMuseum' | 'sharingHistory' | 'explore'

/** The order Explore lists a monument's records in, by source. */
export const SOURCE_ORDER: readonly RecordSource[] = ['trails', 'virtualMuseum', 'sharingHistory', 'explore']

export function recordSource(
  item: { project_id: string | null },
  showingSites: readonly string[],
  homeSite: string | null
): RecordSource {
  if (item.project_id === null) return 'explore'
  if (showingSites.includes('travels')) return 'trails'
  if (homeSite === 'sharinghistory') return 'sharingHistory'
  return 'virtualMuseum'
}
