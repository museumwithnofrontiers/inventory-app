import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { travelBooksByCountry } from '../core/travel-books.js'
import { pictureCredits, pictureCreditsSelect } from '../../../shared/item-columns.mjs'
import { compareCatalogue, compareRelated, type RelatedOrderKey } from '../core/order.js'
import { exportFilename } from '../core/site-rules.js'
import { itemIdShipped, itemShipped, loadDraftCollectionIds, loadDraftItemIds, textShipped } from '../../../shared/drafts.mjs'
import { ownLinkContext } from '../../../shared/link-context.mjs'

// The monument's address: its visit information's (M16 D1), else what the
// importer left with its visitor contact details (extra.monument_contact.address).
function monumentAddress(visitAddress: string | null, extra: unknown): string | null {
  if (typeof visitAddress === 'string') return visitAddress
  const parsed = parseJson(extra) as { monument_contact?: { address?: unknown } } | null
  const address = parsed?.monument_contact?.address
  return typeof address === 'string' ? address : null
}

// A text with a column of its own (M16): the column as written, else what the
// importer left in `extra` under the legacy key.
function columnText(column: string | null, extra: Record<string, unknown> | null, key: string): string | null {
  if (typeof column === 'string') return column
  const value = extra?.[key]
  return typeof value === 'string' ? value : null
}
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

// The credit roles: item_translation_author's role → the translation's key.
const CREDIT_KEYS: Record<string, string> = {
  author: 'author',
  text_copy_editor: 'copy_editor',
  translator: 'translator',
  translation_copy_editor: 'translation_copy_editor',
}

interface CreditIdRow {
  item_translation_id: string
  role: string
  author_id: string
}

interface AuthorRow {
  id: string
  name: string
  firstname: string | null
  lastname: string | null
  originalname: string | null
}

interface AuthorCvRow {
  author_id: string
  language_id: string
  curriculum: string | null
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
  translation_id?: string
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
  /** The texts with a column of their own (M16 B1–B5, F1, F3), read as they are. */
  short_description: string | null
  region: string | null
  history: string | null
  patrons: string | null
  architects: string | null
  workshop: string | null
  artist: string | null
  dynasty: string | null
  artist_birth_date: string | null
  artist_birth_place: string | null
  artist_death_date: string | null
  artist_death_place: string | null
  scribe: string | null
  binding_desc: string | null
  image_rights: string | null
  keywords: string | null
  materials: string | null
  catalogue_references: string | null
  catalogue_link: string | null
  visit_address: string | null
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
  /** The picture's `image-type` tag (`plan`), `null` for a photo. */
  picture_type: string | null
}

interface PictureTranslationRow {
  picture_id: string
  language_id: string
  caption: string | null // description field on picture item translations
  extra: unknown // JSON: { photographer, copyright } where the importer left them
  photographer?: string | null
  copyright?: string | null
}

interface ItemDynastyRow {
  item_id: string
  dynasty_id: string
}

interface ItemItemLinkRow {
  source_id: string
  target_id: string
  /** The link's place among the source's related items (M1, pass 10); 0: none. */
  display_order: number
  language_id: string
  justification: string | null
}

interface ItemTagRow {
  item_id: string
  tag: string
  category: string | null
  language_id: string | null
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
  language_id: string | null
  title: string | null
  internal_name: string
}

/** An item's THG gallery: its id, its English name (as before) and its name in every language it has. */
interface ThgGalleryEntry {
  id: string
  name: string
  names: Record<string, string>
}

