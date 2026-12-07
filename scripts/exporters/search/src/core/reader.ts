/**
 * Reads, read-only, what `buildDocuments` needs from the inventory database.
 * Every query is ordered, so two exports of one database are byte-identical.
 */

import { resolveItemSites, type Query, type Site } from '../../../shared/sites.mjs'
import { resolveItemPages } from '../../../shared/pages.mjs'
import { itemShipped, textShipped } from '../../../shared/drafts.mjs'
import type { BuildInput, DynastyLinkRow, ItemRow, NameRow, SpellingRow, TagRow, TranslationRow } from './documents.js'
import { ISO_LANGUAGE_CODES } from '../../../shared/iso-codes.mjs'

/**
 * A SQL expression giving the ISO 639-1 code of the language id in `column`,
 * for every language that has one, or NULL. Every language of the model is
 * searched, as collection-site publishes every language: no fixed list of
 * legacy's languages. The literals are the ISO table's own constants.
 */
export function languageCodeSql(column: string): string {
  const cases = Object.entries(ISO_LANGUAGE_CODES as Record<string, string>)
    .map(([id, code]) => `WHEN '${id}' THEN '${code}'`)
    .join(' ')
  return `(CASE ${column} ${cases} END)`
}

/** The text columns the documents read, by their own names (no `extra`, no legacy key). */
const TEXT_COLUMNS = [
  'name', 'alternate_name', 'description', 'type', 'holder', 'owner', 'dates', 'location', 'place_of_production',
  'provenance', 'method_for_datation', 'method_for_provenance', 'original_name', 'short_description', 'dynasty', 'artist', 'workshop', 'patrons', 'architects',
  'scribe', 'region', 'history', 'artist_period_of_activity', 'keywords', 'materials',
]

/** The item types that have a page of their own on a site. Pictures are an item's images, not results. */
export const SEARCHED_TYPES = ['object', 'monument', 'detail']

/** Tag categories that describe an item; image types, site filters and audiences do not. */
export const TAG_CATEGORIES = ['keyword', 'material', 'type', 'artist', 'dynasty', 'subject', 'theme']

const CHUNK = 500

function chunks<T>(values: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK))
  return out
}

const marks = (values: unknown[]) => values.map(() => '?').join(', ')

