// @ts-check
/**
 * Legacy's "Jerusalem, diplomatic code" rule, shared by the Discover Islamic
 * Art and Discover Baroque Art exporters: the records whose place legacy
 * printed with no country after it. The objects of one partner (the Islamic
 * Museum at Al-Aqsa Mosque) and these Palestinian monuments, by working
 * number (the MWNF reference). Exporters ship the result as each item's
 * `show_country`, so no website holds the rule. A model flag replaces it later.
 *
 * Types are in `no-country.d.mts`.
 */

/** The partner whose objects legacy showed with no country. */
export const NO_COUNTRY_PARTNER_ID = '325b7505-1527-5442-99ea-6a40f8c43d3f'

/** The monuments legacy showed with no country, by MWNF reference. */
export const NO_COUNTRY_MONUMENTS = /^PA (01|02|03|04|05|06|07|08|09|10|11|14|18|19|20|21|24|25|26|27|28|29|30|31|32|33|34|35)$/

/**
 * Whether a record's place is printed with its country after it.
 *
 * @param {{ type: string, partner_id?: string | null, mwnf_reference?: string | null }} record
 * @returns {boolean}
 */
export function showsCountry(record) {
  if (record.type === 'object' && record.partner_id === NO_COUNTRY_PARTNER_ID) return false
  if (record.type === 'monument' && NO_COUNTRY_MONUMENTS.test(record.mwnf_reference ?? '')) return false
  return true
}