export class ItemExporter extends BaseExporter {
  getName(): string {
    return 'Items'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting items.json...')

    const ph = this.placeholders(this.projectIds.length)

    // Exclude 'picture' child items — those are exported as images on their
    // parent. A detail ships as an item of its own, with its parent's id
    // (collection-site's rule R2): a detail made in the panel is a record of
    // the site. ISL/EPM have no detail rows today.
    // A mini-site's package holds the items its subtree places only — and,
    // among them, the custom exhibition photos placed with no item behind
    // them, each a picture of its own with no parent.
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
       WHERE ${
         scope
           ? `id IN (${this.placeholders(Math.max(scope.itemIds.length, 1))})
         AND (type IN ('object', 'monument', 'detail') OR (type = 'picture' AND parent_id IS NULL))`
           : `(project_id IN (${ph}) AND type IN ('object', 'monument'))
          OR (type = 'detail' AND parent_id IN (
                SELECT own.id FROM (SELECT id FROM items WHERE project_id IN (${ph}) AND type IN ('object', 'monument')) own))`
       }
       ORDER BY type, display_order, internal_name`,
      scope ? (scope.itemIds.length > 0 ? scope.itemIds : ['']) : [...this.projectIds, ...this.projectIds]
    )).filter(i => !draftItemIds.has(i.id))

    if (items.length === 0) {
      await this.writeJson('items.json', [])
      this.logger.warning('items.json (0 items)')
      return { file: 'items.json', count: 0 }
    }

    const itemIds = items.map(i => i.id)
    const itemPh = this.placeholders(itemIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const contextIds = this.context.contextIds
    const contextPh = this.placeholders(contextIds.length)

    // Each item's "own" context — resolved via its project's context_id. The
    // translation read for an item is the one in its own context.
    const itemProjectIds = [
      ...new Set(items.map(i => i.project_id).filter((p): p is string => !!p)),
    ]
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
      `SELECT it.id AS translation_id, it.item_id, it.language_id, it.context_id,
              it.name, it.alternate_name, it.description,
              it.type, it.holder, it.owner, it.initial_owner, it.dates,
              it.location, it.dimensions, it.place_of_production,
              it.method_for_datation, it.method_for_provenance,
              it.provenance, it.obtention, it.bibliography, it.extra,
              it.short_description, it.region, it.history, it.patrons, it.architects, it.workshop,
              it.artist, it.dynasty, it.artist_birth_date, it.artist_birth_place, it.artist_death_date,
              it.artist_death_place, it.scribe, it.binding_desc, it.image_rights, it.keywords, it.materials,
              it.catalogue_references,
              (SELECT l.url FROM links l WHERE l.linkable_type = 'item' AND l.linkable_id = it.item_id
                AND l.type = 'catalogue' AND l.language_id = it.language_id
                ORDER BY l.display_order, l.id LIMIT 1) AS catalogue_link,
              (SELECT vi.address FROM visit_information vi WHERE vi.item_id = it.item_id
                AND vi.language_id = it.language_id AND vi.context_id = it.context_id LIMIT 1) AS visit_address,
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
    //   - item_translations.extra JSON { photographer, copyright }
    //   - its `image-type` tag (`plan`): the picture's type, none for a photo
    // Legacy's sheet listed the photos by number, then the plans by number
    // (class.item.inc.php: type '' then type 'plan', each ORDER BY image_number),
    // so the record's main picture, its lowest-numbered photo, comes first.
    // A plan and a photo may share a number; the type keeps them apart.
    const pictureItems = await this.db.query<PictureItemRow>(
      `SELECT pic.id AS picture_id, pic.parent_id AS item_id,
              pic.display_order, ii.path, ii.alt_text,
              (SELECT MIN(t.internal_name) FROM item_tag pt JOIN tags t ON t.id = pt.tag_id
                WHERE pt.item_id = pic.id AND t.category = 'image-type') AS picture_type
       FROM items pic
       JOIN item_images ii ON ii.item_id = pic.id
       WHERE pic.type = 'picture'
         -- A custom exhibition photo is the exhibition's picture, not one of the item's own.
         AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                         WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
         AND pic.parent_id IN (${itemPh})
         AND ${itemShipped('pic')}
       ORDER BY pic.parent_id, picture_type IS NOT NULL, picture_type, pic.display_order, pic.id`,
      itemIds
    )

    let pictureTranslations: PictureTranslationRow[] = []
    if (pictureItems.length > 0) {
      const pictureIds = [...new Set(pictureItems.map(p => p.picture_id))]
      pictureTranslations = (await this.db.query<PictureTranslationRow & Record<string, unknown>>(
        // Row order is unspecified; sorted so the `captions` key order below is
        // byte-identical across two exports of one database.
        `SELECT item_id AS picture_id, language_id, description AS caption, extra, ${pictureCreditsSelect('item_translations')}
         FROM item_translations
         WHERE item_id IN (${this.placeholders(pictureIds.length)}) AND ${textShipped('item_translations')}
         ORDER BY picture_id, language_id`,
        pictureIds
      )).map(row => ({ ...row, ...pictureCredits(row) }))
    }

    // ── 3. Dynasty, tag, glossary, artist, THG gallery, media, and item-item links ──
    const galleryRoots = this.context.site.thematicGalleryRootIds
    const linkContext = ownLinkContext('iil.context_id', contextIds)
    const [
      dynastyLinks,
      tagLinks,
      glossaryLinks,
      artistLinks,
      thgGalleryLinks,
      mediaRows,
      itemItemLinks,
    ] = await Promise.all([
      this.db.query<ItemDynastyRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT item_id, dynasty_id FROM item_dynasty WHERE item_id IN (${itemPh})
         ORDER BY item_id, dynasty_id`,
        itemIds
      ),
      this.db.query<ItemTagRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        // The collation holds "Pseudo Inscriptions" and "pseudo inscriptions" equal, so the
        // binary order breaks that tie (as explore's, #2438).
        `SELECT it2.item_id, t.description AS tag, t.category, t.language_id
         FROM item_tag it2
         JOIN tags t ON t.id = it2.tag_id
         WHERE it2.item_id IN (${itemPh})
         ORDER BY it2.item_id, t.description, t.description COLLATE utf8mb4_bin`,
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
      // Thematic Gallery cross-references — the galleries of a separate site
      // that also feature this item, through the gallery's own
      // `collection_item` row. The galleries are the children of the roots the
      // instance file names (`thematic_gallery_root_ids`); their tree is never
      // exported here (separate site) — a lightweight lookup, not a full export.
      this.db.query<ItemThgGalleryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ci.item_id, ci.collection_id, ct.language_id, ct.title, c.internal_name
         FROM collection_item ci
         JOIN collections c ON c.id = ci.collection_id
         LEFT JOIN collection_translations ct ON ct.collection_id = c.id
         WHERE ci.item_id IN (${itemPh})
           AND c.parent_id IN (${this.placeholders(Math.max(galleryRoots.length, 1))})
         ORDER BY ci.item_id, c.internal_name, c.id, ct.language_id, ct.context_id`,
        [...itemIds, ...(galleryRoots.length > 0 ? galleryRoots : [''])]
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
      // Justification texts are joined per link per language.
      // A link's context is the editorial use it was made for, as for a text
      // (shared/link-context.mjs): the site's own links are those in its
      // projects' contexts, in the default context (where the importer puts
      // legacy's ISL link tables), or with none. Another family's links
      // (Explore's records of one monument, a thematic gallery's related
      // items) are not this site's related items; legacy never showed them.
      this.db.query<ItemItemLinkRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical — both the target order within `related_items` and the
        // language-key order within each target's `justifications`.
        `SELECT iil.source_id, iil.target_id, iil.display_order,
                iilt.language_id, iilt.description AS justification
         FROM item_item_links iil
         LEFT JOIN item_item_link_translations iilt ON iilt.item_item_link_id = iil.id
         WHERE iil.source_id IN (${itemPh})
           AND ${itemIdShipped('iil.target_id', 'dr_target')}
           AND ${linkContext.sql}
         ORDER BY iil.source_id, iil.target_id, iilt.language_id`,
        [...itemIds, ...linkContext.params]
      ),
    ])

