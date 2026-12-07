import type { ExportResult } from '../core/types.js'
import { languageKeyer, rekeyIfMap } from '../core/language-keys.js'
import { BaseExporter } from './base-exporter.js'
import { visitInformationSelect, withVisitInformation } from '../../../shared/visit-information.mjs'
import { orderRelatedLinks } from '../../../shared/related-order.mjs'
import { exhibitionSiteCollectionIds } from '../core/site.js'
import { itemIdShipped, itemShipped, loadDraftCollectionIds, loadDraftItemIds, textShipped } from '../../../shared/drafts.mjs'
import { ownLinkContext } from '../../../shared/link-context.mjs'

/**
 * The item texts' own columns, shipped under their own names (pass 3: no
 * column goes back under a legacy key in `extra` first).
 */
export const ITEM_TEXT_COLUMNS = [
  'short_description', 'original_name', 'archival_reference', 'holder_original_name', 'external_notice', 'region',
  'catalogue_references', 'materials', 'dynasty', 'history', 'keywords', 'artist', 'artist_period_of_activity',
  'artist_birth_date', 'artist_birth_place', 'artist_death_date', 'artist_death_place', 'workshop', 'scribe',
  'patrons', 'architects', 'notice', 'external_sources',
] as const

/**
 * The names viewer-core's shared record sheet still reads for some of those
 * columns, for every site family: shipped beside the model name until it reads
 * the model's (`second_name` is Sharing History's other name, the text's
 * `alternate_name`).
 */
export const SHARED_VIEWER_NAMES: Record<string, string> = {
  artist_birthdate: 'artist_birth_date',
  artist_birthplace: 'artist_birth_place',
  artist_deathdate: 'artist_death_date',
  artist_deathplace: 'artist_death_place',
  period_activity: 'artist_period_of_activity',
  scriber: 'scribe',
  second_name: 'alternate_name',
}

/**
 * The keys that live only in a text's `extra` (no column holds them): the
 * only ones the package copies from it.
 */
export const EXTRA_TEXT_KEYS = ['structured_bibliography', 'country_id_present_days', 'monument_contact', 'responsible_institution_org', 'copyright'] as const

/** The item texts' `extra` keys whose value is keyed by language. */
const LANGUAGE_KEYED_EXTRA = new Set(['structured_bibliography', 'disabled_structured_bibliography'])

// Every person credited in one role on a translation row, in order, as legacy
// prints them: joined with ", ". On an Arabic row legacy's sheet prints only the
// Arabic spelling (authors.originalname), and nothing for a person who has none,
// so neither does this. Nothing else: the sheet prints the credit table only,
// never the record's own credit columns (extra.credits_as_written, which the
// galleries print).
function creditList(role: string): string {
  return `IF(EXISTS (SELECT 1 FROM item_translation_author ita
                     WHERE ita.item_translation_id = it.id AND ita.role = '${role}'),
            (SELECT GROUP_CONCAT(
                IF(it.language_id = 'ara', NULLIF(a.originalname, ''), a.name)
                ORDER BY ita.display_order, a.name SEPARATOR ', ')
              FROM item_translation_author ita
              JOIN authors a ON a.id = ita.author_id
              WHERE ita.item_translation_id = it.id AND ita.role = '${role}'),
            NULL)`
}
interface ItemRow {
  id: string
  type: string
  internal_name: string
  backward_compatibility: string | null
  parent_id: string | null
  partner_id: string | null
  country_id: string | null
  collection_id: string | null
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
  item_id: string
  language_id: string
  context_id: string
  name: string
  alternate_name: string | null
  image_rights?: string | null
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
  /** Sharing History's display status, `extra.sh_display_status` ('N' = illustration only). */
  sh_display_status: string | null
  /** The text's own columns (ITEM_TEXT_COLUMNS). */
  [column: string]: unknown
  author_name: string | null
  copy_editor_name: string | null
  translator_name: string | null
  translation_copy_editor_name: string | null
}

interface PictureItemRow {
  picture_id: string
  item_id: string // parent_id
  display_order: number | null
  path: string
  alt_text: string | null
}

interface PictureTranslationRow {
  picture_id: string
  language_id: string
  caption: string | null // description field on picture item translations
}

