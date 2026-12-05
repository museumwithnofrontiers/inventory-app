/**
 * What the Discover Islamic Art package works out for its website. Legacy's
 * no-country rule (Jerusalem) is the website's own (src/no-country.json in the
 * site, by inventory id) since pass 6: an exporter keeps no site rule.
 */

/** The base name of the record's Word export, without language or extension: its type and id. */
export function exportFilename(record: { type: string; id: string }): string {
  return `${record.type}_${record.id}`
}