    // The people each translation row credits, per role, in the order and with
    // the filter of `creditList` (an Arabic row only those with an Arabic
    // spelling), so `credit_ids` lines up with the names the row prints. The
    // sheet shows a person's biography from `authors.json` beside their name.
    const creditRows = await this.db.query<CreditIdRow>(
      `SELECT ita.item_translation_id, ita.role, a.id AS author_id
       FROM item_translation_author ita
       JOIN authors a ON a.id = ita.author_id
       JOIN item_translations it ON it.id = ita.item_translation_id
       WHERE it.item_id IN (${itemPh})
         AND it.context_id IN (${contextPh})
         AND ${textShipped('it')}
         AND (it.language_id <> 'ara' OR NULLIF(a.originalname, '') IS NOT NULL)
       ORDER BY ita.item_translation_id, ita.role, ita.display_order, a.name`,
      [...itemIds, ...contextIds]
    )
    const creditIds = new Map<string, Record<string, string[]>>()
    for (const row of creditRows) {
      const key = CREDIT_KEYS[row.role]
      if (!key) continue
      const roles = creditIds.get(row.item_translation_id) ?? {}
      ;(roles[key] ??= []).push(row.author_id)
      creditIds.set(row.item_translation_id, roles)
    }
    const creditedAuthorIds = new Set<string>()

