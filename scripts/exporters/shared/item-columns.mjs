// @ts-check
/**
 * Item translation columns (M16, ADR 006): the texts that left
 * `item_translations.extra` for columns of their own, shipped by the
 * exporters as named fields (`itemColumnFields`). No legacy key is read and
 * nothing goes back into `extra` (pass 12: the restore path, which picked a
 * text's legacy key from its `backward_compatibility`, had no caller left).
 *
 * - F1 (inventory-app#2651): a picture's `photographer` and its own credit
 *   (`copyright`) left its translations for its image row: `pictureCredits`.
 *   The credit is the image's `credit`, else its `copyright` without the
 *   mark the importer added for the burn.
 * - F3 (inventory-app#2653): an object's catalogue link is the item's
 *   `catalogue` link in the translation's language (`catalogue_link`).
 *
 * Types are in `item-columns.d.mts`.
 */

/** The text columns `itemColumnFields` ships, in this order, then `image_rights`. */
const COLUMNS = Object.freeze([
  'materials',
  'short_description',
  'dynasty',
  'region',
  'history',
  'author_credit',
  'copy_editor_credit',
  'translator_credit',
  'translation_copy_editor_credit',
  'keywords',
  'artist',
  'artist_period_of_activity',
  'artist_birth_date',
  'artist_birth_place',
  'artist_death_date',
  'artist_death_place',
  'workshop',
  'scribe',
  'patrons',
  'architects',
  'catalogue_references',
  'notice',
  'external_notice',
  'original_name',
  'archival_reference',
  'holder_original_name',
  'external_sources',
  'binding_desc',
])

/** The picture image's fields and the "a row keeps its own" flags, selected under these names. */
const PICTURE = Object.freeze({
  photographer: 'item_columns_picture_photographer',
  credit: 'item_columns_picture_credit',
  copyright: 'item_columns_picture_copyright',
  photographerKept: 'item_columns_picture_photographer_kept',
  copyrightKept: 'item_columns_picture_copyright_kept',
  // B7 (inventory-app#2690): the picture's own text in the row's language, and
  // whether the picture has per-language texts at all.
  photographerOwn: 'item_columns_picture_photographer_own',
  copyrightOwn: 'item_columns_picture_copyright_own',
  photographerPerLanguage: 'item_columns_picture_photographer_per_language',
  copyrightPerLanguage: 'item_columns_picture_copyright_per_language',
})

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * The picture's image fields, for a SELECT list. Null on a row that isn't a
 * picture's.
 *
 * @param {string} alias
 * @returns {string[]}
 */
function pictureSelect(alias) {
  /** @param {string} column */
  const image = column =>
    `(SELECT ic_ii.${column} FROM item_images ic_ii JOIN items ic_i ON ic_i.id = ic_ii.item_id AND ic_i.type = 'picture'` +
    ` WHERE ic_ii.item_id = ${alias}.item_id ORDER BY ic_ii.display_order, ic_ii.id LIMIT 1)`
  /** @param {string} key */
  const kept = key =>
    `EXISTS (SELECT 1 FROM item_translations ic_t WHERE ic_t.item_id = ${alias}.item_id` +
    ` AND JSON_CONTAINS_PATH(ic_t.extra, 'one', '$.${key}'))`
  const imageId = image('id')
  /** @param {string} column */
  const own = column =>
    `(SELECT ic_tr.${column} FROM image_translations ic_tr WHERE ic_tr.image_type = 'item_image'` +
    ` AND ic_tr.image_id = ${imageId} AND ic_tr.language_id = ${alias}.language_id LIMIT 1)`
  /** @param {string} column */
  const perLanguage = column =>
    `EXISTS (SELECT 1 FROM image_translations ic_tr WHERE ic_tr.image_type = 'item_image'` +
    ` AND ic_tr.image_id = ${imageId} AND ic_tr.${column} IS NOT NULL)`
  return [
    `${image('photographer')} AS ${PICTURE.photographer}`,
    `${image('credit')} AS ${PICTURE.credit}`,
    `${image('copyright')} AS ${PICTURE.copyright}`,
    `${kept('photographer')} AS ${PICTURE.photographerKept}`,
    `${kept('copyright')} AS ${PICTURE.copyrightKept}`,
    `${own('photographer')} AS ${PICTURE.photographerOwn}`,
    `${own('copyright')} AS ${PICTURE.copyrightOwn}`,
    `${perLanguage('photographer')} AS ${PICTURE.photographerPerLanguage}`,
    `${perLanguage('copyright')} AS ${PICTURE.copyrightPerLanguage}`,
  ]
}

/** @param {unknown} value @returns {string | null} */
const textOf = value => (typeof value === 'string' && value !== '' ? value : null)

/** @param {unknown} value */
const isSet = value => value === true || Number(value) === 1

/**
 * `copyright` as the sheets print it: without the "© " the importer added.
 *
 * @param {string | null} copyright
 * @returns {string | null}
 */
function withoutCopyrightMark(copyright) {
  if (copyright === null) return null
  return copyright.startsWith('© ') ? copyright.slice(2) : copyright
}

/** The item's catalogue link in the row's language, selected under this name. */
const CATALOGUE = 'item_columns_catalogue_link'

/**
 * @param {string} alias
 * @returns {string}
 */