/** A picture's image (its first, as the sheets show one) and the credits it holds. */
export interface PictureImageRow {
  picture_id: string
  image_id: string
  photographer: string | null
  credit: string | null
  copyright: string | null
}

/** The image's own credits in one language (`image_translations`). */
export interface ImageTranslationRow {
  image_id: string
  language_id: string
  photographer: string | null
  copyright: string | null
}

interface ItemDynastyRow {
  item_id: string
  dynasty_id: string
}

interface ItemItemLinkRow {
  source_id: string
  target_id: string
  display_order: number
  target_internal_name: string | null
  language_id: string
  justification: string | null
}

interface ItemTagRow {
  item_id: string
  tag: string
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

interface ItemThgGalleryRow {
  item_id: string
  collection_id: string
  name: string | null
  internal_name: string
}

/**
 * Whether any of an item's translation rows — across every context it
 * carries, not just its "own" one — has Sharing History's display status 'N'
 * (`extra.sh_display_status`, "illustration only").
 *
 * The flag is a Sharing History concept and always lives on the item's SH
 * context row specifically. An item's "own" context (used elsewhere for
 * content fields) is resolved from its own `project_id`, which for an item
 * also imported directly under a different project points at that other
 * context instead — checking only the "own" row there misses the flag
 * entirely and wrongly treats an HB/HCR-only item as fully public.
 * Exported for unit tests.
 */
export function isHbHcrOnly(rows: Pick<ItemTranslationRow, 'sh_display_status'>[]): boolean {
  return rows.some(r => r.sh_display_status === 'N')
}

/**
 * Each picture's credits per language, as its sheet prints them: where the
 * image has its own credit in some language (`image_translations`), each
 * language gets its own, and a language left empty stays empty; otherwise
 * every language gets the image's (`item_images.photographer`; `credit`, else
 * `copyright` without the "© " the importer added for the burn).
 */
export function pictureCredits(
  image: PictureImageRow | undefined,
  translations: ImageTranslationRow[],
  languageId: string
): { photographer: string | null; copyright: string | null } {
  if (!image) return { photographer: null, copyright: null }
  const own = translations.find(t => t.language_id === languageId)
  const perLanguage = (field: 'photographer' | 'copyright') => translations.some(t => t[field] !== null)
  const text = (value: string | null) => (value !== null && value !== '' ? value : null)
  const imageCopyright = text(image.credit) ?? withoutCopyrightMark(text(image.copyright))
  return {
    photographer: perLanguage('photographer') ? (own?.photographer ?? null) : text(image.photographer),
    copyright: perLanguage('copyright') ? (own?.copyright ?? null) : imageCopyright,
  }
}

function withoutCopyrightMark(copyright: string | null): string | null {
  if (copyright === null) return null
  return copyright.startsWith('© ') ? copyright.slice(2) : copyright
}

export class ItemExporter extends BaseExporter {
  getName(): string {
    return 'Items'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting items.json...')

    const ph = this.placeholders(this.projectIds.length)

    // Exclude 'picture' child items — those are exported as images on their parent.
    // A mini-site's package holds the items its pages place only, with their parents.
    const scope = this.context.scope
    // Drafts are dropped here, not in SQL: the query's order has ties, and a
    // different plan would reorder items.json (M17 B3).
    const draftItemIds = await loadDraftItemIds((sql, params) => this.db.query(sql, params))
    const items = (await this.db.query<ItemRow>(
      `SELECT id, type, internal_name, backward_compatibility,
                    CASE WHEN ${itemIdShipped('items.parent_id', 'dr_parent')} THEN items.parent_id END AS parent_id,
              partner_id, country_id, collection_id, project_id,
              owner_reference, mwnf_reference, start_date, end_date,
              display_order, latitude, longitude
       FROM items
       WHERE ${scope ? `id IN (${this.placeholders(Math.max(scope.itemIds.length, 1))})` : `project_id IN (${ph})`}
         AND type IN ('object', 'monument', 'detail')
       ORDER BY type, display_order, internal_name`,
      scope ? (scope.itemIds.length > 0 ? scope.itemIds : ['']) : this.projectIds
    )).filter(i => !draftItemIds.has(i.id))

    if (items.length === 0) {
      await this.writeJson('items.json', [])
      this.logger.warning('items.json (0 items)')
      return { file: 'items.json', count: 0 }
    }

    const itemIds = items.map(i => i.id)
    const itemPh = this.placeholders(itemIds.length)
    const langCodeMap = await this.buildLangCodeMap()
    const languageKey = languageKeyer(langCodeMap)

    const contextIds = this.context.contextIds
    const contextPh = this.placeholders(contextIds.length)
    // The links that are Sharing History's own (the link-context rule, N10).
    const linkContext = ownLinkContext('iil.context_id', contextIds)

    // Each item's "own" context — resolved via its project's context_id.
    // An item can have item_translations rows in more than one context (e.g. a
    // monument cross-cataloged under both ISL and EPM projects gets one row
    // per context, by design — contexts are additive, not overlapping
    // duplicates). Used below to know which row is the item's primary
    // translation vs. a secondary one (the own row supplies every field).
    const itemProjectIds = [...new Set(items.map(i => i.project_id).filter((p): p is string => !!p))]
    const itemOwnContext = new Map<string, string>()
    if (itemProjectIds.length > 0) {
      const projectRows = await this.db.query<{ id: string; context_id: string | null }>(
        `SELECT id, context_id FROM projects WHERE id IN (${this.placeholders(itemProjectIds.length)})`,
        itemProjectIds
      )
      const projectContextMap = new Map(
        projectRows.filter(p => p.context_id).map(p => [p.id, p.context_id as string])
      )
      for (const item of items) {
        const ctx = item.project_id ? projectContextMap.get(item.project_id) : undefined
        if (ctx) itemOwnContext.set(item.id, ctx)
      }
    }

    // ── 1. Content translations (name, description, …) ──────────────────────
    // Filter by context_id so that explore-context translations (which may have
    // extra=null) do not overwrite the canonical project translations.
    const translations = await this.db.query<ItemTranslationRow>(
      // Row order is unspecified; sorted so two exports of one database are
      // byte-identical (also fixes which row `rows[0]` picks below when an
      // item's own context is not among its translation rows).
      `SELECT it.item_id, it.language_id, it.context_id,
              it.name, it.alternate_name, it.description,
              it.type, it.holder, it.owner, it.initial_owner, it.dates,
              it.location, it.dimensions, it.place_of_production,
              it.method_for_datation, it.method_for_provenance,
              it.provenance, it.obtention, it.bibliography, it.extra,
              ${ITEM_TEXT_COLUMNS.map(column => `it.${column}`).join(', ')}, it.image_rights,
              ${visitInformationSelect('it', 'item_id')},
              JSON_UNQUOTE(JSON_EXTRACT(it.extra, '$.sh_display_status')) AS sh_display_status,
              ${creditList('author')} AS author_name,
              ${creditList('text_copy_editor')} AS copy_editor_name,
              ${creditList('translator')} AS translator_name,
              ${creditList('translation_copy_editor')} AS translation_copy_editor_name
       FROM item_translations it
       WHERE it.item_id IN (${itemPh})
         AND it.context_id IN (${contextPh})
         AND ${textShipped('it')}
       ORDER BY it.item_id, it.context_id`,
      [...itemIds, ...contextIds]
    )

    // ── 2. Images via picture child items ────────────────────────────────────
    // Each image is a child item of type 'picture'. It carries:
    //   - items.display_order  → position in the gallery
    //   - item_images.path     → the file path
    //   - item_translations.description (caption, per language)
    //   - item_images / image_translations: photographer and credit
    const pictureItems = await this.db.query<PictureItemRow>(
      `SELECT pic.id AS picture_id, pic.parent_id AS item_id,
              pic.display_order, ii.path, ii.alt_text
       FROM items pic
       JOIN item_images ii ON ii.item_id = pic.id
       WHERE pic.type = 'picture'
         -- A custom exhibition photo is the exhibition's picture, not one of the item's own.
         AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                         WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
         AND pic.parent_id IN (${itemPh})
         AND ${itemShipped('pic')}
       -- Legacy's sheet lists a monument's pictures, then its plans (class.item.inc.php), each by
       -- number; a plan and a picture can share a number, so the plan tag orders them, and the
       -- ids only break what is left.
       ORDER BY pic.parent_id,
         EXISTS (SELECT 1 FROM item_tag pt JOIN tags ptt ON ptt.id = pt.tag_id
                 WHERE pt.item_id = pic.id AND ptt.category = 'image-type' AND ptt.internal_name = 'plan'),
         pic.display_order, pic.id`,
      itemIds
    )

    let pictureTranslations: PictureTranslationRow[] = []
    const pictureImages = new Map<string, PictureImageRow>()
    const imageTranslations = new Map<string, ImageTranslationRow[]>()
    if (pictureItems.length > 0) {
      const pictureIds = [...new Set(pictureItems.map(p => p.picture_id))]
      const picturePh = this.placeholders(pictureIds.length)
      const [texts, images] = await Promise.all([
        this.db.query<PictureTranslationRow>(
          // Row order is unspecified; sorted so the `captions` key order below is
          // byte-identical across two exports of one database.
          `SELECT item_id AS picture_id, language_id, description AS caption
           FROM item_translations
           WHERE item_id IN (${picturePh}) AND ${textShipped('item_translations')}
           ORDER BY picture_id, language_id`,
          pictureIds
        ),
        // The credits are the picture's first image's.
        this.db.query<PictureImageRow>(
          `SELECT item_id AS picture_id, id AS image_id, photographer, credit, copyright
           FROM item_images
           WHERE item_id IN (${picturePh})
           ORDER BY item_id, display_order, id`,
          pictureIds
        ),
      ])
      pictureTranslations = texts
      for (const image of images) {
        if (!pictureImages.has(image.picture_id)) pictureImages.set(image.picture_id, image)
      }
      const imageIds = [...pictureImages.values()].map(image => image.image_id)
      const rows = await this.db.query<ImageTranslationRow>(
        `SELECT image_id, language_id, photographer, copyright
         FROM image_translations
         WHERE image_type = 'item_image' AND image_id IN (${this.placeholders(imageIds.length)})
         ORDER BY image_id, language_id, id`,
        imageIds
      )
      for (const row of rows) {
        if (!imageTranslations.has(row.image_id)) imageTranslations.set(row.image_id, [])
        imageTranslations.get(row.image_id)!.push(row)
      }
    }

    const exhibitionSites = exhibitionSiteCollectionIds()

    // ── 3. Dynasty, tag, glossary, artist, THG gallery, media, and item-item links ──
    const [dynastyLinks, tagLinks, glossaryLinks, artistLinks, thgGalleryLinks, mediaRows, itemItemLinks] = await Promise.all([
      this.db.query<ItemDynastyRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT item_id, dynasty_id FROM item_dynasty WHERE item_id IN (${itemPh})
         ORDER BY item_id, dynasty_id`,
        itemIds
      ),
      this.db.query<ItemTagRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT it2.item_id, t.description AS tag
         FROM item_tag it2
         JOIN tags t ON t.id = it2.tag_id
         WHERE it2.item_id IN (${itemPh})
         ORDER BY it2.item_id, t.description`,
        itemIds
      ),
      // Glossary terms used anywhere in this item's translations (any language),
      // via item_translations -> item_translation_spelling -> glossary_spellings.
      // Row order is unspecified; sorted so two exports of one database are byte-identical.
      this.db.query<ItemGlossaryRow>(
        `SELECT DISTINCT it3.item_id, gs.glossary_id
         FROM item_translation_spelling its
         JOIN item_translations it3 ON it3.id = its.item_translation_id
         JOIN glossary_spellings gs ON gs.id = its.spelling_id
         WHERE it3.item_id IN (${itemPh}) AND ${textShipped('it3')}
         ORDER BY it3.item_id, gs.glossary_id`,
        itemIds
      ),
      // Object artists (legacy `artist_` text, parsed into structured Artist
      // entities by the importer). Language-independent — `artists.name` has
      // no language column — so this is a top-level item field, not per-translation.
      // Row order is unspecified; sorted so two exports of one database are byte-identical.
      this.db.query<ItemArtistRow>(
        `SELECT ai.item_id, a.name
         FROM artist_item ai
         JOIN artists a ON a.id = ai.artist_id
         WHERE ai.item_id IN (${itemPh})
         ORDER BY ai.item_id, a.name`,
        itemIds
      ),
      // THG (Thematic Gallery) cross-references — a separate legacy project's
      // galleries that also feature this item, already linked via
      // ThgGalleryMwnf3{Object,Monument}Importer (phase-10) attaching the item
      // to the gallery's own `collection_item` row. THG's own collection tree
      // is intentionally never exported (out of scope, separate site) — this
      // is a lightweight lookup of the galleries (the collections under the
      // galleries root, purpose 'galleries-root', and the exhibitions with a
      // site of their own, which began as galleries), not a full THG export.
      this.db.query<ItemThgGalleryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ci.item_id, ci.collection_id, ct.title AS name, c.internal_name
         FROM collection_item ci
         JOIN collections c ON c.id = ci.collection_id
         LEFT JOIN collections galleries_root ON galleries_root.id = c.parent_id AND galleries_root.purpose = 'galleries-root'
         LEFT JOIN collection_translations ct ON ct.collection_id = c.id AND ct.language_id = 'eng'
         WHERE ci.item_id IN (${itemPh})
           AND (galleries_root.id IS NOT NULL OR c.id IN (${this.placeholders(Math.max(exhibitionSites.length, 1))}))
         ORDER BY ci.item_id, c.internal_name, c.id`,
        [...itemIds, ...(exhibitionSites.length > 0 ? exhibitionSites : [''])]
      ),
      // Audio/video media attached to items (links of type audio or video, M16 F3) — legacy
      // objects_video/monuments_video, already imported via ItemMediaImporter.
      this.db.query<ItemMediaRow>(
        `SELECT linkable_id AS item_id, language_id, type, title, description, url
         FROM links
         WHERE linkable_type = 'item' AND type IN ('audio', 'video')
           AND linkable_id IN (${itemPh})
         ORDER BY linkable_id, display_order, id`,
        itemIds
      ),
      // Outgoing links only (source_id IN items). The legacy data model stores
      // directed links; fetching both directions and reversing doubles the list.
      // Justification texts are joined per link per language. Only Sharing
      // History's own links: its contexts, the default context, or none (the
      // link-context rule, N10); Explore's and the galleries' links on the
      // same records are theirs.
      this.db.query<ItemItemLinkRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical — both the target order within `related_items` and the
        // language-key order within each target's `justifications`.
        `SELECT iil.source_id, iil.target_id,
                iil.display_order, tgt.internal_name AS target_internal_name,
                iilt.language_id, iilt.description AS justification
         FROM item_item_links iil
         JOIN items tgt ON tgt.id = iil.target_id
         LEFT JOIN item_item_link_translations iilt ON iilt.item_item_link_id = iil.id
         WHERE iil.source_id IN (${itemPh})
           AND ${itemIdShipped('iil.target_id', 'dr_target')}
           AND ${linkContext.sql}
         ORDER BY iil.source_id, iil.target_id, iilt.language_id`,
        [...itemIds, ...linkContext.params]
      ),
    ])

    // ── Build maps ───────────────────────────────────────────────────────────

    // item_id -> lang_code -> translation fields
    // Group rows by item_id+language first: an item can have more than one
    // context row for the same language (own project context + e.g. EPM).
    // The own-context row supplies every field; `short_description` is that
    // row's own column (no Sharing History item has a second context's text).
    const translationsByItemLang = new Map<string, ItemTranslationRow[]>()
    for (const t of translations) {
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      const key = `${t.item_id} ${code}`
      if (!translationsByItemLang.has(key)) translationsByItemLang.set(key, [])
      translationsByItemLang.get(key)!.push(t)
    }

    // Items whose legacy display_status is 'N' ("HB/HCR illustration only" —
    // excluded from database search and PC browse by the legacy site). The
    // importer's sh-item-display-status step stamps
    // item_translations.extra.sh_display_status; items.json surfaces it
    // as a top-level display_status field ('A' default / 'N').
    const hbHcrOnlyItems = new Set<string>()

    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    for (const [key, rows] of translationsByItemLang) {
      const sep = key.indexOf(' ')
      const itemId = key.slice(0, sep)
      const code = key.slice(sep + 1)

      const ownContext = itemOwnContext.get(itemId)
      const ownRow = (ownContext ? rows.find(r => r.context_id === ownContext) : undefined) ?? rows[0]!

      // The few texts with no column (EXTRA_TEXT_KEYS) are read from
      // item_translations.extra; every other text is a column.
      const extra = ownRow.extra ? (parseJson(ownRow.extra) as Record<string, unknown> | null) : null
      if (isHbHcrOnly(rows)) hbHcrOnlyItems.add(itemId)

      if (!translationMap.has(itemId)) translationMap.set(itemId, {})
      const fields: Record<string, unknown> = {
        name: ownRow.name,
        // A Sharing History text's "Also known as" (legacy name2): its alternate_name
        // column holds the second name, shipped as `second_name` (B7).
        alternate_name: typeof extra?.name2 === 'string' ? extra.name2 : null,
        description: ownRow.description,
        ...Object.fromEntries(ITEM_TEXT_COLUMNS.map(column => [column, textValue(ownRow[column])])),
        ...Object.fromEntries(Object.entries(SHARED_VIEWER_NAMES).map(([name, column]) => [name, textValue(ownRow[column])])),
        type: ownRow.type,
        holder: ownRow.holder,
        owner: ownRow.owner,
        initial_owner: ownRow.initial_owner,
        dates: ownRow.dates,
        // The location alone; the province is its own key (from extra below),
        // and the site composes the line legacy printed.
        location: ownRow.location,
        dimensions: ownRow.dimensions,
        place_of_production: ownRow.place_of_production,
        method_for_datation: ownRow.method_for_datation,
        method_for_provenance: ownRow.method_for_provenance,
        provenance: ownRow.provenance,
        obtention: ownRow.obtention,
        bibliography: ownRow.bibliography,
        author: ownRow.author_name,
        copy_editor: ownRow.copy_editor_name,
        translator: ownRow.translator_name,
        translation_copy_editor: ownRow.translation_copy_editor_name,
      }
      // An object's or monument's rights line (its image_rights column), and the
      // visit information's contact as `monument_contact` (shared visit-information).
      if (typeof ownRow.image_rights === 'string') fields.copyright = ownRow.image_rights
      const visit = withVisitInformation(ownRow.extra ?? null, ownRow as unknown as Record<string, unknown>) as Record<string, unknown> | string | null
      const contact = visit && typeof visit === 'object' ? visit.monument_contact : undefined
      if (contact !== undefined) fields.monument_contact = contact
      if (extra) {
        for (const k of EXTRA_TEXT_KEYS) {
          const v = extra[k]
          if (v === undefined || v === null || fields[k] != null) continue
          // The bibliographies are keyed by language, written as the package writes it (#2394).
          fields[k] = LANGUAGE_KEYED_EXTRA.has(k) ? rekeyIfMap(v, languageKey) : v
        }
      }
      translationMap.get(itemId)![code] = fields
    }

    // Write one translations/items.{lang}.json per language (null fields omitted)
    const byLang = new Map<string, Record<string, unknown>>()
    for (const [itemId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {})
        byLang.get(langCode)![itemId] = this.stripNulls(fields)
      }
    }
    await this.writeTranslationFiles('items', byLang)

    // picture_id -> lang_code -> { caption, photographer, copyright }
    const picTransMap = new Map<
      string,
      Record<
        string,
        { caption: string | null; photographer: string | null; copyright: string | null }
      >
    >()
    for (const t of pictureTranslations) {
      if (!picTransMap.has(t.picture_id)) picTransMap.set(t.picture_id, {})
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      const image = pictureImages.get(t.picture_id)
      picTransMap.get(t.picture_id)![code] = {
        caption: t.caption,
        ...pictureCredits(image, image ? (imageTranslations.get(image.image_id) ?? []) : [], t.language_id),
      }
    }

    // item_id -> images[] (built from picture children)
    const imageMap = new Map<string, ImageEntry[]>()
    for (const pic of pictureItems) {
      if (!imageMap.has(pic.item_id)) imageMap.set(pic.item_id, [])
      const perLang = picTransMap.get(pic.picture_id) ?? {}

      // Legacy keeps a picture's credits per language, like its caption, and prints only the
      // page language's. The flat photographer/copyright (first language found) stay for the
      // viewers that don't read the per-language maps yet.
      const firstLang = Object.values(perLang)[0]

      // Captions and credits keyed by lang code — skip langs with no text
      const captions: Record<string, string> = {}
      const photographers: Record<string, string> = {}
      const copyrights: Record<string, string> = {}
      for (const [lang, t] of Object.entries(perLang)) {
        if (t.caption) captions[lang] = t.caption
        if (t.photographer) photographers[lang] = t.photographer
        if (t.copyright) copyrights[lang] = t.copyright
      }

      imageMap.get(pic.item_id)!.push({
        url: this.imageUrl(pic.path),
        display_order: pic.display_order,
        // The languages the picture has texts in; its credits ship per
        // language where it has them.
        languages: Object.keys(perLang).sort(),
        captions,
        photographers,
        copyrights,
        photographer: firstLang?.photographer ?? null,
        copyright: firstLang?.copyright ?? null,
      })
    }

    // item_id -> dynasty_ids[]
    const dynastyMap = new Map<string, string[]>()
    for (const link of dynastyLinks) {
      if (!dynastyMap.has(link.item_id)) dynastyMap.set(link.item_id, [])
      dynastyMap.get(link.item_id)!.push(link.dynasty_id)
    }

    // item_id -> tags[]
    const tagMap = new Map<string, string[]>()
    for (const link of tagLinks) {
      if (!tagMap.has(link.item_id)) tagMap.set(link.item_id, [])
      tagMap.get(link.item_id)!.push(link.tag)
    }

    // item_id -> glossary_ids[]
    const glossaryMap = new Map<string, string[]>()
    for (const link of glossaryLinks) {
      if (!glossaryMap.has(link.item_id)) glossaryMap.set(link.item_id, [])
      glossaryMap.get(link.item_id)!.push(link.glossary_id)
    }

    // item_id -> artist_names[]
    const artistMap = new Map<string, string[]>()
    for (const link of artistLinks) {
      if (!artistMap.has(link.item_id)) artistMap.set(link.item_id, [])
      artistMap.get(link.item_id)!.push(link.name)
    }

    // item_id -> thg_galleries[]
    // A draft gallery (or one under a draft) is on no site: not listed (M17 B3).
    const draftCollections = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))
    const thgGalleryMap = new Map<string, { name: string }[]>()
    for (const row of thgGalleryLinks) {
      if (draftCollections.has(row.collection_id)) continue
      if (!thgGalleryMap.has(row.item_id)) thgGalleryMap.set(row.item_id, [])
      thgGalleryMap.get(row.item_id)!.push({ name: row.name ?? row.internal_name })
    }

    // item_id -> media[] (audio/video)
    const mediaMap = new Map<string, MediaEntry[]>()
    for (const m of mediaRows) {
      if (!mediaMap.has(m.item_id)) mediaMap.set(m.item_id, [])
      mediaMap.get(m.item_id)!.push({
        type: m.type,
        title: m.title,
        description: m.description,
        url: m.url,
        language: m.language_id ? (langCodeMap.get(m.language_id) ?? null) : null,
      })
    }

    // item_id -> related item entries (outgoing links only; only targets present in this export)
    // source_id -> target_id -> lang_code -> justification text
    const itemIdSet = new Set(itemIds)
    const relatedMap = new Map<string, string[]>()
    const justificationMap = new Map<string, Map<string, Record<string, string>>>()
    for (const link of orderRelatedLinks(itemItemLinks)) {
      if (!itemIdSet.has(link.target_id)) continue
      if (!relatedMap.has(link.source_id)) relatedMap.set(link.source_id, [])
      const existing = relatedMap.get(link.source_id)!
      if (!existing.includes(link.target_id)) existing.push(link.target_id)

      const code = langCodeMap.get(link.language_id)
      if (code && link.justification) {
        if (!justificationMap.has(link.source_id)) justificationMap.set(link.source_id, new Map())
        const tgtMap = justificationMap.get(link.source_id)!
        if (!tgtMap.has(link.target_id)) tgtMap.set(link.target_id, {})
        tgtMap.get(link.target_id)![code] = link.justification
      }
    }

    const sortKeys = itemSortKeys(items)
    const output = items.map(item => ({
      id: item.id,
      type: item.type,
      internal_name: item.internal_name,
      backward_compatibility: item.backward_compatibility,
      parent_id: item.parent_id,
      partner_id: item.partner_id,
      country_id: item.country_id,
      project_id: item.project_id,
      display_status: hbHcrOnlyItems.has(item.id) ? 'N' : 'A',
      // Whether database search and the Permanent Collection list the item:
      // not an illustration-only one (display_status 'N').
      searchable: !hbHcrOnlyItems.has(item.id),
      owner_reference: item.owner_reference,
      mwnf_reference: item.mwnf_reference,
      // The package's order of the items: by country, then working number.
      sort_key: sortKeys.get(item.id) ?? null,
      start_date: item.start_date,
      end_date: item.end_date,
      latitude: item.latitude !== null ? parseFloat(item.latitude) : null,
      longitude: item.longitude !== null ? parseFloat(item.longitude) : null,
      images: imageMap.get(item.id) ?? [],
      // The item's tile picture: its first image.
      thumbnail_url: imageMap.get(item.id)?.[0]?.url ?? null,
      dynasty_ids: dynastyMap.get(item.id) ?? [],
      related_items: (relatedMap.get(item.id) ?? []).map(targetId => ({
        id: targetId,
        justifications: justificationMap.get(item.id)?.get(targetId) ?? {},
      })),
      tags: tagMap.get(item.id) ?? [],
      glossary_ids: glossaryMap.get(item.id) ?? [],
      artist_names: artistMap.get(item.id) ?? [],
      thg_galleries: thgGalleryMap.get(item.id) ?? [],
      media: mediaMap.get(item.id) ?? [],
      languages: Object.keys(translationMap.get(item.id) ?? {}).sort(),
      // The item's structured bibliography, which every text of it carries alike.
      bibliography: itemBibliography(translationMap.get(item.id)),
    }))

    await this.writeJson('items.json', output)
    this.logger.success(`items.json (${output.length} items)`)

    return { file: 'items.json', count: output.length }
  }
}

interface ImageEntry {
  url: string
  display_order: number | null
  languages: string[]
  captions: Record<string, string>
  photographers: Record<string, string>
  copyrights: Record<string, string>
  photographer: string | null
  copyright: string | null
}

interface MediaEntry {
  type: string
  title: string
  description: string | null
  url: string
  language: string | null
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
function parseJson(raw: unknown): unknown | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw
  try {
    return JSON.parse(raw as string) as unknown
  } catch {
    return null
  }
}

/** A text column's value: null for an empty one, as the package leaves it out. */
function textValue(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

/** Natural order of two texts: runs of digits compare as numbers. */
export function naturalCompare(a: string, b: string): number {
  const x = a.match(/\d+|\D+/g) ?? []
  const y = b.match(/\d+|\D+/g) ?? []
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const p = x[i]!
    const q = y[i]!
    const numbers = /^\d/.test(p) && /^\d/.test(q)
    const order = numbers ? Number(p) - Number(q) || p.length - q.length : p < q ? -1 : p > q ? 1 : 0
    if (order !== 0) return order
  }
  return x.length - y.length
}

/**
 * Each item's `sort_key`, 1 to n: by country id, then the working number
 * (`mwnf_reference`, in natural order), then id. The partner pages and the
 * timeline gallery order items by it.
 */
export function itemSortKeys(items: { id: string; country_id: string | null; mwnf_reference: string | null }[]): Map<string, number> {
  const sorted = [...items].sort(
    (a, b) =>
      (a.country_id ?? '').localeCompare(b.country_id ?? '') ||
      naturalCompare(a.mwnf_reference ?? '', b.mwnf_reference ?? '') ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
  return new Map(sorted.map((item, index) => [item.id, index + 1]))
}

/** The item's structured bibliography: the first of its texts that has one. */
export function itemBibliography(texts: Record<string, Record<string, unknown>> | undefined): unknown {
  for (const fields of Object.values(texts ?? {})) {
    if (fields['structured_bibliography'] != null) return fields['structured_bibliography']
  }
  return null
}
