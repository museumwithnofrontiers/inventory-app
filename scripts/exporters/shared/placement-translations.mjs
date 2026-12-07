// @ts-check
/**
 * Placement texts (M16 C2, inventory-app#2642; ADR 006; pass 6): a
 * placement's texts per language, in `collection_item_translations`, shipped
 * under the model's names. The legacy `extra` keys they once had are not
 * rebuilt (pass 12: that path read the collection's legacy key and had no
 * caller left).
 *
 * Types are in `placement-translations.d.mts`.
 */

import { mysqlJsonOrder } from './credits.mjs'

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** The model's placement texts, selected as one JSON list under this name (pass 6). */
const PLACEMENT_TEXTS = 'placement_texts'

/**
 * The fields of a placement's text (`collection_item_translations`) under the
 * model's names (pass 6, shared). Its `backward_compatibility` is left out.
 */
export const PLACEMENT_TEXT_FIELDS = Object.freeze([
  'title',
  'description',
  'curator_justification',
  'partner_justification',
  'justification',
  'caption',
  'item_name',
  'item_date',
  'item_location',
  'item_museum',
  'item_dynasty',
  'item_artist',
  'item_material',
])

/**
 * The placement's texts, for a SELECT list. It selects no legacy key, the collection's or the
 * text's.
 *
 * @param {string} alias the collection_item alias (or table name) in the query
 * @returns {string}
 */
export function placementTextsSelect(alias) {
  const fields = PLACEMENT_TEXT_FIELDS.map(column => `'${column}', ptx.${column}`).join(', ')
  return (
    `(SELECT JSON_ARRAYAGG(JSON_OBJECT('lang', ptx.language_id, ${fields}))` +
    ` FROM collection_item_translations ptx WHERE ptx.collection_item_id = ${alias}.id) AS ${PLACEMENT_TEXTS}`
  )
}

/**
 * The placement's texts by language (the inventory's language id), each with
 * the fields that hold a text, under the model's names: `title`,
 * `description`, `curator_justification`, `partner_justification`,
 * `justification`, `caption`, `item_name` … `item_material`. A language with
 * no text is left out.
 *
 * @param {Record<string, unknown>} row a row selected with `placementTextsSelect`
 * @returns {Record<string, Record<string, string>>}
 */
export function placementTexts(row) {
  const raw = row[PLACEMENT_TEXTS]
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!Array.isArray(list)) return {}
  /** @type {Record<string, Record<string, string>>} */
  const byLanguage = {}
  for (const text of list) {
    if (!isObject(text) || typeof text.lang !== 'string') continue
    /** @type {Record<string, string>} */
    const fields = {}
    for (const field of PLACEMENT_TEXT_FIELDS) {
      const value = text[field]
      if (typeof value === 'string' && value !== '') fields[field] = value
    }
    if (Object.keys(fields).length > 0) byLanguage[text.lang] = mysqlJsonOrder(fields)
  }
  return mysqlJsonOrder(byLanguage)
}

/**
 * Removes the texts `placementTextsSelect` selected from each row. In place;
 * returns the rows.
 *
 * @template T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function dropPlacementTexts(rows) {
  for (const row of rows) delete /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (row))[PLACEMENT_TEXTS]
  return rows
}
