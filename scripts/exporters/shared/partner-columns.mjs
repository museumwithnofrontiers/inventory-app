// @ts-check
/**
 * Partner columns (M16 D2, inventory-app#2646; pass 6): the partner's
 * contacts, shipped under the model's names. The partner's `featured` and
 * `city` and the translation's `also_known_as` are plain columns, selected
 * as they are. No legacy key (`contact_person_1`, `portal_display`,
 * `ex_name`) is rebuilt (pass 12: that path had no caller left).
 *
 * Types are in `partner-columns.d.mts`.
 */

const CONTACT_FIELDS = ['name', 'title', 'email', 'phone', 'fax']

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The partner's contacts, selected as one JSON list under this name (pass 6). */
const CONTACTS = 'partner_columns_contacts'

/**
 * The partner's contacts (`partner_contacts`, every one, in display order), for
 * a SELECT list on a table with a `partner_id` column (pass 6, shared). The
 * partner's `featured` and `city` and the translation's `also_known_as` are
 * plain columns: select them as they are.
 *
 * @param {string} alias the alias (or table name) holding `partner_id`
 * @returns {string}
 */
export function partnerContactsSelect(alias) {
  return (
    `(SELECT JSON_ARRAYAGG(JSON_OBJECT('order', pcs.display_order, ${CONTACT_FIELDS.map(field => `'${field}', pcs.${field}`).join(', ')}))` +
    ` FROM partner_contacts pcs WHERE pcs.partner_id = ${alias}.partner_id) AS ${CONTACTS}`
  )
}

/**
 * The partner's contacts under the model's names, in display order, each with
 * only the fields it has (a contact with none is left out).
 *
 * @param {Record<string, unknown>} row a row selected with `partnerContactsSelect`
 * @returns {Record<string, string>[]}
 */
export function partnerContacts(row) {
  const raw = row[CONTACTS]
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!Array.isArray(list)) return []
  return list
    .filter(isObject)
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    .map(contact => {
      /** @type {Record<string, string>} */
      const fields = {}
      for (const field of CONTACT_FIELDS) {
        const value = contact[field]
        if (typeof value === 'string' && value !== '') fields[field] = value
      }
      return fields
    })
    .filter(fields => Object.keys(fields).length > 0)
}

/**
 * Removes the contacts `partnerContactsSelect` selected from each row. In
 * place; returns the rows.
 *
 * @template T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function dropPartnerContacts(rows) {
  for (const row of rows) delete /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (row))[CONTACTS]
  return rows
}