export async function readInput(query: Query, sites: Site[], baseUrl: string): Promise<BuildInput> {
  const q = <T>(sql: string, params?: (string | number | null)[]) => query(sql, params) as Promise<T[]>

  const items = await q<ItemRow>(
    `SELECT id, type, parent_id, backward_compatibility, mwnf_reference, owner_reference,
            start_date, end_date, partner_id, country_id, project_id
     FROM items WHERE type IN (${marks(SEARCHED_TYPES)}) AND ${itemShipped('items')} ORDER BY id`,
    SEARCHED_TYPES
  )
  const ids = items.map(i => i.id)

  const translations: TranslationRow[] = []
  const tags: TagRow[] = []
  const dynastyLinks: DynastyLinkRow[] = []
  const pictures = new Map<string, string>()
  for (const part of chunks(ids)) {
    translations.push(
      ...(await q<TranslationRow>(
        `SELECT it.item_id, ${languageCodeSql('l.id')} AS language, it.context_id,
                p.context_id AS own_context_id, ${TEXT_COLUMNS.map(c => `it.${c}`).join(', ')}
         FROM item_translations it
         JOIN items i ON i.id = it.item_id
         JOIN languages l ON l.id = it.language_id
         LEFT JOIN projects p ON p.id = i.project_id
         WHERE it.item_id IN (${marks(part)}) AND ${languageCodeSql('l.id')} IS NOT NULL AND ${textShipped('it')}
         ORDER BY it.item_id, ${languageCodeSql('l.id')}, it.context_id, it.id`,
        part
      ))
    )
    tags.push(
      ...(await q<TagRow>(
        `SELECT itg.item_id, t.id AS tag_id, t.category, t.description AS label, ${languageCodeSql('l.id')} AS language
         FROM item_tag itg
         JOIN tags t ON t.id = itg.tag_id
         LEFT JOIN languages l ON l.id = t.language_id
         WHERE itg.item_id IN (${marks(part)}) AND t.category IN (${marks(TAG_CATEGORIES)})
         ORDER BY itg.item_id, t.category, t.description, t.id`,
        [...part, ...TAG_CATEGORIES]
      ))
    )
    dynastyLinks.push(
      ...(await q<DynastyLinkRow>(
        `SELECT item_id, dynasty_id FROM item_dynasty WHERE item_id IN (${marks(part)}) ORDER BY item_id, dynasty_id`,
        part
      ))
    )
    // The same first picture as an item reference (shared/references.mjs).
    const rows = await q<{ item_id: string; path: string }>(
      `SELECT pic.parent_id AS item_id, ii.path
       FROM items pic
       JOIN item_images ii ON ii.item_id = pic.id
       WHERE pic.type = 'picture'
         AND pic.parent_id IN (${marks(part)})
         AND ${itemShipped('pic')}
         AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                         WHERE ct.item_id = pic.id AND t.category = 'image-type'
                           AND t.internal_name = 'custom exhibition picture')
       ORDER BY pic.parent_id, pic.display_order IS NULL, pic.display_order, ii.display_order, pic.id`,
      part
    )
    for (const row of rows) if (!pictures.has(row.item_id)) pictures.set(row.item_id, row.path)
    // An item with no picture item shows its own first image (its Images tab),
    // as collection-site does, so a record made in the panel has a picture.
    const own = await q<{ item_id: string; path: string }>(
      `SELECT ii.item_id, ii.path FROM item_images ii
       WHERE ii.item_id IN (${marks(part)})
       ORDER BY ii.item_id, ii.display_order, ii.id`,
      part
    )
    for (const row of own) if (!pictures.has(row.item_id)) pictures.set(row.item_id, row.path)
  }

  const partners = await q<NameRow>(
    `SELECT pt.partner_id AS id, ${languageCodeSql('l.id')} AS language, pt.name
     FROM partner_translations pt JOIN languages l ON l.id = pt.language_id
     WHERE ${languageCodeSql('l.id')} IS NOT NULL
     ORDER BY pt.partner_id, ${languageCodeSql('l.id')}, pt.context_id, pt.id`
  )
  const countries = await q<NameRow>(
    `SELECT ct.country_id AS id, ${languageCodeSql('l.id')} AS language, ct.name
     FROM country_translations ct JOIN languages l ON l.id = ct.language_id
     WHERE ${languageCodeSql('l.id')} IS NOT NULL
     ORDER BY ct.country_id, ${languageCodeSql('l.id')}, ct.id`
  )

  const dynasties = await q<NameRow>(
    `SELECT dt.dynasty_id AS id, ${languageCodeSql('l.id')} AS language, dt.name
     FROM dynasty_translations dt JOIN languages l ON l.id = dt.language_id
     WHERE ${languageCodeSql('l.id')} IS NOT NULL
     ORDER BY dt.dynasty_id, ${languageCodeSql('l.id')}, dt.id`
  )

  // Which sites show each item, then which page of each opens it: Explore opens
  // a monument on its main record, Travels on its itinerary's gallery.
  const shown = await resolveItemSites(query, ids, sites)
  const parents = new Map(items.map(i => [i.id, i.parent_id]))
  // A mini-site's page too (A6): the search is where a visitor finds an exhibition page.
  const siteLinks = await resolveItemPages(query, shown, sites, parents, { minisitePages: true })
  const siteNames = new Map(sites.map(site => [site.slug, site.name ?? site.slug]))
  const minisites = new Set(sites.filter(site => site.kind === 'minisite').map(site => site.slug))
  return { items, translations, tags, partners, countries, dynasties, dynastyLinks, pictures, sites: siteLinks, siteNames, minisites, baseUrl }
}

/** Every spelling of every glossary term, for the synonyms (filters.ts). */
export async function readSpellings(query: Query): Promise<SpellingRow[]> {
  return (await query(
    `SELECT glossary_id, spelling FROM glossary_spellings ORDER BY glossary_id, language_id, spelling, id`
  )) as SpellingRow[]
}