    // ── Build maps ───────────────────────────────────────────────────────────

    // item_id -> lang_code -> translation fields
    // Each item has one translation per language, in its own project's context
    // (decision A1: legacy's description2 is the row's own short_description).
    // Should another context's row exist, only the own one is read.
    const translationsByItemLang = new Map<string, ItemTranslationRow[]>()
    for (const t of translations) {
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      const key = `${t.item_id} ${code}`
      if (!translationsByItemLang.has(key)) translationsByItemLang.set(key, [])
      translationsByItemLang.get(key)!.push(t)
    }

    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    for (const [key, rows] of translationsByItemLang) {
      const sep = key.indexOf(' ')
      const itemId = key.slice(0, sep)
      const code = key.slice(sep + 1)

      const ownContext = itemOwnContext.get(itemId)
      const ownRow =
        (ownContext ? rows.find(r => r.context_id === ownContext) : undefined) ?? rows[0]!
      // Fields without a dedicated column live in item_translations.extra JSON.
      // Each key is only ever set by the importer for the item type it applies
      // to (history/patrons/architects: monuments; workshop/scriber/binding_desc/
      // catalogue_holding_link/linkcatalogs: objects), so no type gating is needed here.
      const extra = ownRow.extra ? (parseJson(ownRow.extra) as Record<string, unknown> | null) : null
      const text = (column: keyof ItemTranslationRow, key: string): string | null =>
        columnText(ownRow[column] as string | null, extra, key)
      const materials = text('materials', 'materials')
      const keywords = text('keywords', 'keywords')
      const catalogueLink = ownRow.catalogue_link || (typeof extra?.catalogue_holding_link === 'string' ? extra.catalogue_holding_link : null)
      const ownCredits = ownRow.translation_id ? creditIds.get(ownRow.translation_id) : undefined
      for (const ids of Object.values(ownCredits ?? {})) ids.forEach(id => creditedAuthorIds.add(id))

      if (!translationMap.has(itemId)) translationMap.set(itemId, {})
      translationMap.get(itemId)![code] = {
        name: ownRow.name,
        alternate_name: ownRow.alternate_name,
        description: ownRow.description,
        short_description: ownRow.short_description,
        type: ownRow.type,
        holder: ownRow.holder,
        owner: ownRow.owner,
        initial_owner: ownRow.initial_owner,
        dates: ownRow.dates,
        // Each part of legacy's Location lines on its own, never joined: the
        // site composes each line as legacy printed it (the item sheet a
        // monument's address, location and province; the results tile and a
        // mini-site's caption the location and province alone).
        location: ownRow.location,
        province: text('region', 'province'),
        // A mini-site never printed the address.
        address: scope ? null : monumentAddress(ownRow.visit_address, ownRow.extra),
        dimensions: ownRow.dimensions,
        place_of_production: ownRow.place_of_production,
        method_for_datation: ownRow.method_for_datation,
        method_for_provenance: ownRow.method_for_provenance,
        provenance: ownRow.provenance,
        obtention: ownRow.obtention,
        bibliography: ownRow.bibliography,
        history: text('history', 'history'),
        patrons: text('patrons', 'patrons'),
        architects: text('architects', 'architects'),
        workshop: text('workshop', 'workshop'),
        // The artist line as this language's sheet prints it. The record's
        // `artist_names` come from one language row and stand for none.
        artist: text('artist', 'artist'),
        // The free-text Period / Dynasty line legacy prints on the sheet.
        dynasty: text('dynasty', 'dynasty'),
        // The artist's life data, per language, as this sheet prints it after the artist line.
        artist_birthdate: text('artist_birth_date', 'artist_birthdate'),
        artist_birthplace: text('artist_birth_place', 'artist_birthplace'),
        artist_deathdate: text('artist_death_date', 'artist_deathdate'),
        artist_deathplace: text('artist_death_place', 'artist_deathplace'),
        scriber: text('scribe', 'scriber'),
        binding_desc: text('binding_desc', 'binding_desc'),
        // The item's rights statement ("Copyright image: <institution>"), which
        // legacy shows below the sheet. Not to be confused with the picture
        // `copyright` read further down — different record, per-image credit.
        copyright: text('image_rights', 'copyright'),
        catalogue_holding_link: catalogueLink,
        linkcatalogs: text('catalogue_references', 'linkcatalogs'),
        // The Material(s) / Technique(s) line as the record writes it, which
        // legacy prints. The material tags are shared across records and gather
        // every material tag on the item, so they print terms the record doesn't have.
        materials: materials ? [materials] : [],
        // The keywords column as the record writes it, in the page's language:
        // the shared keyword tags give every record one spelling ("Marmól" for
        // "Mármol") and lose the Arabic list separator.
        keywords: keywords ? [keywords] : [],
        author: ownRow.author_name,
        copy_editor: ownRow.copy_editor_name,
        translator: ownRow.translator_name,
        translation_copy_editor: ownRow.translation_copy_editor_name,
        credit_ids: scope ? null : (ownCredits ?? null),
      }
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
    // A mini-site's package prints no credits.
    if (!scope) await this.writeAuthors([...creditedAuthorIds].sort(), langCodeMap, contextIds)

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
      picTransMap.get(t.picture_id)![code] = {
        caption: t.caption,
        photographer: t.photographer ?? null,
        copyright: t.copyright ?? null,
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
        // The picture's type from its Picture type tag (`plan`); null for a photo.
        picture_type: pic.picture_type,
        // The languages the picture has a row in, empty or not: legacy's sheet
        // lists a picture on a page only where it has one.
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
    // One entry per gallery, with its name in each language it has
    // (`names`, keyed by ISO 639-1 code): the site reads the visitor's
    // language and falls back at runtime. `name` stays the English name, as
    // packages before pass 6 shipped it.
    const thgGalleryMap = new Map<string, ThgGalleryEntry[]>()
    for (const row of thgGalleryLinks) {
      if (draftCollections.has(row.collection_id)) continue
      if (!thgGalleryMap.has(row.item_id)) thgGalleryMap.set(row.item_id, [])
      const list = thgGalleryMap.get(row.item_id)!
      let entry = list.find(g => g.id === row.collection_id)
      if (!entry) {
        entry = { id: row.collection_id, name: row.internal_name, names: {} }
        list.push(entry)
      }
      const code = row.language_id ? langCodeMap.get(row.language_id) : undefined
      if (code && row.title && !(code in entry.names)) entry.names[code] = row.title
      if (row.language_id === 'eng' && row.title && entry.name === row.internal_name) entry.name = row.title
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
    // source_id -> target_id -> the link's display order (the lowest, if two contexts link the pair)
    const linkOrder = new Map<string, Map<string, number>>()
    for (const link of itemItemLinks) {
      if (!itemIdSet.has(link.target_id)) continue
      if (!linkOrder.has(link.source_id)) linkOrder.set(link.source_id, new Map())
      const orders = linkOrder.get(link.source_id)!
      const order = Number(link.display_order ?? 0)
      orders.set(link.target_id, Math.min(orders.get(link.target_id) ?? order, order))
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

    // The related records in their links' display order (M1, pass 10: the
    // order legacy's sheet listed them, as the importer writes it), then, for
    // links of equal order, by type, country, holding partner and name
    // (src/core/order.ts). No legacy key is read.
    const relatedPartnerIds = [...new Set(items.map(item => item.partner_id).filter((id): id is string => !!id))]
    const partnerNames = new Map(
      relatedPartnerIds.length === 0
        ? []
        : (
            await this.db.query<{ id: string; internal_name: string }>(
              `SELECT id, internal_name FROM partners WHERE id IN (${this.placeholders(relatedPartnerIds.length)})`,
              relatedPartnerIds
            )
          ).map(p => [p.id, p.internal_name])
    )
    const orderKeyById = new Map<string, RelatedOrderKey>(
      items.map(item => [
        item.id,
        {
          id: item.id,
          type: item.type,
          country_id: item.country_id,
          partner_name: item.partner_id ? (partnerNames.get(item.partner_id) ?? null) : null,
          internal_name: item.internal_name,
        },
      ])
    )
    for (const [sourceId, targets] of relatedMap) {
      const orders = linkOrder.get(sourceId)
      targets.sort(
        (a, b) =>
          (orders?.get(a) ?? 0) - (orders?.get(b) ?? 0) ||
          compareRelated(orderKeyById.get(a)!, orderKeyById.get(b)!)
      )
    }

    // The catalogue order (src/core/order.ts), shipped as each item's
    // `sort_key` (its position, from 1) so the website sorts by one number.
    const projectRank = (projectId: string | null): number => {
      const rank = projectId ? this.projectIds.indexOf(projectId) : -1
      return rank === -1 ? this.projectIds.length : rank
    }
    const sortKeyById = new Map(
      items
        .map(item => ({
          id: item.id,
          start_date: item.start_date === null ? null : Number(item.start_date),
          project_rank: projectRank(item.project_id),
          country_id: item.country_id,
          partner_name: item.partner_id ? (partnerNames.get(item.partner_id) ?? null) : null,
          internal_name: item.internal_name,
        }))
        .sort(compareCatalogue)
        .map((key, index) => [key.id, index + 1])
    )

    // Legacy's "Related MWNF Travel Book", on the Islamic Art site's own
    // sheet: a mini-site's package has none.
    const travelBooksProject = this.context.site.travelBooksProjectId
    const travelBooks = scope || !travelBooksProject ? null : await travelBooksByCountry(this.db, travelBooksProject)

    const output = items.map(item => ({
      id: item.id,
      type: item.type,
      internal_name: item.internal_name,
      backward_compatibility: item.backward_compatibility,
      parent_id: item.parent_id,
      partner_id: item.partner_id,
      country_id: item.country_id,
      project_id: item.project_id,
      owner_reference: item.owner_reference,
      mwnf_reference: item.mwnf_reference,
      start_date: item.start_date,
      end_date: item.end_date,
      latitude: item.latitude !== null ? parseFloat(item.latitude) : null,
      longitude: item.longitude !== null ? parseFloat(item.longitude) : null,
      images: imageMap.get(item.id) ?? [],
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
      ...(travelBooks ? { travel_book: (item.country_id ? travelBooks.get(item.country_id) : undefined) ?? null } : {}),
      // Additive (pass 1, site pillar): what the website used to work out
      // from the legacy key or its own rules.
      sort_key: sortKeyById.get(item.id) ?? null,
      export_filename: exportFilename(item),
    }))

    await this.writeJson('items.json', output)
    this.logger.success(`items.json (${output.length} items)`)

    return { file: 'items.json', count: output.length }
  }

  // The credited people: authors.json (each name as the sheet prints it, the
  // Arabic spelling, and the name parts legacy's tooltip heads with) and
  // translations/authors.<lang>.json (the biography in this project's
  // context, in each language it has one), which the item sheet shows
  // beside a credited name.
  private async writeAuthors(
    authorIds: string[],
    langCodeMap: Map<string, string>,
    contextIds: string[]
  ): Promise<void> {
    const cvs = authorIds.length === 0 || contextIds.length === 0
      ? []
      : await this.db.query<AuthorCvRow>(
          `SELECT author_id, language_id, curriculum
           FROM author_translations
           WHERE author_id IN (${this.placeholders(authorIds.length)})
             AND context_id IN (${this.placeholders(contextIds.length)})
             AND NULLIF(TRIM(curriculum), '') IS NOT NULL
           ORDER BY author_id, language_id, context_id`,
          [...authorIds, ...contextIds]
        )
    const byLang = new Map<string, Record<string, unknown>>()
    for (const row of cvs) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      if (!byLang.has(code)) byLang.set(code, {})
      const entries = byLang.get(code)!
      entries[row.author_id] ??= { curriculum: row.curriculum }
    }
    const authors = authorIds.length === 0
      ? []
      : await this.db.query<AuthorRow>(
          `SELECT id, name, firstname, lastname, originalname
           FROM authors
           WHERE id IN (${this.placeholders(authorIds.length)})
           ORDER BY id`,
          authorIds
        )
    await this.writeJson('authors.json', authors.map(author => this.stripNulls({ ...author })))
    await this.writeTranslationFiles('authors', byLang)
    this.logger.info(`authors.json (${authors.length}, ${new Set(cvs.map(row => row.author_id)).size} with a biography)`)
  }
}

interface ImageEntry {
  url: string
  display_order: number | null
  picture_type: string | null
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
