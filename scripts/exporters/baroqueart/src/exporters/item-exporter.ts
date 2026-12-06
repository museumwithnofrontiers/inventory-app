import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { trailsByItem } from '../core/exhibition-trails.js'
import { ownLinkContext } from '../../../shared/link-context.mjs'
import {
  itemColumnFields,
  itemColumnFieldsSelect,
  pictureCredits,
  pictureCreditsSelect,
} from '../../../shared/item-columns.mjs'
import {
  visitInformationFields,
  visitInformationSelect,
} from '../../../shared/visit-information.mjs'
import {
  itemIdShipped,
  itemShipped,
  loadDraftCollectionIds,
  textShipped,
} from '../../../shared/drafts.mjs'

const CONTACT_LINES = ['address', 'phone', 'fax', 'email', 'institution'] as const

// A monument's visitor contact, from its visit information in the text's
// language and context (`visitInformationFields`): its address, phone, fax,
// e-mail and responsible institution, each line as the record writes it.
export function monumentContact(visit: Record<string, string>): Record<string, string> | null {
  const lines: Record<string, string> = {}
  for (const key of CONTACT_LINES) {
    const value = visit[key]
    if (typeof value === 'string' && value.trim() !== '') lines[key] = value
  }
  return Object.keys(lines).length > 0 ? lines : null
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
  author_name: string | null
  copy_editor_name: string | null
  translator_name: string | null
  translation_copy_editor_name: string | null
  [column: string]: unknown
}

/** A text row with its model columns as named fields and its visit information. */
type ItemTextRow = ItemTranslationRow & {
  fields: Record<string, string>
  visit: Record<string, string>
}

interface PictureItemRow {
  picture_id: string
  item_id: string // parent_id
  display_order: number | null
  path: string
  alt_text: string | null
  picture_type: string | null
}

interface PictureTranslationRow {
  picture_id: string
  language_id: string
  caption: string | null // description field on picture item translations
  extra: unknown // a credit text the importer left in `extra`; read by pictureCredits
  [column: string]: unknown
}

interface ItemDynastyRow {
  item_id: string
  dynasty_id: string
}

