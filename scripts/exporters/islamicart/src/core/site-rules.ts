/**
 * Rules of the Discover Islamic Art site that moved from the website into the
 * exporter as they were (pass 1 of the legacy-free export): the website shows
 * what the package says, and the rule lives in one place until the inventory
 * models it.
 */

/** The partner whose objects legacy showed with no country (the Palestinian museum). */
const NO_COUNTRY_PARTNER_ID = '325b7505-1527-5442-99ea-6a40f8c43d3f'
/** The Palestinian monuments legacy showed with no country, by working number. */
const NO_COUNTRY_MONUMENTS = /^PA (01|02|03|04|05|06|07|08|09|10|11|14|18|19|20|21|24|25|26|27|28|29|30|31|32|33|34|35)$/

export interface CountryRuleRecord {
  type: string
  country_id: string | null
  partner_id: string | null
  mwnf_reference: string | null
}

/** Whether the sheet names the record's country after its place (`show_country`). A model flag replaces this later. */
export function showsCountry(record: CountryRuleRecord): boolean {
  if (record.country_id !== 'pse') return true
  if (record.type === 'object' && record.partner_id === NO_COUNTRY_PARTNER_ID) return false
  if (record.type === 'monument' && NO_COUNTRY_MONUMENTS.test(record.mwnf_reference ?? '')) return false
  return true
}

/** The base name of the record's Word export, without language or extension: its type and id. */
export function exportFilename(record: { type: string; id: string }): string {
  return `${record.type}_${record.id}`
}