function catalogueSelect(alias) {
  return (
    `(SELECT ic_l.url FROM links ic_l WHERE ic_l.linkable_type = 'item' AND ic_l.linkable_id = ${alias}.item_id` +
    ` AND ic_l.type = 'catalogue' AND ic_l.language_id = ${alias}.language_id ORDER BY ic_l.display_order, ic_l.id LIMIT 1)` +
    ` AS ${CATALOGUE}`
  )
}

/**
 * The picture texts this row gets back from its image.
 *
 * @param {Record<string, unknown>} row
 * @returns {Record<string, string>}
 */
function pictureTexts(row) {
  /** @type {Record<string, string>} */
  const texts = {}
  // B7: a picture with per-language texts gets only its own language's back,
  // as written; a language legacy left empty stays empty.
  if (isSet(row[PICTURE.photographerPerLanguage])) {
    if (typeof row[PICTURE.photographerOwn] === 'string') texts.photographer = row[PICTURE.photographerOwn]
  } else {
    const photographer = textOf(row[PICTURE.photographer])
    if (photographer !== null && !isSet(row[PICTURE.photographerKept])) texts.photographer = photographer
  }
  if (isSet(row[PICTURE.copyrightPerLanguage])) {
    if (typeof row[PICTURE.copyrightOwn] === 'string') texts.copyright = row[PICTURE.copyrightOwn]
  } else {
    const credit = textOf(row[PICTURE.credit]) ?? withoutCopyrightMark(textOf(row[PICTURE.copyright]))
    if (credit !== null && !isSet(row[PICTURE.copyrightKept])) texts.copyright = credit
  }
  return texts
}

/**
 * A picture's image fields, for a SELECT list, without the translation's
 * legacy key or the other text columns: what `pictureCredits` reads, for the
 * picture's photographer and credit as fields of their own.
 *
 * @param {string} alias the item_translations alias in the query
 * @returns {string}
 */
export function pictureCreditsSelect(alias) {
  return [...pictureSelect(alias), `${alias}.image_rights`].join(', ')
}

/**
 * A picture text's photographer and credit: the image's own (or its text in the row's language), else
 * the one the row still holds in `extra` (a text the importer left there),
 * the row's own rights line first for the credit. Read from a row selected
 * with `pictureCreditsSelect`; the row is not changed.
 *
 * @param {Record<string, unknown>} row
 * @returns {{ photographer: string | null, copyright: string | null }}
 */
export function pictureCredits(row) {
  const texts = pictureTexts(row)
  const parsed = typeof row.extra === 'string' ? JSON.parse(row.extra) : row.extra
  const extra = isObject(parsed) ? parsed : {}
  /** @param {unknown} value @returns {string | null} */
  const asText = value => (typeof value === 'string' ? value : null)
  const photographer = 'photographer' in texts ? texts.photographer : asText(extra.photographer)
  const copyright =
    typeof row.image_rights === 'string'
      ? row.image_rights
      : 'copyright' in texts
        ? texts.copyright
        : asText(extra.copyright)
  return { photographer: photographer ?? null, copyright: copyright ?? null }
}

/**
 * The model's text columns as named fields (pass 6, Travels; shared): what a
 * package ships. No legacy key is read and nothing goes into `extra`. `alternate_name`
 * is left out: it is the row's own column, which exporters select as it is
 * (Sharing History's "Also known as" stays in its `extra`, as the model keeps
 * it). A picture's photographer and credit come
 * from `pictureCreditsSelect` / `pictureCredits`; visit information from
 * `visitInformationSelect` / `visitInformationFields`.
 */
export const ITEM_COLUMN_FIELDS = Object.freeze([...COLUMNS, 'image_rights'])

/**
 * The columns `itemColumnFields` reads, for a SELECT list: `it.materials, …, it.image_rights`,
 * then the item's catalogue link in the row's language.
 *
 * @param {string} alias the item_translations alias in the query
 * @returns {string}
 */
export function itemColumnFieldsSelect(alias) {
  return [...ITEM_COLUMN_FIELDS.map(column => `${alias}.${column}`), catalogueSelect(alias)].join(', ')
}

/**
 * The row's text columns as named fields, each one that holds a text, and
 * `catalogue_link` (the item's catalogue link in the row's language). Empty
 * ones are left out; the row and its `extra` are not changed.
 *
 * @param {Record<string, unknown>} row a row selected with `itemColumnFieldsSelect`
 * @returns {Record<string, string>}
 */
export function itemColumnFields(row) {
  /** @type {Record<string, string>} */
  const fields = {}
  for (const column of ITEM_COLUMN_FIELDS) {
    const value = textOf(row[column])
    if (value !== null) fields[column] = value
  }
  const catalogue = textOf(row[CATALOGUE])
  if (catalogue !== null) fields.catalogue_link = catalogue
  return fields
}

/**
 * Removes what `itemColumnFieldsSelect` selected from each row, so an exporter
 * that spreads the row keeps only its own columns. In place; returns the rows.
 *
 * @template T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function dropItemColumnFields(rows) {
  for (const row of rows) {
    const record = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (row))
    for (const column of [...ITEM_COLUMN_FIELDS, CATALOGUE]) delete record[column]
  }
  return rows
}