interface ItemItemLinkRow {
  source_id: string
  target_id: string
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

export class ItemExporter extends BaseExporter {
  getName(): string {
    return 'Items'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting items.json...')

    const ph = this.placeholders(this.projectIds.length)

    // Only 'object' and 'monument' become top-level rows. The legacy site
    // never displayed monument details as items (browse unions objects +
    // monuments only; search surfaces the PARENT monument for a detail-text
    // hit) — details are embedded as details[] on their parent monument
    // below (museumwithnofrontiers/inventory-app#1515). 'picture' child items are
    // likewise excluded — those are exported as images on their parent.
    // A mini-site's package holds the items its subtree places only — and,
    // among them, the custom exhibition photos placed with no item behind
    // them, each a picture of its own with no parent.
    const scope = this.context.scope
    const items = await this.db.query<ItemRow>(
      `SELECT id, type, internal_name, backward_compatibility, parent_id,
              partner_id, country_id, collection_id, project_id,
              owner_reference, mwnf_reference, start_date, end_date,
              display_order, latitude, longitude
       FROM items
       WHERE ${scope ? `id IN (${this.placeholders(Math.max(scope.itemIds.length, 1))})` : `project_id IN (${ph})`}
         AND (type IN ('object', 'monument')${scope ? ` OR (type = 'picture' AND parent_id IS NULL)` : ''})
         AND ${itemShipped('items')}
       ORDER BY type, display_order, internal_name`,
      scope ? (scope.itemIds.length > 0 ? scope.itemIds : ['']) : this.projectIds
    )

    if (items.length === 0) {
      await this.writeJson('items.json', [])
      this.logger.warning('items.json (0 items)')
      return { file: 'items.json', count: 0 }
    }

    const itemIds = items.map(i => i.id)
    const itemPh = this.placeholders(itemIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const contextIds = this.context.contextIds

    // Each item's "own" context — resolved via its project's context_id.
    // An item can have item_translations rows in more than one context (e.g. a
    // monument cross-cataloged under both ISL and EPM projects gets one row
    // per context, by design — contexts are additive, not overlapping
    // duplicates). Used below to know which row is the item's primary
    // translation vs. a secondary one (see short_description handling).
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

    // ── 1a. Monument details (embedded, never top-level) ─────────────────────
    // Legacy semantics (#1515): monument_details render only inline as the
    // parent monument's "Special Features" section; browse and search never
    // list them. They are fetched here and folded into details[] on the
    // parent item below.
    // A mini-site's package holds the details of its own records only.
    const detailRows = await this.db.query<DetailRow>(
      `SELECT id, internal_name, backward_compatibility, parent_id, display_order
       FROM items
       WHERE ${scope ? `parent_id IN (${itemPh})` : `project_id IN (${ph})`}
         AND type = 'detail'
         AND ${itemShipped('items')}
       ORDER BY parent_id, display_order, internal_name`,
      scope ? itemIds : this.projectIds
    )

    // A detail belongs to the item its parent_id names. A detail with no
    // exported parent (some were imported with parent_id = null) is dropped
    // with a warning — parent-less details are never exported; an editor
    // gives it a parent with the panel's Parent item.
    const { byParent: detailsByParent, orphans: orphanDetails } = resolveDetailParents(
      detailRows,
      items
    )
    if (orphanDetails.length > 0) {
      const sample = orphanDetails
        .slice(0, 5)
        .map(d => d.id)
        .join(', ')
      this.logger.warning(
        `Dropping ${orphanDetails.length} orphan detail(s) with no exported parent (e.g. ${sample})`
      )
    }
    const embeddedDetails = [...detailsByParent.values()].flat()
    const detailIds = embeddedDetails.map(d => d.id)

    // The importer stores detail translations under the DEFAULT context
    // (monument-detail-importer.ts writes context_id = defaultContextId),
    // not the project context the main translation query filters on — the
    // deliberate exporter-side fix for #1515's translation-context gap is to
    // read the default-context rows here. A project-context row still wins
    // when one exists, so a later importer alignment needs no exporter change.
    let detailTranslations: DetailTranslationRow[] = []
    if (detailIds.length > 0) {
      const defaultContextRows = await this.db.query<{ id: string }>(
        `SELECT id FROM contexts WHERE is_default = 1`
      )
      const detailContextIds = [...new Set([...contextIds, ...defaultContextRows.map(r => r.id)])]
      detailTranslations = await this.db.query<DetailTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical (also fixes which row `rows[0]` picks when neither
        // context wins during the merge below).
        `SELECT item_id, language_id, context_id, name, description, dates, location, artist
         FROM item_translations
         WHERE item_id IN (${this.placeholders(detailIds.length)})
           AND context_id IN (${this.placeholders(detailContextIds.length)})
           AND ${textShipped('item_translations')}
         ORDER BY item_id, context_id`,
        [...detailIds, ...detailContextIds]
      )
    }

    // detail_id -> lang_code -> fields (project-context row wins over default)
    const detailTransMap = new Map<string, Record<string, Record<string, unknown>>>()
    const detailLangFromProjectContext = new Set<string>()
    for (const t of detailTranslations) {
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      const key = `${t.item_id} ${code}`
      const isProjectContext = contextIds.includes(t.context_id)
      if (detailLangFromProjectContext.has(key) && !isProjectContext) continue
      if (isProjectContext) detailLangFromProjectContext.add(key)
      if (!detailTransMap.has(t.item_id)) detailTransMap.set(t.item_id, {})
      detailTransMap.get(t.item_id)![code] = {
        name: t.name,
        description: t.description,
        dates: t.dates,
        location: t.location,
        // The artist line as this language prints it (artist_names merges every language's).
        artist: t.artist || null,
      }
    }

    // ── 1. Content translations (name, description, …) ──────────────────────
    // Filter by context_id so that explore-context translations (which may have
    // extra=null) do not overwrite the canonical project translations.
    const translations = (
      await this.db.query<ItemTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical (also fixes which row `rows[0]` picks below when an
        // item's own context is not among its translation rows).
        `SELECT it.item_id, it.language_id, it.context_id,
              it.name, it.alternate_name, it.description,
              it.type, it.holder, it.owner, it.initial_owner, it.dates,
              it.location, it.dimensions, it.place_of_production,
              it.method_for_datation, it.method_for_provenance,
              it.provenance, it.obtention, it.bibliography, it.extra,
              ${itemColumnFieldsSelect('it')}, ${visitInformationSelect('it', 'item_id')},
              ${creditList('author')} AS author_name,
              ${creditList('text_copy_editor')} AS copy_editor_name,
              ${creditList('translator')} AS translator_name,
              ${creditList('translation_copy_editor')} AS translation_copy_editor_name
       FROM item_translations it
       WHERE it.item_id IN (${itemPh})
         AND it.context_id IN (${this.placeholders(contextIds.length)})
         AND ${textShipped('it')}
       ORDER BY it.item_id, it.context_id`,
        [...itemIds, ...contextIds]
      )
    ).map(row => ({ ...row, fields: itemColumnFields(row), visit: visitInformationFields(row) }))

    // ── 2. Images via picture child items ────────────────────────────────────
    // Each image is a child item of type 'picture'. It carries:
    //   - items.display_order  → position in the gallery
    //   - item_images.path     → the file path
    //   - item_translations.description (caption, per language)
    //   - its photographer and credit (`pictureCredits`: the image's, else the text's)
    // Embedded details own picture children too (monument_detail_pictures →
    // 'picture' items under the detail), so their ids join the parent list;
    // the shared imageMap below then serves items and details alike.
    const itemAndDetailIds = [...itemIds, ...detailIds]
    const pictureItems = await this.db.query<PictureItemRow>(
      `SELECT pic.id AS picture_id, pic.parent_id AS item_id,
              pic.display_order, ii.path, ii.alt_text,
              -- The picture's Picture type tag (plan, security; null for a photo).
              (SELECT MIN(t.internal_name) FROM item_tag pt JOIN tags t ON t.id = pt.tag_id
                WHERE pt.item_id = pic.id AND t.category = 'image-type') AS picture_type
       FROM items pic
       JOIN item_images ii ON ii.item_id = pic.id
       JOIN items parent ON parent.id = pic.parent_id
       WHERE pic.type = 'picture'
         -- A custom exhibition photo is the exhibition's picture, not one of the item's own.
         AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                         WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
         -- The item's own pictures, which carry its project: an Explore record merged
         -- into this monument brings Explore's pictures, which legacy shows only on Explore.
         AND pic.project_id <=> parent.project_id
         AND pic.parent_id IN (${this.placeholders(itemAndDetailIds.length)})
         AND ${itemShipped('pic')}
       -- Legacy's order: the photos, then the plans, then the rest, each by number.
       ORDER BY pic.parent_id, picture_type IS NOT NULL, picture_type, pic.display_order, pic.id`,
      itemAndDetailIds
    )

    let pictureTranslations: PictureTranslationRow[] = []
    if (pictureItems.length > 0) {
      const pictureIds = [...new Set(pictureItems.map(p => p.picture_id))]
      pictureTranslations = await this.db.query<PictureTranslationRow>(
        // Row order is unspecified; sorted so the `captions` key order below is
        // byte-identical across two exports of one database.
        `SELECT item_id, item_id AS picture_id, language_id, description AS caption, extra,
                ${pictureCreditsSelect('item_translations')}
         FROM item_translations
         WHERE item_id IN (${this.placeholders(pictureIds.length)}) AND ${textShipped('item_translations')}
         ORDER BY picture_id, language_id`,
        pictureIds
      )
    }

    // ── 3. Dynasty, tag, glossary, artist, THG gallery, media, and item-item links ──
    // The site's own links (shared/link-context.mjs).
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
      // Embedded details carry artists too (legacy monument_details.artist),
      // so their ids are included; the shared artistMap serves both. Row order
      // is unspecified; sorted so two exports of one database are byte-identical.
      this.db.query<ItemArtistRow>(
        `SELECT ai.item_id, a.name
         FROM artist_item ai
         JOIN artists a ON a.id = ai.artist_id
         WHERE ai.item_id IN (${this.placeholders(itemAndDetailIds.length)})
         ORDER BY ai.item_id, a.name`,
        itemAndDetailIds
      ),
      // THG (Thematic Gallery) cross-references — a separate legacy project's
      // galleries that also feature this item, already linked via
      // ThgGalleryMwnf3{Object,Monument}Importer (phase-10) attaching the item
      // to the gallery's own `collection_item` row. THG's own collection tree
      // is intentionally never exported (out of scope, separate site) — this
      // is a lightweight lookup, not a full THG export. The galleries site's
      // galleries and exhibitions are the children of the root collections in
      // the context of its `galleries-root` collection.
      this.db.query<ItemThgGalleryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ci.item_id, ci.collection_id, ct.title AS name, c.internal_name
         FROM collection_item ci
         JOIN collections c ON c.id = ci.collection_id
         LEFT JOIN collection_translations ct ON ct.collection_id = c.id AND ct.language_id = 'eng'
         WHERE ci.item_id IN (${itemPh})
           AND c.parent_id IN (
             SELECT r.id FROM collections r
             JOIN collections g ON g.purpose = 'galleries-root' AND g.context_id = r.context_id
             WHERE r.parent_id IS NULL
           )
         ORDER BY ci.item_id, c.internal_name, c.id`,
        itemIds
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
      this.db.query<ItemItemLinkRow>(
        // Row order is unspecified; sorted so two exports of one database are
        // byte-identical — both the target order within `related_items` and the
        // language-key order within each target's `justifications`.
        `SELECT iil.source_id, iil.target_id,
                iilt.language_id, iilt.description AS justification
         FROM item_item_links iil
         LEFT JOIN item_item_link_translations iilt ON iilt.item_item_link_id = iil.id
         WHERE iil.source_id IN (${itemPh})
           AND ${itemIdShipped('iil.target_id', 'dr_target')}
           -- This site's links only (shared/link-context.mjs): its own contexts, the default one, or none.
           AND ${linkContext.sql}
         ORDER BY iil.source_id, iil.target_id, iilt.language_id`,
        [...itemIds, ...linkContext.params]
      ),
    ])

    // ── Build maps ───────────────────────────────────────────────────────────

    // item_id -> lang_code -> translation fields
    // Group rows by item_id+language first: an item can have more than one
    // context row for the same language (own project context + e.g. EPM).
    // The own-context row supplies every field, the short description
    // included (decision A1: legacy description2 is the own text's
    // `short_description`); another context's row gives nothing.
    const translationsByItemLang = new Map<string, ItemTextRow[]>()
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

      // The text columns under the package's field names (`itemColumnFields`:
      // the model's columns, no legacy key read). Each is only set for the
      // item type it applies to (history/patrons/architects: monuments;
      // workshop/scribe/catalogue references: objects), so no type gating is
      // needed. The binding description has no column and stays in the text's
      // `extra` (ADR 006), where the importer keeps it.
      const f = ownRow.fields
      const extra = ownRow.extra ? (parseJson(ownRow.extra) as Record<string, string> | null) : null

      if (!translationMap.has(itemId)) translationMap.set(itemId, {})
      translationMap.get(itemId)![code] = {
        name: ownRow.name,
        alternate_name: ownRow.alternate_name,
        description: ownRow.description,
        // The text's Short description field (`short_description`), as written.
        short_description: f.short_description ?? null,
        type: ownRow.type,
        holder: ownRow.holder,
        owner: ownRow.owner,
        initial_owner: ownRow.initial_owner,
        dates: ownRow.dates,
        // The location and the province each on its own, never joined: the
        // site composes each line from them as legacy printed it (the item
        // sheet's Location, the results tile, a mini-site's caption) and
        // lists the provinces on the Permanent Collection results page.
        location: ownRow.location,
        province: f.region ?? null,
        dimensions: ownRow.dimensions,
        place_of_production: ownRow.place_of_production,
        method_for_datation: ownRow.method_for_datation,
        method_for_provenance: ownRow.method_for_provenance,
        provenance: ownRow.provenance,
        obtention: ownRow.obtention,
        bibliography: ownRow.bibliography,
        history: f.history ?? null,
        patrons: f.patrons ?? null,
        architects: f.architects ?? null,
        // A monument's visitor contact, which legacy's sheet opens from
        // "Contact Details" (database_item.php).
        contact: monumentContact(ownRow.visit),
        workshop: f.workshop ?? null,
        // The free-text Period / Dynasty line legacy prints on the sheet.
        dynasty: f.dynasty ?? null,
        // The artist line as this language's sheet prints it. The record's
        // `artist_names` come from one language row and stand for none.
        artist: f.artist ?? null,
        // The artist's life data, per language, as this sheet prints it after the artist line.
        artist_birthdate: f.artist_birth_date ?? null,
        artist_birthplace: f.artist_birth_place ?? null,
        artist_deathdate: f.artist_death_date ?? null,
        artist_deathplace: f.artist_death_place ?? null,
        // The Period of activity row, per language.
        period_activity: f.artist_period_of_activity ?? null,
        scriber: f.scribe ?? null,
        binding_desc: extra?.binding_desc ?? null,
        // The item's rights statement ("Copyright image: <institution>"), which
        // legacy shows below the sheet. Not to be confused with the picture
        // `copyright` read further down — different record, per-image credit.
        copyright: f.image_rights ?? null,
        catalogue_holding_link: f.catalogue_link ?? null,
        linkcatalogs: f.catalogue_references ?? null,
        // The Material(s) / Technique(s) line as the record writes it, which
        // legacy prints: one entry, in the language's own spelling. Same shape
        // as Islamic Art's.
        materials: f.materials ? [f.materials] : [],
        // The keywords column as the record writes it, same shape.
        keywords: f.keywords ? [f.keywords] : [],
        author: ownRow.author_name,
        copy_editor: ownRow.copy_editor_name,
        translator: ownRow.translator_name,
        translation_copy_editor: ownRow.translation_copy_editor_name,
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
    // Embedded detail texts ship in the same per-language files, keyed by the
    // detail's id — a consumer looks up parent.details[i].id in the loaded
    // language map to render the Special Features section.
    for (const [detailId, langMap] of detailTransMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {})
        byLang.get(langCode)![detailId] = this.stripNulls(fields)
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
      const credits = pictureCredits(t)
      picTransMap.get(t.picture_id)![code] = {
        caption: t.caption,
        photographer: credits.photographer,
        copyright: credits.copyright,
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
        // The picture's type tag: 'plan', 'security', or null for a photo.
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
    const draftCollections = await loadDraftCollectionIds((sql, params) =>
      this.db.query(sql, params)
    )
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
    for (const link of itemItemLinks) {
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

    // parent item_id -> embedded details[] entries
    const detailEntryMap = new Map<string, DetailEntry[]>()
    for (const [parentId, children] of detailsByParent) {
      detailEntryMap.set(
        parentId,
        children.map(d => ({
          id: d.id,
          internal_name: d.internal_name,
          backward_compatibility: d.backward_compatibility,
          display_order: d.display_order,
          images: imageMap.get(d.id) ?? [],
          artist_names: artistMap.get(d.id) ?? [],
          languages: Object.keys(detailTransMap.get(d.id) ?? {}).sort(),
        }))
      )
    }
    if (embeddedDetails.length > 0) {
      this.logger.info(
        `Embedded ${embeddedDetails.length} monument detail(s) on ${detailsByParent.size} parent item(s)`
      )
    }

    // Legacy's "Related exhibition trails", on the Baroque Art site's own
    // sheet: a mini-site's package has none.
    const exhibitionTrails = scope ? null : await trailsByItem(this.db, itemIds)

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
      details: detailEntryMap.get(item.id) ?? [],
      languages: Object.keys(translationMap.get(item.id) ?? {}).sort(),
      ...(exhibitionTrails ? { exhibition_trails: exhibitionTrails.get(item.id) ?? [] } : {}),
    }))

    await this.writeJson('items.json', output)
    this.logger.success(`items.json (${output.length} items)`)

    return { file: 'items.json', count: output.length }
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

/** A monument detail child item, before embedding on its parent. */
export interface DetailRow {
  id: string
  internal_name: string
  backward_compatibility: string | null
  parent_id: string | null
  display_order: number | null
}

interface DetailTranslationRow {
  item_id: string
  language_id: string
  context_id: string
  name: string
  description: string | null
  dates: string | null
  location: string | null
  artist: string | null
}

/** One embedded details[] entry on a parent item. */
interface DetailEntry {
  id: string
  internal_name: string
  backward_compatibility: string | null
  display_order: number | null
  images: ImageEntry[]
  artist_names: string[]
  languages: string[]
}

/**
 * Assigns each detail to its parent item, by the detail's own parent_id, when
 * that parent is in the export. Details whose parent is not are returned as
 * orphans — the caller must drop them, never export them parent-less.
 */
export function resolveDetailParents(
  details: DetailRow[],
  parents: { id: string }[]
): { byParent: Map<string, DetailRow[]>; orphans: DetailRow[] } {
  const parentIds = new Set(parents.map(p => p.id))
  const byParent = new Map<string, DetailRow[]>()
  const orphans: DetailRow[] = []
  for (const detail of details) {
    if (detail.parent_id === null || !parentIds.has(detail.parent_id)) {
      orphans.push(detail)
      continue
    }
    if (!byParent.has(detail.parent_id)) byParent.set(detail.parent_id, [])
    byParent.get(detail.parent_id)!.push(detail)
  }
  return { byParent, orphans }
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
