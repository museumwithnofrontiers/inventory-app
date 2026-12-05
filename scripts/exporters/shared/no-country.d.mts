/** Types of `no-country.mjs`. */

export const NO_COUNTRY_PARTNER_ID: string

export const NO_COUNTRY_MONUMENTS: RegExp

export function showsCountry(record: {
  type: string
  partner_id?: string | null
  mwnf_reference?: string | null
}): boolean
