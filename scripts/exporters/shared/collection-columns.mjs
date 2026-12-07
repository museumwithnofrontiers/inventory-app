// @ts-check
/**
 * Collection translation columns (M16, ADR 006): the texts that left
 * `collection_translations.extra` for columns of their own (subtitle,
 * introduction, duration, cover caption), shipped by the exporters as named
 * fields. No legacy key is read and nothing goes back into `extra` (pass 12:
 * the restore path, which picked the introduction's legacy key and the Sharing
 * History image texts from `backward_compatibility`, had no caller left).
 *
 * Types are in `collection-columns.d.mts`.
 */

/** The text columns `collectionColumnFields` ships, in this order. */
export const COLLECTION_COLUMN_FIELDS = Object.freeze(['subtitle', 'introduction', 'duration', 'cover_caption'])

/**
 * The columns `collectionColumnFields` reads, for a SELECT list: `ct.subtitle, ct.introduction, …`.
 *
 * @param {string} alias the collection_translations alias (or table name) in the query
 * @returns {string}
 */
export function collectionColumnFieldsSelect(alias) {
  return COLLECTION_COLUMN_FIELDS.map(column => `${alias}.${column}`).join(', ')
}

/**
 * The row's text columns as named fields, each one that holds a text
 * (`{ subtitle, introduction, duration, cover_caption }`, empty ones left
 * out). The row and its `extra` are not changed.
 *
 * @param {Record<string, unknown>} row
 * @returns {Record<string, string>}
 */
export function collectionColumnFields(row) {
  /** @type {Record<string, string>} */
  const fields = {}
  for (const column of COLLECTION_COLUMN_FIELDS) {
    const value = row[column]
    if (typeof value === 'string' && value !== '') fields[column] = value
  }
  return fields
}
