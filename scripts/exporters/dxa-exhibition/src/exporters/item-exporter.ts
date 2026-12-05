import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { buildExhibitionReferences } from './exhibition-references.js'
import {
  dropItemColumnFields,
  itemColumnFields,
  itemColumnFieldsSelect,
  pictureCredits,
  pictureCreditsSelect,
} from '../../../shared/item-columns.mjs'
import { VISIT_INFORMATION_COLUMN, visitInformationFields, visitInformationSelect } from '../../../shared/visit-information.mjs'
import { withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { itemShipped, loadDraftCollectionIds, textShipped } from '../../../shared/drafts.mjs'
import { EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE, homeSiteByProject, siteHomeUrl, siteItemUrl } from '../core/site-urls.js'

// A Sharing History record shown in a gallery or exhibition: the fields the
// galleries' sheet (dxa-api) reads from it that a mwnf3 record keeps elsewhere.
// Its second description is the sheet's short description; its materials and
// artist line are the text's own columns (pass 6: read from the model's
// columns, never rebuilt into legacy `extra` keys). Its dimensions are in the
// column, like a mwnf3 record's.
function sharingHistorySheet(columns: Record<string, string>): Record<string, unknown> {
  return {
    short_description: columns['short_description'] ?? null,
    // The artist as this language writes it ("Unknown", "Inconnu"). The
    // record has no artist entity, so the name lives on the translation.
    artist: columns['artist'] ?? null,
    materials: columns['materials'] ? [columns['materials']] : [],
  }
}

// The text's model columns (shared itemColumnFields) and visit information
// (visitInformationFields), read off each row, then the selected columns
// dropped (pass 6: no legacy key selected or read).
function withTextColumns<T extends Record<string, unknown>>(rows: T[]): (T & TextColumns)[] {
  const out = rows.map(row => {
    const record = row as T & TextColumns
    record.columns = itemColumnFields(row)
    record.visit = visitInformationFields(row)
    Reflect.deleteProperty(record, VISIT_INFORMATION_COLUMN)
    return record
  })
  dropItemColumnFields(out)
  return out
}

interface TextColumns {
  columns: Record<string, string>
  visit: Record<string, string>
}

// The credit roles: item_translation_author's role → the package's key.
const CREDIT_ROLES = {
  author: 'author',
  text_copy_editor: 'copy_editor',
  translator: 'translator',
  translation_copy_editor: 'translation_copy_editor',
} as const

// One credited person as the galleries' sheet prints them (dxa-api): their name
// parts, which the sites print as "Firstname LASTNAME" (the surname capitalised
// at render time, as dxa-api's SQL did; the data keeps it as written); on an
// Arabic row the original spelling when the author has one; and, for a role the
// credit table has nobody for, the row's own credit column as written.
type CreditName = { firstname: string; lastname: string } | { name: string }

function creditName(row: CreditRow): CreditName {
  if (row.language_id === 'ara' && row.originalname?.trim()) return { name: row.originalname }
  if (row.lastname?.trim()) return { firstname: row.firstname ?? '', lastname: row.lastname }
  return { name: row.name }
}

function creditText(entry: CreditName): string {
  return 'name' in entry ? entry.name : [entry.firstname, entry.lastname].filter(part => part.trim()).join(' ')
}

// A translation row's credits, per role: the credit table's people in legacy's
// order, else the row's own credit column, which dxa-api printed when the
// table had nobody (never the other way round). `credit_names` keeps each
// person apart for the sites to print; the joined line stays for the others.
// The credits as the text writes them: its four `*_credit` columns.
function asWrittenCredits(columns: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  if (columns['author_credit']) out['author'] = columns['author_credit']
  if (columns['copy_editor_credit']) out['copy_editor'] = columns['copy_editor_credit']
  if (columns['translator_credit']) out['translator'] = columns['translator_credit']
  if (columns['translation_copy_editor_credit']) out['translation_copy_editor'] = columns['translation_copy_editor_credit']
  return out
}

function creditFields(
  translationId: string,
  credits: Map<string, CreditName[]>,
  asWritten: Record<string, string> | null
): Record<string, unknown> {
  const fields: Record<string, unknown> = {}
  const names: Record<string, CreditName[]> = {}
  for (const [role, key] of Object.entries(CREDIT_ROLES)) {
    let entries = credits.get(`${translationId} ${role}`) ?? []
    if (!entries.length && asWritten?.[key]?.trim()) entries = [{ name: asWritten[key] }]
    fields[key] = entries.length ? entries.map(creditText).join(', ') : null
    if (entries.length) names[key] = entries
  }
  fields['credit_names'] = Object.keys(names).length ? names : null
  return fields
}
interface ItemRow {
  id: string
  type: string
  internal_name: string
  backward_compatibility: string | null
  parent_id: string | null
  partner_id: string | null
  country_id: string | null
  project_id: string | null
  owner_reference: string | null
  mwnf_reference: string | null
  start_date: number | null
  end_date: number | null
  display_order: number | null
  latitude: string | null
  longitude: string | null
}

interface ItemTranslationRow {
  id: string
  item_id: string
  language_id: string
  context_id: string
  name: string
  alternate_name: string | null
  description: string | null
  type: string | null
  holder: string | null
  owner: string | null
  initial_owner: string | null
  dates: string | null
  location: string | null
  dimensions: string | null
  place_of_production: string | null
  method_for_datation: string | null
  method_for_provenance: string | null
  provenance: string | null
  obtention: string | null
  bibliography: string | null
  extra: unknown
  columns: Record<string, string>
  visit: Record<string, string>
}

interface CreditRow {
  item_translation_id: string
  role: string
  language_id: string
  name: string
  firstname: string | null
  lastname: string | null
  originalname: string | null
}

interface PictureItemRow {
  picture_id: string
  item_id: string
  display_order: number | null
  path: string
  alt_text: string | null
}

interface PictureTranslationRow {
  picture_id: string
  language_id: string
  caption: string | null
  extra: unknown
}

interface ItemTagRow {
  item_id: string
  tag_id: string
  category: string
  language_id: string
  description: string | null
  backward_compatibility: string
}

interface ItemDynastyRow {
  item_id: string
  dynasty_id: string
}

interface ItemGlossaryRow {
  item_id: string
  glossary_id: string
}

interface ItemArtistRow {
  item_id: string
  name: string
}

interface ItemMediaRow {
  item_id: string
  language_id: string | null
  type: string
  title: string
  description: string | null
  url: string
}

interface ItemItemLinkRow {
  source_id: string
  target_id: string
  target_type: string
  target_backward_compatibility: string | null
  target_project_id: string | null
  language_id: string | null
  justification: string | null
}

interface ItemGalleryRow {
  item_id: string
  collection_id: string
  collection_type: string
  backward_compatibility: string
  internal_name: string
  title: string | null
  extra: unknown
}

/**
 * `items.json` + `translations/items.<lang>.json`.
 *
 * Unlike the single-project exporters, the item universe here is the
 * exhibition's membership union, and the mix of native and borrowed records
 * in it — and the set of source projects contributing to it — is a property
 * of the curated collection, not of the exporter. Borrowed members can
 * outnumber native ones by a wide margin, or the reverse; either way the
 * source project printed on the sheet and the context that selects a
 * record's canonical translation are genuinely per-item here, not a
 * per-export constant with one exception.
 */
export class ItemExporter extends BaseExporter {
  getName(): string {
    return 'Items'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting items.json...')

    if (this.memberItemIds.length === 0) {
      await this.writeJson('items.json', [])
      this.logger.warning('items.json (0 items)')
      return { file: 'items.json', count: 0 }
    }

    const itemPh = this.placeholders(this.memberItemIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const items = await this.db.query<ItemRow>(
      `SELECT id, type, internal_name, backward_compatibility, parent_id,
              partner_id, country_id, project_id,
              owner_reference, mwnf_reference, start_date, end_date,
              display_order, latitude, longitude
       FROM items
       WHERE id IN (${itemPh})
       ORDER BY type, display_order, internal_name`,
      this.memberItemIds
    )

    // EPM is not just another project: legacy stores the SHORT description in
    // `objects.description2`, and the importer files that text as a translation
    // in the EPM context (planTranslations in object-transformer.ts). So the EPM
    // context row is the item's short description no matter which project owns
    // the item — including EPM-native items, whose only row is that one.
    const epmContextId = await this.resolveEpmContextId()

    const [
      translations,
      pictureItems,
      tagLinks,
      dynastyLinks,
      glossaryLinks,
      artistLinks,
      mediaRows,
      itemItemLinks,
      galleryLinks,
    ] = await Promise.all([
      this.db.query<ItemTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical (also fixes which row `rows[0]` picks below when an
        // item's own context is not among its translation rows).
        `SELECT it.id, it.item_id, it.language_id, it.context_id,
                it.name, it.alternate_name, it.description,
                it.type, it.holder, it.owner, it.initial_owner, it.dates,
                it.location, it.dimensions, it.place_of_production,
                it.method_for_datation, it.method_for_provenance,
                it.provenance, it.obtention, it.bibliography, it.extra,
                ${itemColumnFieldsSelect('it')}, ${visitInformationSelect('it', 'item_id')}
         FROM item_translations it
         WHERE it.item_id IN (${itemPh}) AND ${textShipped('it')}
         ORDER BY it.item_id, it.context_id`,
        this.memberItemIds
      ).then(rows => withTextColumns(rows as unknown as Record<string, unknown>[]) as unknown as ItemTranslationRow[]),
      this.db.query<PictureItemRow>(
        `SELECT pic.id AS picture_id, pic.parent_id AS item_id,
                pic.display_order, ii.path, ii.alt_text
         FROM items pic
         JOIN item_images ii ON ii.item_id = pic.id
         JOIN items parent ON parent.id = pic.parent_id
         WHERE pic.type = 'picture'
           -- A custom exhibition photo is the exhibition's picture, not one of the item's own.
           AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                           WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
           AND pic.parent_id IN (${itemPh})
           AND ${itemShipped('pic')}
         ORDER BY pic.parent_id, pic.display_order, pic.id`,
        this.memberItemIds
      ),
      this.db.query<ItemTagRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT it.item_id, t.id AS tag_id, t.category, t.language_id,
                t.description, t.backward_compatibility
         FROM item_tag it
         JOIN tags t ON t.id = it.tag_id
         WHERE it.item_id IN (${itemPh})
         ORDER BY it.item_id, t.category, t.description, t.id`,
        this.memberItemIds
      ),
      this.db.query<ItemDynastyRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT item_id, dynasty_id FROM item_dynasty WHERE item_id IN (${itemPh})
         ORDER BY item_id, dynasty_id`,
        this.memberItemIds
      ),
      this.db.query<ItemGlossaryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT DISTINCT it.item_id, gs.glossary_id
         FROM item_translation_spelling its
         JOIN item_translations it ON it.id = its.item_translation_id
         JOIN glossary_spellings gs ON gs.id = its.spelling_id
         WHERE it.item_id IN (${itemPh}) AND ${textShipped('it')}
         ORDER BY it.item_id, gs.glossary_id`,
        this.memberItemIds
      ),
      this.db.query<ItemArtistRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ai.item_id, a.name
         FROM artist_item ai
         JOIN artists a ON a.id = ai.artist_id
         WHERE ai.item_id IN (${itemPh})
         ORDER BY ai.item_id, a.name`,
        this.memberItemIds
      ),
      this.db.query<ItemMediaRow>(
        `SELECT linkable_id AS item_id, language_id, type, title, description, url
         FROM links
         WHERE linkable_type = 'item' AND type IN ('audio', 'video')
           AND linkable_id IN (${itemPh})
         ORDER BY linkable_id, display_order, id`,
        this.memberItemIds
      ),
      // Outgoing links only — the legacy model stores them directed, so reading
      // both directions and reversing would double the list. The target's own
      // identity is joined in because a related item is often OUTSIDE the
      // gallery and can then only be shipped as a reference (decision Q3).
      this.db.query<ItemItemLinkRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical — both the target order within `related_items` and the
        // language-key order within each target's `justifications`.
        `SELECT iil.source_id, iil.target_id, tgt.type AS target_type,
                tgt.backward_compatibility AS target_backward_compatibility,
                tgt.project_id AS target_project_id,
                iilt.language_id, iilt.description AS justification
         FROM item_item_links iil
         JOIN items tgt ON tgt.id = iil.target_id
         LEFT JOIN item_item_link_translations iilt ON iilt.item_item_link_id = iil.id
         WHERE iil.source_id IN (${itemPh})
           AND ${itemShipped('tgt')}
         ORDER BY iil.source_id, iil.target_id, iilt.language_id`,
        this.memberItemIds
      ),
      // "Also on display in" — the other thematic galleries and exhibitions that
      // feature this item. Legacy renders each as a link to that gallery's own
      // website; the package ships identity + metadata only (decision Q3).
      this.db.query<ItemGalleryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ci.item_id, c.id AS collection_id, c.type AS collection_type,
                c.backward_compatibility, c.internal_name, ct.title, c.extra
         FROM collection_item ci
         JOIN collections c ON c.id = ci.collection_id
         LEFT JOIN collection_translations ct
           ON ct.collection_id = c.id AND ct.language_id = 'eng'
         WHERE ci.item_id IN (${itemPh})
           -- The thematic galleries and exhibitions: the collections under the
           -- galleries root, or under the exhibitions root sharing its context
           -- (pass 6, as the dxa-gallery exporter reads them).
           AND c.type IN ('gallery', 'exhibition')
           AND c.parent_id IN (
             SELECT root.id FROM collections root
             WHERE root.purpose IN (?, ?)
               AND root.context_id IN (SELECT g.context_id FROM collections g WHERE g.purpose = ?)
           )
           -- Every placement on display (pass 6, as dxa-gallery's inventory-app#2908):
           -- no placement is told apart by an extra key.
         ORDER BY ci.item_id, c.id`,
        [...this.memberItemIds, GALLERIES_ROOT_PURPOSE, EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE]
      ),
    ])

    // Every person credited per translation row and role, in legacy's order.
    const creditRows = await this.db.query<CreditRow>(
      `SELECT ita.item_translation_id, ita.role, it.language_id,
              a.name, a.firstname, a.lastname, a.originalname
       FROM item_translation_author ita
       JOIN authors a ON a.id = ita.author_id
       JOIN item_translations it ON it.id = ita.item_translation_id
       WHERE it.item_id IN (${itemPh}) AND ${textShipped('it')}
       ORDER BY ita.item_translation_id, ita.role, ita.display_order, a.name`,
      this.memberItemIds
    )
    const credits = new Map<string, CreditName[]>()
    for (const row of creditRows) {
      const key = `${row.item_translation_id} ${row.role}`
      const bucket = credits.get(key)
      if (bucket) bucket.push(creditName(row))
      else credits.set(key, [creditName(row)])
    }
    // Sharing History's records: those of the projects its site is home to
    // (instances/sharinghistory.json's `project_ids`), not a legacy key prefix
    // (pass 6, as the dxa-gallery exporter reads them).
    const sharingHistoryProjects = new Set(
      [...this.context.homeSites.byProject].filter(([, slug]) => slug === 'sharinghistory').map(([id]) => id)
    )
    const sharingHistoryIds = new Set(
      items.filter(item => item.project_id !== null && sharingHistoryProjects.has(item.project_id)).map(item => item.id)
    )
    // The contexts each item has text in (see textContextOf).
    const contextsByItem = new Map<string, Set<string>>()
    for (const row of translations) {
      const bucket = contextsByItem.get(row.item_id) ?? new Set<string>()
      bucket.add(row.context_id)
      contextsByItem.set(row.item_id, bucket)
    }
    // Whole record per item (decision C): the one context every one of the
    // item's texts comes from, never fields or languages of two contexts.
    const textContextIds = this.context.textContextIds ?? []
    const textContextByItem = new Map<string, string>()
    for (const item of items) {
      const chosen = textContextOf(
        contextsByItem.get(item.id),
        this.exhibition.contextId,
        this.context.itemOwnContextIds.get(item.id) ?? null,
        textContextIds
      )
      if (!chosen) continue
      textContextByItem.set(item.id, chosen)
      if (textContextIds.includes(chosen)) {
        this.logger.info(`  text from an instance text context: ${item.id} ${item.internal_name} (context ${chosen})`)
      }
    }
    // dxa-api returns a Sharing History monument's credit columns in lower case
    // (`translationby`), which its client, reading `translationBy`, never finds:
    // the galleries print no column credit for those records.
    const noColumnCredits = new Set(
      items.filter(item => sharingHistoryIds.has(item.id) && item.type === 'monument').map(item => item.id)
    )

    const translationsByItemLang = new Map<string, ItemTranslationRow[]>()
    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      const key = `${row.item_id} ${code}`
      const bucket = translationsByItemLang.get(key)
      if (bucket) bucket.push(row)
      else translationsByItemLang.set(key, [row])
    }

    // Only the THG tags are facets. The mwnf3 keyword and material tags are not
    // read: the sheet prints the record's own columns (extra.keywords,
    // extra.materials), which the shared tags can't stand in for.
    const facetTagIds = new Map<string, string[]>()
    for (const row of tagLinks) {
      if (!row.backward_compatibility.includes('thg:tags:')) continue
      const bucket = facetTagIds.get(row.item_id)
      if (bucket) {
        if (!bucket.includes(row.tag_id)) bucket.push(row.tag_id)
      } else {
        facetTagIds.set(row.item_id, [row.tag_id])
      }
    }

    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    // item_id -> lang_code -> artist, for the Sharing History records.
    const sharingHistoryArtists = new Map<string, Map<string, string>>()
    for (const [key, rows] of translationsByItemLang) {
      const separator = key.indexOf(' ')
      const itemId = key.slice(0, separator)
      const code = key.slice(separator + 1)

      const chosenContext = textContextByItem.get(itemId)
      const ownRow = chosenContext ? rows.find(r => r.context_id === chosenContext) : undefined
      const epmRow = epmContextId ? rows.find(r => r.context_id === epmContextId) : undefined
      // No text of the item's own in this language, and no EPM short
      // description either: the language is not the item's (pass 6, nothing
      // filled from another context).
      if (!ownRow && !epmRow) continue

      // For an EPM-native item the own row IS the EPM row, and its text is the
      // short description — legacy shows an empty long description there.
      const ownIsEpm = epmRow !== undefined && epmRow === ownRow
      const shortDescription = epmRow ? epmRow.description : null
      const byLang = translationMap.get(itemId) ?? {}
      if (!ownRow) {
        // Only the EPM short description is the item's in this language: it
        // ships alone, without the EPM row's other texts (pass 6).
        byLang[code] = { short_description: shortDescription }
        translationMap.set(itemId, byLang)
        continue
      }
      const description = ownIsEpm ? null : ownRow.description

      // What the model still keeps in the text's `extra` (a binding
      // description, Sharing History's "Also known as"); every other text is
      // a column of its own, read under its model name (pass 6).
      const extra = ownRow.extra ? (parseJson<Record<string, string>>(ownRow.extra) ?? null) : null
      const columns = ownRow.columns
      const isSharingHistory = sharingHistoryIds.has(itemId)

      byLang[code] = {
        name: ownRow.name,
        // A Sharing History text's `alternate_name` column is its second name;
        // its "Also known as", which the sheet prints, stays in `extra`.
        alternate_name: isSharingHistory ? (extra?.['name2'] ?? null) : ownRow.alternate_name,
        description,
        short_description: shortDescription,
        type: ownRow.type,
        holder: ownRow.holder,
        owner: ownRow.owner,
        initial_owner: ownRow.initial_owner,
        dates: ownRow.dates,
        location: ownRow.location,
        // Its own key: the item sheet prints the location alone, the exhibition's
        // banner caption the location and the province.
        province: columns['region'] ?? null,
        dimensions: ownRow.dimensions,
        place_of_production: ownRow.place_of_production,
        method_for_datation: ownRow.method_for_datation,
        method_for_provenance: ownRow.method_for_provenance,
        provenance: ownRow.provenance,
        obtention: ownRow.obtention,
        bibliography: ownRow.bibliography,
        history: columns['history'] ?? null,
        patrons: columns['patrons'] ?? null,
        architects: columns['architects'] ?? null,
        workshop: columns['workshop'] ?? null,
        // The free-text Period / Dynasty line legacy prints on the sheet.
        dynasty: columns['dynasty'] ?? null,
        // The artist line as this language's sheet prints it. The record's
        // `artist_names` come from one language row and stand for none.
        artist: columns['artist'] ?? null,
        // The artist's life data, per language, as this sheet prints it after the artist line.
        artist_birthdate: columns['artist_birth_date'] ?? null,
        artist_birthplace: columns['artist_birth_place'] ?? null,
        artist_deathdate: columns['artist_death_date'] ?? null,
        artist_deathplace: columns['artist_death_place'] ?? null,
        // The artist's period of activity, per language, which the sheet
        // prints on a line of its own under the life data.
        period_activity: columns['artist_period_of_activity'] ?? null,
        // A monument's responsible institution as its row writes it, which
        // legacy's sheet prints in the holding museum's place.
        institution: ownRow.visit['institution'] ?? null,
        scriber: columns['scribe'] ?? null,
        binding_desc: extra?.['binding_desc'] ?? null,
        // The item's rights statement ("Copyright image: <institution>"), which
        // legacy shows below the sheet. Not to be confused with the picture
        // `copyright` read further down — different record, per-image credit.
        copyright: columns['image_rights'] ?? null,
        catalogue_holding_link: columns['catalogue_link'] ?? null,
        linkcatalogs: columns['catalogue_references'] ?? null,
        ...creditFields(
          ownRow.id,
          credits,
          noColumnCredits.has(itemId)
            ? null
            : asWrittenCredits(columns)
        ),
        // The Material(s) / Technique(s) line and the keywords as the record
        // writes them, which legacy prints: one entry each, so the language's
        // own spelling and separators ("؛" in Arabic) survive. The material and
        // keyword tags are shared across records.
        keywords: columns['keywords'] ? [columns['keywords']] : [],
        materials: columns['materials'] ? [columns['materials']] : [],
      }
      if (isSharingHistory) {
        Object.assign(byLang[code]!, sharingHistorySheet(columns))
        const artist = columns['artist']
        if (artist) {
          const byCode = sharingHistoryArtists.get(itemId) ?? new Map<string, string>()
          byCode.set(code, artist)
          sharingHistoryArtists.set(itemId, byCode)
        }
      }
      translationMap.set(itemId, byLang)
    }

    const byLang = new Map<string, Record<string, unknown>>()
    for (const [itemId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        const bucket = byLang.get(langCode) ?? {}
        bucket[itemId] = this.stripNulls(fields)
        byLang.set(langCode, bucket)
      }
    }
    await this.writeTranslationFiles('items', byLang)

    const imageMap = await this.buildImageMap(pictureItems, langCodeMap)

    const dynastyMap = groupBy(dynastyLinks, r => r.item_id, r => r.dynasty_id)
    const glossaryMap = groupBy(glossaryLinks, r => r.item_id, r => r.glossary_id)
    const artistMap = groupBy(artistLinks, r => r.item_id, r => r.name)

    const mediaMap = new Map<string, unknown[]>()
    for (const row of mediaRows) {
      const entry = {
        type: row.type,
        title: row.title,
        description: row.description,
        url: row.url,
        language: row.language_id ? (langCodeMap.get(row.language_id) ?? null) : null,
      }
      const bucket = mediaMap.get(row.item_id)
      if (bucket) bucket.push(entry)
      else mediaMap.set(row.item_id, [entry])
    }

    const relatedMap = this.buildRelatedMap(itemItemLinks, langCodeMap)
    await this.describeOutsideRelated(relatedMap, langCodeMap)
    await this.orderRelatedByName(relatedMap)
    // Each project's home site (V13, as the dxa-gallery packages): legacy's
    // sheet linked an item and an outside related item to the record in its
    // home database.
    const homes = homeSiteByProject(this.context.homeSites)
    const homeItemUrl = (projectId: string | null, itemId: string): string | null => {
      const home = projectId ? homes.get(projectId) : undefined
      return home && home !== this.siteKey ? siteItemUrl(home, itemId) : null
    }
    for (const entries of relatedMap.values()) {
      for (const entry of entries) entry.url = entry.in_package ? null : homeItemUrl(entry.project_id, entry.id)
    }
    // A draft gallery or exhibition (or one under a draft) is on no site: not listed (M17 B3).
    const draftCollections = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))
    const galleryMap = this.buildGalleryMap(galleryLinks.filter(row => !draftCollections.has(row.collection_id)))
    const exhibitionMap = await buildExhibitionReferences(
      this.db,
      this.memberItemIds,
      this.context.exhibitionSites,
      langCodeMap,
      count => this.placeholders(count)
    )

    const detailMap = await this.buildDetailMap(langCodeMap)
    const sortKeys = await this.buildSortKeys(items)
    const noticeProjects = new Set(this.context.noticeProjectIds ?? [])

    const output = items.map(item => ({
      id: item.id,
      type: item.type,
      internal_name: item.internal_name,
      backward_compatibility: item.backward_compatibility,
      project_id: item.project_id,
      partner_id: item.partner_id,
      country_id: item.country_id,
      owner_reference: item.owner_reference,
      mwnf_reference: item.mwnf_reference,
      start_date: item.start_date,
      end_date: item.end_date,
      latitude: item.latitude !== null ? parseFloat(item.latitude) : null,
      longitude: item.longitude !== null ? parseFloat(item.longitude) : null,
      images: imageMap.get(item.id) ?? [],
      tag_ids: facetTagIds.get(item.id) ?? [],
      dynasty_ids: dynastyMap.get(item.id) ?? [],
      glossary_ids: glossaryMap.get(item.id) ?? [],
      artist_names: artistMap.get(item.id) ?? sharingHistoryArtistNames(sharingHistoryArtists.get(item.id)),
      // Pass 6: the artist line per language (the record's artist entities in
      // every language its text has, a Sharing History record's own spelling
      // in each); `artist_names` stays beside it.
      artist_names_by_language: artistNamesByLanguage(
        artistMap.get(item.id),
        sharingHistoryArtists.get(item.id),
        Object.keys(translationMap.get(item.id) ?? {})
      ),
      media: mediaMap.get(item.id) ?? [],
      related_items: relatedMap.get(item.id) ?? [],
      gallery_references: galleryMap.get(item.id) ?? [],
      exhibition_references: exhibitionMap.get(item.id) ?? [],
      // A monument's details (as the dxa-gallery packages, pass 1).
      details: detailMap.get(item.id) ?? [],
      // The exhibition's default order as a rank from 0 (pass 6, the
      // dxa-gallery packages' field; see buildSortKeys).
      sort_key: sortKeys.get(item.id) ?? 0,
      // Legacy's notice under the sheet, for the instance's notice projects
      // (`notice_project_ids`); false when the file names none.
      notice: item.project_id !== null && noticeProjects.has(item.project_id),
      // The item's page on its project's home site; null when this site is
      // that home or the project has none.
      source_url: homeItemUrl(item.project_id, item.id),
      languages: Object.keys(translationMap.get(item.id) ?? {}).sort(),
    }))

    await this.writeJson('items.json', output)
    this.logger.success(`items.json (${output.length} items, ${byLang.size} languages)`)

    return { file: 'items.json', count: output.length }
  }

  /**
   * The exhibition's default order (V3) as a rank from 0, as the dxa-gallery
   * packages ship `sort_key`: English country name, English partner name,
   * then — where the dxa-gallery exporter still breaks ties by the legacy
   * key — the member's placement Display order in the exhibition collection,
   * its internal name and its id (pass 6: no legacy key).
   */
  private async buildSortKeys(items: ItemRow[]): Promise<Map<string, number>> {
    const present = (ids: (string | null)[]): string[] =>
      [...new Set(ids.filter((id): id is string => id !== null))].sort()
    const englishNames = async (table: string, column: string, ids: string[]): Promise<Map<string, string>> => {
      const names = new Map<string, string>()
      if (ids.length === 0) return names
      const rows = await this.db.query<{ id: string; name: string | null }>(
        `SELECT ${column} AS id, name FROM ${table}
         WHERE language_id = 'eng' AND ${column} IN (${this.placeholders(ids.length)})
         ORDER BY ${column}, name`,
        ids
      )
      for (const row of rows) if (row.name && !names.has(row.id)) names.set(row.id, row.name)
      return names
    }
    const [countryNames, partnerNames, placements] = await Promise.all([
      englishNames('country_translations', 'country_id', present(items.map(item => item.country_id))),
      englishNames('partner_translations', 'partner_id', present(items.map(item => item.partner_id))),
      this.db.query<{ item_id: string; display_order: number | null }>(
        `SELECT item_id, MIN(display_order) AS display_order FROM collection_item
         WHERE collection_id = ? GROUP BY item_id ORDER BY item_id`,
        [this.exhibition.id]
      ),
    ])
    const placementOrder = new Map(placements.map(row => [row.item_id, row.display_order]))
    return rankItems(items, countryNames, partnerNames, placementOrder)
  }

  /**
   * A member's details, each with its name per language (the detail's own
   * Project's context first) and its display order, as the dxa-gallery
   * packages ship `details`.
   */
  private async buildDetailMap(langCodeMap: Map<string, string>): Promise<Map<string, DetailEntry[]>> {
    const result = new Map<string, DetailEntry[]>()
    const ph = this.placeholders(this.memberItemIds.length)
    const rows = await this.db.query<{
      id: string
      parent_id: string
      internal_name: string
      display_order: number | null
      language_id: string | null
      name: string | null
    }>(
      // Sorted so two exports of one database are byte-identical, and so the
      // detail's own project's context row comes first in each language.
      `SELECT d.id, d.parent_id, d.internal_name, d.display_order, it.language_id, it.name
       FROM items d
       LEFT JOIN projects p ON p.id = d.project_id
       LEFT JOIN item_translations it ON it.item_id = d.id AND ${textShipped('it')}
       WHERE d.type = 'detail'
         AND d.parent_id IN (${ph})
         AND ${itemShipped('d')}
       ORDER BY d.parent_id, d.display_order, d.id, it.language_id,
                CASE WHEN it.context_id = p.context_id THEN 0 ELSE 1 END, it.context_id`,
      this.memberItemIds
    )
    const byId = new Map<string, DetailEntry>()
    for (const row of rows) {
      let entry = byId.get(row.id)
      if (!entry) {
        entry = { id: row.id, internal_name: row.internal_name, display_order: row.display_order, names: {} }
        byId.set(row.id, entry)
        const bucket = result.get(row.parent_id)
        if (bucket) bucket.push(entry)
        else result.set(row.parent_id, [entry])
      }
      const code = row.language_id ? langCodeMap.get(row.language_id) : undefined
      if (code && row.name && !(code in entry.names)) entry.names[code] = row.name
    }
    return result
  }

  /**
   * A sheet's related items by name (the galleries' rule M3): the related
   * item's English name (its own project's context first), then its id; an
   * item with no English name after the named ones.
   */
  private async orderRelatedByName(relatedMap: Map<string, RelatedEntry[]>): Promise<void> {
    const ids = [...new Set([...relatedMap.values()].flat().map(entry => entry.id))].sort()
    if (ids.length === 0) return
    const rows = await this.db.query<{ item_id: string; name: string | null }>(
      `SELECT it.item_id, it.name
       FROM item_translations it
       JOIN items i ON i.id = it.item_id
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE it.item_id IN (${this.placeholders(ids.length)}) AND it.language_id = 'eng' AND ${textShipped('it')}
       ORDER BY it.item_id, CASE WHEN it.context_id = p.context_id THEN 0 ELSE 1 END, it.context_id`,
      ids
    )
    const names = new Map<string, string>()
    for (const row of rows) if (row.name && !names.has(row.item_id)) names.set(row.item_id, row.name)
    for (const entries of relatedMap.values()) entries.sort(byName(names))
  }

  private async resolveEpmContextId(): Promise<string | null> {
    const rows = await this.db.query<{ id: string }>(
      `SELECT id FROM contexts WHERE backward_compatibility = ?`,
      ['mwnf3:projects:EPM']
    )
    return rows[0]?.id ?? null
  }

  private async buildImageMap(
    pictureItems: PictureItemRow[],
    langCodeMap: Map<string, string>
  ): Promise<Map<string, unknown[]>> {
    const imageMap = new Map<string, unknown[]>()
    if (pictureItems.length === 0) return imageMap

    const pictureIds = [...new Set(pictureItems.map(p => p.picture_id))]
    const pictureTranslations = await this.db.query<PictureTranslationRow>(
      // Row order is unspecified; sorted so the `captions` key order below is
      // byte-identical across two exports of one database. The photographer and
      // credit: the shared pictureCredits (the image's, no legacy key read).
      `SELECT item_id AS picture_id, language_id, description AS caption, extra, ${pictureCreditsSelect('item_translations')}
       FROM item_translations
       WHERE item_id IN (${this.placeholders(pictureIds.length)}) AND ${textShipped('item_translations')}
       ORDER BY picture_id, language_id`,
      pictureIds
    )

    const byPicture = new Map<
      string,
      Record<string, { caption: string | null; photographer: string | null; copyright: string | null }>
    >()
    for (const row of pictureTranslations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      const { photographer, copyright } = pictureCredits(row as unknown as Record<string, unknown>)
      const bucket = byPicture.get(row.picture_id) ?? {}
      bucket[code] = { caption: row.caption, photographer, copyright }
      byPicture.set(row.picture_id, bucket)
    }

    for (const picture of pictureItems) {
      const perLanguage = byPicture.get(picture.picture_id) ?? {}
      // Legacy keeps a picture's credits per language, like its caption, and prints only the
      // page language's. The flat photographer/copyright stay for the viewers that don't read
      // the per-language maps yet: the English ones only, never another language's (pass 6).
      const english = perLanguage['en']

      const captions: Record<string, string> = {}
      const photographers: Record<string, string> = {}
      const copyrights: Record<string, string> = {}
      for (const [language, fields] of Object.entries(perLanguage)) {
        if (fields.caption) captions[language] = fields.caption
        if (fields.photographer) photographers[language] = fields.photographer
        if (fields.copyright) copyrights[language] = fields.copyright
      }

      const entry = {
        url: this.imageUrl(picture.path),
        display_order: picture.display_order,
        alt_text: picture.alt_text,
        // The languages the picture has a row in, empty or not: legacy lists
        // a picture on a page only where it has one.
        languages: Object.keys(perLanguage).sort(),
        captions,
        photographers,
        copyrights,
        photographer: english?.photographer ?? null,
        copyright: english?.copyright ?? null,
      }
      const bucket = imageMap.get(picture.item_id)
      if (bucket) bucket.push(entry)
      else imageMap.set(picture.item_id, [entry])
    }

    return imageMap
  }

  /**
   * Related items, kept whole.
   *
   * A gallery's members are borrowed, so plenty of their legacy relations point
   * at items outside the gallery. Dropping those would silently lose content the
   * legacy sheet shows, so every link is exported with `in_package` saying
   * whether the viewer can link to it locally; the rest carry the identity a
   * resolver will need later (decision Q3).
   */
  private buildRelatedMap(
    links: ItemItemLinkRow[],
    langCodeMap: Map<string, string>
  ): Map<string, RelatedEntry[]> {
    const memberIds = new Set(this.memberItemIds)
    const bySource = new Map<string, Map<string, RelatedEntry>>()

    for (const link of links) {
      let byTarget = bySource.get(link.source_id)
      if (!byTarget) {
        byTarget = new Map()
        bySource.set(link.source_id, byTarget)
      }

      let entry = byTarget.get(link.target_id)
      if (!entry) {
        entry = {
          id: link.target_id,
          // Legacy drew a sheet's related objects and its related monuments
          // apart; the type lets the viewer do the same.
          type: link.target_type,
          backward_compatibility: link.target_backward_compatibility,
          project_id: link.target_project_id,
          in_package: memberIds.has(link.target_id),
          justifications: {},
        }
        byTarget.set(link.target_id, entry)
      }

      const code = link.language_id ? langCodeMap.get(link.language_id) : undefined
      if (code && link.justification) entry.justifications[code] = link.justification
    }

    // Ordered by name afterwards (orderRelatedByName); by id until then.
    const result = new Map<string, RelatedEntry[]>()
    for (const [sourceId, byTarget] of bySource) {
      result.set(sourceId, [...byTarget.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
    }
    return result
  }

  /**
   * What legacy's Related Objects showed of a related item outside the
   * exhibition: its name in each language (its own project's context first),
   * its country and its first picture. The package carries no record of it,
   * so the entry carries them itself (as the dxa-gallery exporter does).
   */
  private async describeOutsideRelated(
    relatedMap: Map<string, RelatedEntry[]>,
    langCodeMap: Map<string, string>
  ): Promise<void> {
    const outside = new Map<string, RelatedEntry[]>()
    for (const entries of relatedMap.values()) {
      for (const entry of entries) {
        if (entry.in_package) continue
        const bucket = outside.get(entry.id)
        if (bucket) bucket.push(entry)
        else outside.set(entry.id, [entry])
      }
    }
    if (outside.size === 0) return

    const ids = [...outside.keys()].sort()
    const ph = this.placeholders(ids.length)
    const [names, targets, pictures] = await Promise.all([
      this.db.query<{ item_id: string; language_id: string; name: string | null; own: number }>(
        // Sorted so two exports of one database are byte-identical, and so the
        // own project's context row comes first in each language.
        `SELECT it.item_id, it.language_id, it.name,
                CASE WHEN it.context_id = p.context_id THEN 1 ELSE 0 END AS own
         FROM item_translations it
         JOIN items i ON i.id = it.item_id
         LEFT JOIN projects p ON p.id = i.project_id
         WHERE it.item_id IN (${ph}) AND ${textShipped('it')}
         ORDER BY it.item_id, it.language_id, own DESC, it.context_id`,
        ids
      ),
      this.db.query<{ id: string; country_id: string | null }>(
        `SELECT id, country_id FROM items WHERE id IN (${ph}) ORDER BY id`,
        ids
      ),
      this.db.query<{ item_id: string; path: string }>(
        `SELECT pic.parent_id AS item_id, ii.path
         FROM items pic
         JOIN item_images ii ON ii.item_id = pic.id
         JOIN items parent ON parent.id = pic.parent_id
         WHERE pic.type = 'picture'
           AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                           WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
           AND pic.parent_id IN (${ph})
           AND ${itemShipped('pic')}
         ORDER BY pic.parent_id, pic.display_order, pic.id`,
        ids
      ),
    ])

    const nameMap = new Map<string, Record<string, string>>()
    for (const row of names) {
      const code = langCodeMap.get(row.language_id)
      if (!code || !row.name) continue
      const byLanguage = nameMap.get(row.item_id) ?? {}
      if (!(code in byLanguage)) byLanguage[code] = row.name
      nameMap.set(row.item_id, byLanguage)
    }
    const countryMap = new Map(targets.map(row => [row.id, row.country_id]))
    const pictureMap = new Map<string, string>()
    for (const row of pictures) {
      if (!pictureMap.has(row.item_id)) pictureMap.set(row.item_id, this.imageUrl(row.path))
    }

    for (const [id, entries] of outside) {
      for (const entry of entries) {
        entry.names = nameMap.get(id) ?? {}
        entry.country_id = countryMap.get(id) ?? null
        entry.image = pictureMap.get(id) ?? null
      }
    }
  }

  /**
   * The other thematic galleries/exhibitions featuring an item, as references.
   * This exhibition itself is left out (the dxa-gallery packages list their
   * own gallery; the exhibitions' sheet never did).
   */
  private buildGalleryMap(rows: ItemGalleryRow[]): Map<string, unknown[]> {
    const result = new Map<string, unknown[]>()
    for (const row of rows) {
      if (row.collection_id === this.exhibition.id) continue
      const anchor =
        parseJson<{ thg_gallery?: Record<string, unknown> }>(withSiteCollectionExtra(row.extra, row.collection_id))
          ?.thg_gallery ?? {}
      // Only a gallery or exhibition that has a website of its own is listed:
      // a link to one that has none (e.g. Carpets' "Doubts") leads nowhere.
      // Legacy's live/hidden status is the old sites' runtime state, which the
      // inventory doesn't keep for this.
      if (!this.context.siteCollectionIds.has(row.collection_id)) continue
      const site = this.context.homeSites.bySiteCollection.get(row.collection_id) ?? null
      const entry = {
        id: row.collection_id,
        backward_compatibility: row.backward_compatibility,
        kind: row.collection_type,
        slug: (anchor['slug'] as string | undefined) ?? null,
        legacy_host: (anchor['host'] as string | undefined) ?? null,
        // The English title; never the internal name in its place (pass 6).
        name: row.title ?? null,
        // The website's own slug, its home page and the item's page there,
        // ready to link (as the dxa-gallery packages, pass 1).
        site,
        url: siteHomeUrl(site),
        item_url: siteItemUrl(site, row.item_id),
      }
      const bucket = result.get(row.item_id)
      if (bucket) bucket.push(entry)
      else result.set(row.item_id, [entry])
    }
    return result
  }
}

interface RelatedEntry {
  id: string
  type: string
  backward_compatibility: string | null
  project_id: string | null
  in_package: boolean
  justifications: Record<string, string>
  /** Outside the exhibition only: its name by language, country and first picture. */
  names?: Record<string, string>
  country_id?: string | null
  image?: string | null
  /** An outside item's page on its home site; null when in the package. */
  url?: string | null
}

interface DetailEntry {
  id: string
  internal_name: string
  display_order: number | null
  /** The detail's name by language code. */
  names: Record<string, string>
}

/**
 * The one context an item's text comes from (pass 6, decision C: the whole
 * record per item): the first of the exhibition's context, the item's
 * project's context, then the instance's `text_context_ids` in order, that
 * holds any text of the item. An item with no project takes, in its project's
 * place, the one context it has text in (none when it has several). Undefined
 * when none of them holds a text: the item's languages are then only its EPM
 * short descriptions, if any. Never fields or languages of two contexts.
 */
export function textContextOf(
  itemContexts: ReadonlySet<string> | undefined,
  exhibitionContextId: string | null,
  ownContextId: string | null,
  textContextIds: readonly string[]
): string | undefined {
  if (!itemContexts || itemContexts.size === 0) return undefined
  const single = !ownContextId && itemContexts.size === 1 ? [...itemContexts][0]! : null
  const candidates = [exhibitionContextId, ownContextId ?? single, ...textContextIds]
  return candidates.find((id): id is string => id !== null && itemContexts.has(id))
}

/**
 * The members ranked for `sort_key`: English country name, English partner
 * name (English collation, case and accents aside), placement Display order
 * (none last), internal name, id.
 */
export function rankItems(
  items: { id: string; internal_name: string; country_id: string | null; partner_id: string | null }[],
  countryNames: ReadonlyMap<string, string>,
  partnerNames: ReadonlyMap<string, string>,
  placementOrder: ReadonlyMap<string, number | null>
): Map<string, number> {
  const collator = new Intl.Collator('en', { sensitivity: 'base' })
  const nameOf = (names: ReadonlyMap<string, string>, id: string | null): string => (id ? names.get(id) : undefined) ?? ''
  const plain = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
  const ranked = [...items].sort(
    (a, b) =>
      collator.compare(nameOf(countryNames, a.country_id), nameOf(countryNames, b.country_id)) ||
      collator.compare(nameOf(partnerNames, a.partner_id), nameOf(partnerNames, b.partner_id)) ||
      (placementOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (placementOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
      plain(a.internal_name, b.internal_name) ||
      plain(a.id, b.id)
  )
  return new Map(ranked.map((item, rank) => [item.id, rank]))
}

/**
 * Related items by name (the galleries' rule M3): English name in English
 * collation, then id; an item with no English name after the named ones.
 */
export function byName(names: ReadonlyMap<string, string>) {
  const collator = new Intl.Collator('en', { sensitivity: 'base' })
  return (a: { id: string }, b: { id: string }): number => {
    const x = names.get(a.id)
    const y = names.get(b.id)
    if (x === undefined || y === undefined) {
      if (x !== y) return x === undefined ? 1 : -1
    } else {
      const d = collator.compare(x, y)
      if (d !== 0) return d
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  }
}

/**
 * The item-level artist of a Sharing History record, which the sheets print
 * from `artist_names`: the English one, as the importer takes an mwnf3
 * object's artist entity from one translation. No other language's spelling
 * stands in for a missing English one (pass 6); each language's own stays on
 * its translation as `artist` and in `artist_names_by_language`.
 */
export function sharingHistoryArtistNames(byCode: Map<string, string> | undefined): string[] {
  const english = byCode?.get('en')
  return english ? [english] : []
}

/**
 * The artist line per language: a Sharing History record's own spelling in
 * each language that has one; else the record's artist entities (names, not
 * texts) in every language its text has. Empty when it has neither.
 */
export function artistNamesByLanguage(
  entityNames: string[] | undefined,
  sharingHistory: Map<string, string> | undefined,
  languages: string[]
): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (sharingHistory && sharingHistory.size > 0) {
    for (const code of [...sharingHistory.keys()].sort()) out[code] = [sharingHistory.get(code)!]
    return out
  }
  if (!entityNames || entityNames.length === 0) return out
  for (const code of [...languages].sort()) out[code] = [...entityNames]
  return out
}

function groupBy<T, V>(rows: T[], key: (row: T) => string, value: (row: T) => V): Map<string, V[]> {
  const result = new Map<string, V[]>()
  for (const row of rows) {
    const k = key(row)
    const bucket = result.get(k)
    if (bucket) bucket.push(value(row))
    else result.set(k, [value(row)])
  }
  return result
}


/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
function parseJson<T>(raw: unknown): T | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw as T
  try {
    return JSON.parse(raw as string) as T
  } catch {
    return null
  }
}
