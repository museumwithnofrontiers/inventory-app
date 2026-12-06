// @ts-check
/**
 * A collection text's bibliography (M3, pass 10): `collection_translations.bibliography`
 * holds the entries as legacy wrote them, in legacy's order, one after the
 * other with a blank line between two. The importer joins them
 * (`scripts/importer/src/utils/bibliography-text.ts`, keep the two equal);
 * an exporter that ships them as a list splits them back here. An entry
 * holds no blank line: the importer leaves a list with one where it was.
 *
 * Types are in `bibliography.d.mts`.
 */

import { mysqlJsonOrder } from './credits.mjs'

/** What separates two entries in the column. */
export const BIBLIOGRAPHY_SEPARATOR = '\n\n'

/**
 * The entries of a bibliography text, in order. Nothing for no text.
 *
 * @param {unknown} text the column's value
 * @returns {string[]}
 */
export function bibliographyEntries(text) {
  if (typeof text !== 'string' || text === '') return []
  return text.split(BIBLIOGRAPHY_SEPARATOR)
}

/**
 * A collection's bibliographies keyed by the language of the text that holds
 * each, in the order MySQL gives a JSON object's keys: `{ eng: [...], … }`.
 * The first text of a language wins.
 *
 * @param {ReadonlyArray<{ language_id: string, bibliography?: unknown }>} texts the collection's texts
 * @returns {Record<string, string[]>}
 */
export function bibliographiesByLanguage(texts) {
  /** @type {Record<string, string[]>} */
  const out = {}
  for (const text of texts) {
    const entries = bibliographyEntries(text.bibliography)
    if (entries.length > 0 && !Object.prototype.hasOwnProperty.call(out, text.language_id)) out[text.language_id] = entries
  }
  return /** @type {Record<string, string[]>} */ (mysqlJsonOrder(out))
}
