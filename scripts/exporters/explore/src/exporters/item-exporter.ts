import type { ExportResult } from "../core/types.js";
import { languageKeyer, rekeyIfMap } from "../core/language-keys.js";
import { BaseExporter } from "./base-exporter.js";
import {
  dropItemColumnFields,
  itemColumnFields,
  itemColumnFieldsSelect,
  pictureCredits,
  pictureCreditsSelect,
} from '../../../shared/item-columns.mjs';
import { VISIT_INFORMATION_COLUMN, visitInformationFields, visitInformationSelect } from '../../../shared/visit-information.mjs';
import { orderRelatedLinks } from '../../../shared/related-order.mjs';
import { itemIdShipped, loadDraftCollectionIds, loadDraftItemIds, textShipped } from '../../../shared/drafts.mjs';
import { resolveItemSites } from '../../../shared/sites.mjs';
import { recordSource } from "../core/sources.js";

/** The credit columns, shipped as `author`, `copy_editor`, `translator`, `translation_copy_editor`. */
const CREDIT_COLUMNS = new Set([
  "author_credit",
  "copy_editor_credit",
  "translator_credit",
  "translation_copy_editor_credit",
]);

/** The item texts' `extra` keys whose value is keyed by language. */
const LANGUAGE_KEYED_EXTRA = new Set([
  "structured_bibliography",
  "disabled_structured_bibliography",
]);

// The credits are the text's own lines as written (author_credit and its three
// siblings): the live Explore front end (explore-client, fed by explore-api)
// prints preparedBy, copyEditedBy, translationBy and translationCopyEditedBy
// as written, for borrowed monuments too, and never an author list. No
// Author link is a fallback (pass 6, N6). The linked Authors' CVs are kept
// apart (`credit_cvs`): explore-client shows a borrowed Sharing History
// monument's authors' CVs on hover over the credit.
interface ItemRow {
  id: string;
  type: string;
  internal_name: string;
  backward_compatibility: string | null;
  parent_id: string | null;
  partner_id: string | null;
  country_id: string | null;
  collection_id: string | null;
  project_id: string | null;
  owner_reference: string | null;
  mwnf_reference: string | null;
  start_date: number | null;
  end_date: number | null;
  display_order: number | null;
  latitude: string | null;
  longitude: string | null;
}

interface ItemTranslationRow {
  item_id: string;
  language_id: string;
  context_id: string;
  name: string;
  alternate_name: string | null;
  description: string | null;
  type: string | null;
  holder: string | null;
  owner: string | null;
  initial_owner: string | null;
  dates: string | null;
  location: string | null;
  dimensions: string | null;
  place_of_production: string | null;
  method_for_datation: string | null;
  method_for_provenance: string | null;
  provenance: string | null;
  obtention: string | null;
  bibliography: string | null;
  extra: unknown;
  translation_id: string;
  own_author_credit: string | null;
  own_copy_editor_credit: string | null;
  own_translator_credit: string | null;
  own_translation_copy_editor_credit: string | null;
}

interface CreditCvRow {
  item_translation_id: string;
  name: string;
  curriculum: string;
}

interface PictureItemRow {
  picture_id: string;
  item_id: string; // parent_id
  display_order: number | null;
  path: string;
  alt_text: string | null;
}

interface PictureTranslationRow {
  picture_id: string;
  language_id: string;
  caption: string | null; // description field on picture item translations
  extra: unknown;
  photographer?: string | null; // pictureCredits: the image's, or the text's own
  copyright?: string | null;
}

interface ItemDynastyRow {
  item_id: string;
  dynasty_id: string;
}

interface ItemItemLinkRow {
  source_id: string;
  target_id: string;
  display_order: number;
  target_internal_name: string | null;
  language_id: string;
  justification: string | null;
}

interface ItemTagRow {
  item_id: string;
  tag: string;
  category: string | null;
}

interface ItemGlossaryRow {
  item_id: string;
  glossary_id: string;
}

interface ItemArtistRow {
  item_id: string;
  name: string;
}

interface ItemMediaRow {
  item_id: string;
  language_id: string | null;
  type: string;
  title: string;
  description: string | null;
  url: string;
}

interface ItemThgGalleryRow {
  item_id: string;
  collection_id: string;
  name: string | null;
  internal_name: string;
}

export class ItemExporter extends BaseExporter {
  getName(): string {
    return "Items";
  }

  async export(): Promise<ExportResult> {
    this.logger.info("Exporting items.json...");

    // The members of the shipped collections (core/scope.ts); pictures are
    // exported as images on their parent, never as items.
    const scopeItemIds = this.scope.itemIds;
    const items =
      scopeItemIds.length === 0
        ? []
        : await this.db.query<ItemRow>(
            `SELECT id, type, internal_name, backward_compatibility,
                    CASE WHEN ${itemIdShipped('items.parent_id', 'dr_parent')} THEN items.parent_id END AS parent_id,
                    partner_id, country_id, collection_id, project_id,
                    owner_reference, mwnf_reference, start_date, end_date,
                    display_order, latitude, longitude
             FROM items
             WHERE id IN (${this.placeholders(scopeItemIds.length)})
               AND type IN ('object', 'monument', 'detail')
             ORDER BY type, display_order, internal_name, id`,
            scopeItemIds,
          );

    if (items.length === 0) {
      await this.writeJson("items.json", []);
      this.logger.warning("items.json (0 items)");
      return { file: "items.json", count: 0 };
    }

    const itemIds = items.map((i) => i.id);
    const itemPh = this.placeholders(itemIds.length);
    const langCodeMap = await this.buildLangCodeMap();
    const languageKey = languageKeyer(langCodeMap);

    const contextIds = this.context.contextIds;
    const contextPh = this.placeholders(contextIds.length);

    // Each item's "own" context — resolved via its project's context_id.
    // An item can have item_translations rows in more than one context (e.g. a
    // monument cross-cataloged under both ISL and EPM projects gets one row
    // per context, by design — contexts are additive, not overlapping
    // duplicates). Used below to know which row is the item's primary
    // translation vs. a secondary one.
    const itemProjectIds = [
      ...new Set(
        items.map((i) => i.project_id).filter((p): p is string => !!p),
      ),
    ];
    const itemOwnContext = new Map<string, string>();
    // Explore's own project (pass 11; legacy had none): the project whose
    // context is the Explore root's. Its records are Explore's, as a record
    // with no project is.
    const exploreProjectIds = new Set<string>();
    if (itemProjectIds.length > 0) {
      const projectRows = await this.db.query<{
        id: string;
        context_id: string | null;
      }>(
        `SELECT id, context_id FROM projects WHERE id IN (${this.placeholders(itemProjectIds.length)})`,
        itemProjectIds,
      );
      for (const p of projectRows) {
        if (p.context_id === this.scope.exploreContextId) exploreProjectIds.add(p.id);
      }
      const projectContextMap = new Map(
        projectRows
          .filter((p) => p.context_id)
          .map((p) => [p.id, p.context_id as string]),
      );
      for (const item of items) {
        const ctx = item.project_id
          ? projectContextMap.get(item.project_id)
          : undefined;
        if (ctx) itemOwnContext.set(item.id, ctx);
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
              ${itemColumnFieldsSelect('it')}, ${visitInformationSelect('it', 'item_id')},
              it.id AS translation_id,
              it.author_credit AS own_author_credit,
              it.copy_editor_credit AS own_copy_editor_credit,
              it.translator_credit AS own_translator_credit,
              it.translation_copy_editor_credit AS own_translation_copy_editor_credit
       FROM item_translations it
       WHERE it.item_id IN (${itemPh})
         AND it.context_id IN (${contextPh})
         AND ${textShipped('it')}
       ORDER BY it.item_id, it.context_id`,
      [...itemIds, ...contextIds],
    );
    // Each text's own columns and visit information, under the model's names
    // (pass 8, A13): no legacy key is selected or put back.
    const columnFields = new Map<ItemTranslationRow, Record<string, string>>();
    for (const t of translations) {
      const row = t as unknown as Record<string, unknown>;
      columnFields.set(t, { ...itemColumnFields(row), ...visitInformationFields(row) });
      Reflect.deleteProperty(row, VISIT_INFORMATION_COLUMN);
    }
    dropItemColumnFields(translations);

    // The linked Authors' CVs, per text, in the text's language: a name and
    // its curriculum, in credit order, each author once (first context).
    const creditCvs = new Map<string, { name: string; curriculum: string }[]>();
    const translationIds = translations.map((t) => t.translation_id);
    if (translationIds.length > 0) {
      const cvRows = await this.db.query<CreditCvRow>(
        `SELECT ita.item_translation_id, a.name, at.curriculum
         FROM item_translation_author ita
         JOIN item_translations itx ON itx.id = ita.item_translation_id
         JOIN authors a ON a.id = ita.author_id
         JOIN author_translations at ON at.author_id = a.id AND at.language_id = itx.language_id
         WHERE ita.item_translation_id IN (${this.placeholders(translationIds.length)})
           AND NULLIF(TRIM(at.curriculum), '') IS NOT NULL
         ORDER BY ita.item_translation_id, ita.display_order, a.name, at.context_id`,
        translationIds,
      );
      for (const row of cvRows) {
        const list = creditCvs.get(row.item_translation_id) ?? [];
        if (!list.some((cv) => cv.name === row.name)) list.push({ name: row.name, curriculum: row.curriculum });
        creditCvs.set(row.item_translation_id, list);
      }
    }

    // An item with no project is a Travels record or a monument native to
    // Explore: its own context is the one it is translated in besides
    // Explore's (Travels'), or Explore's when it has no other. So is an item
    // whose project's context holds none of its texts: a Travels record
    // carries its project (IAM, GPA) but is written in the Travels context.
    const exploreContextId = this.scope.exploreContextId;
    const otherContexts = new Map<string, string>();
    const translatedContexts = new Map<string, Set<string>>();
    for (const t of translations) {
      if (t.context_id !== exploreContextId && !otherContexts.has(t.item_id)) {
        otherContexts.set(t.item_id, t.context_id);
      }
      if (!translatedContexts.has(t.item_id))
        translatedContexts.set(t.item_id, new Set());
      translatedContexts.get(t.item_id)!.add(t.context_id);
    }
    for (const item of items) {
      const projectContext = itemOwnContext.get(item.id);
      if (
        !projectContext ||
        !translatedContexts.get(item.id)?.has(projectContext)
      ) {
        itemOwnContext.set(
          item.id,
          otherContexts.get(item.id) ?? exploreContextId,
        );
      }
    }

    // ── 2. Images via picture child items ────────────────────────────────────
    // Each image is a child item of type 'picture'. It carries:
    //   - items.display_order  → position in the gallery
    //   - item_images.path     → the file path
    //   - item_translations.description (caption, per language)
    //   - item_translations.extra JSON { photographer, copyright }
    // Drafts are dropped here, not in SQL: before the order ended on the ids
    // (pass 11) it had ties, and a different plan reordered an item's
    // pictures (M17 B3).
    const draftItemIds = await loadDraftItemIds((sql, params) => this.db.query(sql, params));
    const allPictureItems = (await this.db.query<
      PictureItemRow & { explore_picture: number }
    >(
      `SELECT pic.id AS picture_id, pic.parent_id AS item_id,
              pic.display_order, ii.path, ii.alt_text,
              (pic.project_id IS NULL
               OR pic.project_id IN (SELECT p.id FROM projects p WHERE p.context_id = ?)) AS explore_picture
       FROM items pic
       JOIN item_images ii ON ii.item_id = pic.id
       WHERE pic.type = 'picture'
         -- A custom exhibition photo is the exhibition's picture, not one of the item's own.
         AND NOT EXISTS (SELECT 1 FROM item_tag ct JOIN tags t ON t.id = ct.tag_id
                         WHERE ct.item_id = pic.id AND t.category = 'image-type' AND t.internal_name = 'custom exhibition picture')
         -- A picture legacy names without a file: its gallery shows nothing for it.
         AND ii.path <> ''
         AND pic.parent_id IN (${itemPh})
       ORDER BY pic.parent_id, pic.display_order, pic.id, ii.id`,
      [this.scope.exploreContextId, ...itemIds],
    )).filter((p) => !draftItemIds.has(p.picture_id) && !draftItemIds.has(p.item_id));
    // Legacy Explore shows a monument's Explore pictures (Explore's project, or none), and
    // only when it has none, the pictures of the record it points to (Monument::
    // getAllImages: Travels, then DIA, museums, SH). A record merged into the Travels
    // or DIA monument it points to carries both sets: it keeps Explore's alone.
    const withExplorePictures = new Set(
      allPictureItems
        .filter((p) => Number(p.explore_picture) === 1)
        .map((p) => p.item_id),
    );
    const pictureItems = allPictureItems.filter(
      (p) =>
        !withExplorePictures.has(p.item_id) || Number(p.explore_picture) === 1,
    );

    let pictureTranslations: PictureTranslationRow[] = [];
    if (pictureItems.length > 0) {
      const pictureIds = [...new Set(pictureItems.map((p) => p.picture_id))];
      pictureTranslations = (await this.db.query<PictureTranslationRow>(
        // Row order is unspecified; sorted so the `captions` key order below is
        // byte-identical across two exports of one database.
        `SELECT item_id AS picture_id, language_id, description AS caption, extra, ${pictureCreditsSelect('item_translations')}
         FROM item_translations
         WHERE item_id IN (${this.placeholders(pictureIds.length)}) AND ${textShipped('item_translations')}
         ORDER BY picture_id, language_id`,
        pictureIds,
      )).map((row) => ({ ...row, ...pictureCredits(row as unknown as Record<string, unknown>) }));
    }

    // ── 3. Dynasty, tag, glossary, artist, THG gallery, media, and item-item links ──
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
        itemIds,
      ),
      this.db.query<ItemTagRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        // The collation holds "Wood" and "wood" equal, so the binary order breaks that tie.
        `SELECT it2.item_id, t.description AS tag, t.category
         FROM item_tag it2
         JOIN tags t ON t.id = it2.tag_id
         WHERE it2.item_id IN (${itemPh})
         ORDER BY it2.item_id, t.description, t.description COLLATE utf8mb4_bin`,
        itemIds,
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
        itemIds,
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
        itemIds,
      ),
      // THG (Thematic Gallery) cross-references — a separate legacy project's
      // galleries that also feature this item, already linked via
      // ThgGalleryMwnf3{Object,Monument}Importer (phase-10) attaching the item
      // to the gallery's own `collection_item` row. THG's own collection tree
      // is intentionally never exported (out of scope, separate site) — this
      // is a lightweight lookup of the galleries and exhibitions under the
      // Thematic Galleries roots (purposes `galleries-root` and
      // `exhibitions-root` of that site's context), not a full THG export.
      this.db.query<ItemThgGalleryRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT ci.item_id, ci.collection_id, ct.title AS name, c.internal_name
         FROM collection_item ci
         JOIN collections c ON c.id = ci.collection_id
         LEFT JOIN collection_translations ct ON ct.collection_id = c.id AND ct.language_id = 'eng'
         WHERE ci.item_id IN (${itemPh})
           AND c.type IN ('gallery', 'exhibition')
           AND c.id IN (
             WITH RECURSIVE thg (id) AS (
               SELECT r.id FROM collections r
               WHERE r.purpose IN ('galleries-root', 'exhibitions-root')
                 AND r.context_id = (SELECT g.context_id FROM collections g WHERE g.purpose = 'galleries-root' LIMIT 1)
               UNION ALL
               SELECT child.id FROM collections child JOIN thg ON child.parent_id = thg.id
             )
             SELECT id FROM thg
           )
         ORDER BY ci.item_id, c.internal_name, c.id`,
        itemIds,
      ),
      // Audio/video media attached to items (links of type audio or video, M16 F3) — legacy
      // objects_video/monuments_video, already imported via ItemMediaImporter.
      this.db.query<ItemMediaRow>(
        `SELECT linkable_id AS item_id, language_id, type, title, description, url
         FROM links
         WHERE linkable_type = 'item' AND type IN ('audio', 'video')
           AND linkable_id IN (${itemPh})
         ORDER BY linkable_id, display_order, id`,
        itemIds,
      ),
      // Outgoing links only (source_id IN items). The legacy data model stores
      // directed links; fetching both directions and reversing doubles the list.
      // Justification texts are joined per link per language.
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
         ORDER BY iil.source_id, iil.target_id, iilt.language_id`,
        itemIds,
      ),
    ]);

    // ── Build maps ───────────────────────────────────────────────────────────

    // item_id -> lang_code -> translation fields
    // Group rows by item_id+language first: an item can have more than one
    // context row for the same language (own project context + e.g. EPM).
    // The own-context row supplies every field. Explore's row, when it is not
    // the own one, ships apart as `explore`; any other context's row adds
    // nothing (decision A1: no EPM copies, each text in its own context).
    const translationsByItemLang = new Map<string, ItemTranslationRow[]>();
    for (const t of translations) {
      const code = langCodeMap.get(t.language_id);
      if (!code) continue;
      const key = `${t.item_id}\u0000${code}`;
      if (!translationsByItemLang.has(key)) translationsByItemLang.set(key, []);
      translationsByItemLang.get(key)!.push(t);
    }

    const translationMap = new Map<
      string,
      Record<string, Record<string, unknown>>
    >();
    for (const [key, rows] of translationsByItemLang) {
      const sep = key.indexOf("\u0000");
      const itemId = key.slice(0, sep);
      const code = key.slice(sep + 1);

      // The item's own row carries its content: a resolved monument's is its
      // source database's. Explore's row, when it is not the own one, is
      // Explore's name for it and, now and then, Explore's own texts: it is
      // shipped apart, as `explore`, and never counts as a second source.
      const ownContext = itemOwnContext.get(itemId);
      const ownRow =
        (ownContext
          ? rows.find((r) => r.context_id === ownContext)
          : undefined) ?? rows[0]!;
      const exploreRow =
        ownRow.context_id === exploreContextId
          ? undefined
          : rows.find((r) => r.context_id === exploreContextId);

      // Fields without a dedicated column live in item_translations.extra
      // JSON; the importers store an item-type-dependent set there. Spread
      // every extra key into the translation output, letting dedicated
      // columns win on collision.
      const extra = ownRow.extra
        ? (parseJson(ownRow.extra) as Record<string, unknown> | null)
        : null;

      if (!translationMap.has(itemId)) translationMap.set(itemId, {});
      const fields: Record<string, unknown> = {
        name: ownRow.name,
        alternate_name: ownRow.alternate_name,
        description: ownRow.description,
        // The own text's `short_description` column comes with the columns
        // below (decision A1; pass 8, A13). No other context's text stands in
        // for it: the site crops the description where it is empty.
        type: ownRow.type,
        holder: ownRow.holder,
        owner: ownRow.owner,
        initial_owner: ownRow.initial_owner,
        dates: ownRow.dates,
        location: ownRow.location,
        dimensions: ownRow.dimensions,
        place_of_production: ownRow.place_of_production,
        method_for_datation: ownRow.method_for_datation,
        method_for_provenance: ownRow.method_for_provenance,
        provenance: ownRow.provenance,
        obtention: ownRow.obtention,
        bibliography: ownRow.bibliography,
        author: ownRow.own_author_credit,
        copy_editor: ownRow.own_copy_editor_credit,
        translator: ownRow.own_translator_credit,
        translation_copy_editor: ownRow.own_translation_copy_editor_credit,
        credit_cvs: creditCvs.get(ownRow.translation_id) ?? null,
      };
      // The text's own columns and visit information under the model's names;
      // the four credit columns ship above as author, copy_editor, … .
      for (const [k, v] of Object.entries(columnFields.get(ownRow) ?? {})) {
        if (!CREDIT_COLUMNS.has(k) && fields[k] == null) fields[k] = v;
      }
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          // The record's own credit columns, which only the galleries print.
          if (k === "credits_as_written") continue;
          // The bibliographies are keyed by language, written as the package writes it (#2394).
          if (fields[k] == null)
            fields[k] = LANGUAGE_KEYED_EXTRA.has(k)
              ? rekeyIfMap(v, languageKey)
              : v;
        }
      }
      if (exploreRow) {
        const explore = this.stripNulls({
          name: exploreRow.name,
          description: exploreRow.description,
          ...((parseJson(exploreRow.extra) as Record<string, unknown> | null) ??
            {}),
          ...Object.fromEntries(
            Object.entries(columnFields.get(exploreRow) ?? {}).filter(([k]) => !CREDIT_COLUMNS.has(k)),
          ),
        });
        if (Object.keys(explore).length > 0) fields["explore"] = explore;
      }
      translationMap.get(itemId)![code] = fields;
    }

    // Write one translations/items.{lang}.json per language (null fields omitted)
    const byLang = new Map<string, Record<string, unknown>>();
    for (const [itemId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {});
        byLang.get(langCode)![itemId] = this.stripNulls(fields);
      }
    }
    await this.writeTranslationFiles("items", byLang);

    // picture_id -> lang_code -> { caption, photographer, copyright }
    const picTransMap = new Map<
      string,
      Record<
        string,
        {
          caption: string | null;
          photographer: string | null;
          copyright: string | null;
        }
      >
    >();
    for (const t of pictureTranslations) {
      if (!picTransMap.has(t.picture_id)) picTransMap.set(t.picture_id, {});
      const code = langCodeMap.get(t.language_id);
      if (!code) continue;
      picTransMap.get(t.picture_id)![code] = {
        caption: t.caption,
        photographer: t.photographer ?? null,
        copyright: t.copyright ?? null,
      };
    }

    // item_id -> images[] (built from picture children)
    const imageMap = new Map<string, ImageEntry[]>();
    for (const pic of pictureItems) {
      if (!imageMap.has(pic.item_id)) imageMap.set(pic.item_id, []);
      const perLang = picTransMap.get(pic.picture_id) ?? {};

      // Legacy keeps a picture's credits per language, like its caption, and prints only the
      // page language's. The flat photographer/copyright (first language found) stay for the
      // viewers that don't read the per-language maps yet.
      const firstLang = Object.values(perLang)[0];

      // Captions and credits keyed by lang code — skip langs with no text
      const captions: Record<string, string> = {};
      const photographers: Record<string, string> = {};
      const copyrights: Record<string, string> = {};
      for (const [lang, t] of Object.entries(perLang)) {
        if (t.caption) captions[lang] = t.caption;
        if (t.photographer) photographers[lang] = t.photographer;
        if (t.copyright) copyrights[lang] = t.copyright;
      }

      imageMap.get(pic.item_id)!.push({
        url: this.imageUrl(pic.path),
        display_order: pic.display_order,
        captions,
        photographers,
        copyrights,
        photographer: firstLang?.photographer ?? null,
        copyright: firstLang?.copyright ?? null,
      });
    }

    // item_id -> dynasty_ids[]
    const dynastyMap = new Map<string, string[]>();
    for (const link of dynastyLinks) {
      if (!dynastyMap.has(link.item_id)) dynastyMap.set(link.item_id, []);
      dynastyMap.get(link.item_id)!.push(link.dynasty_id);
    }

    // item_id -> tags[], and the Explore filters among them (category
    // `filter`): the by-country page narrows a country's monuments by those.
    const tagMap = new Map<string, string[]>();
    const filterMap = new Map<string, string[]>();
    for (const link of tagLinks) {
      if (!tagMap.has(link.item_id)) tagMap.set(link.item_id, []);
      tagMap.get(link.item_id)!.push(link.tag);
      if (link.category === "filter") {
        if (!filterMap.has(link.item_id)) filterMap.set(link.item_id, []);
        filterMap.get(link.item_id)!.push(link.tag);
      }
    }

    // item_id -> glossary_ids[]
    const glossaryMap = new Map<string, string[]>();
    for (const link of glossaryLinks) {
      if (!glossaryMap.has(link.item_id)) glossaryMap.set(link.item_id, []);
      glossaryMap.get(link.item_id)!.push(link.glossary_id);
    }

    // item_id -> artist_names[]
    const artistMap = new Map<string, string[]>();
    for (const link of artistLinks) {
      if (!artistMap.has(link.item_id)) artistMap.set(link.item_id, []);
      artistMap.get(link.item_id)!.push(link.name);
    }

    // item_id -> thg_galleries[]
    // A draft gallery (or one under a draft) is on no site: not listed (M17 B3).
    const draftCollections = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params));
    const thgGalleryMap = new Map<string, { name: string }[]>();
    for (const row of thgGalleryLinks) {
      if (draftCollections.has(row.collection_id)) continue;
      if (!thgGalleryMap.has(row.item_id)) thgGalleryMap.set(row.item_id, []);
      thgGalleryMap
        .get(row.item_id)!
        .push({ name: row.name ?? row.internal_name });
    }

    // item_id -> media[] (audio/video)
    const mediaMap = new Map<string, MediaEntry[]>();
    for (const m of mediaRows) {
      if (!mediaMap.has(m.item_id)) mediaMap.set(m.item_id, []);
      mediaMap.get(m.item_id)!.push({
        type: m.type,
        title: m.title,
        description: m.description,
        url: m.url,
        language: m.language_id
          ? (langCodeMap.get(m.language_id) ?? null)
          : null,
      });
    }

    // item_id -> related item entries (outgoing links only; only targets present in this export)
    // source_id -> target_id -> lang_code -> justification text
    const itemIdSet = new Set(itemIds);
    const relatedMap = new Map<string, string[]>();
    const justificationMap = new Map<
      string,
      Map<string, Record<string, string>>
    >();
    for (const link of orderRelatedLinks(itemItemLinks)) {
      if (!itemIdSet.has(link.target_id)) continue;
      if (!relatedMap.has(link.source_id)) relatedMap.set(link.source_id, []);
      const existing = relatedMap.get(link.source_id)!;
      if (!existing.includes(link.target_id)) existing.push(link.target_id);

      const code = langCodeMap.get(link.language_id);
      if (code && link.justification) {
        if (!justificationMap.has(link.source_id))
          justificationMap.set(link.source_id, new Map());
        const tgtMap = justificationMap.get(link.source_id)!;
        if (!tgtMap.has(link.target_id)) tgtMap.set(link.target_id, {});
        tgtMap.get(link.target_id)![code] = link.justification;
      }
    }

    // Pass 3: where each record comes from (`source`), from the sites that
    // show it and its project's home site, not from its legacy key.
    const showing = this.context.sites
      ? await resolveItemSites((sql, params) => this.db.query(sql, params), itemIds, this.context.sites)
      : new Map<string, { site: string }[]>();
    const homeSites = this.context.homeSites ?? new Map<string, string>();
    const output = items.map((item) => ({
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
      source: recordSource(
        item,
        (showing.get(item.id) ?? []).map((link) => link.site),
        item.project_id ? (homeSites.get(item.project_id) ?? null) : null,
        exploreProjectIds,
      ),
      start_date: item.start_date,
      end_date: item.end_date,
      latitude: item.latitude !== null ? parseFloat(item.latitude) : null,
      longitude: item.longitude !== null ? parseFloat(item.longitude) : null,
      images: imageMap.get(item.id) ?? [],
      dynasty_ids: dynastyMap.get(item.id) ?? [],
      related_items: (relatedMap.get(item.id) ?? []).map((targetId) => ({
        id: targetId,
        justifications: justificationMap.get(item.id)?.get(targetId) ?? {},
      })),
      tags: tagMap.get(item.id) ?? [],
      filters: filterMap.get(item.id) ?? [],
      glossary_ids: glossaryMap.get(item.id) ?? [],
      artist_names: artistMap.get(item.id) ?? [],
      thg_galleries: thgGalleryMap.get(item.id) ?? [],
      media: mediaMap.get(item.id) ?? [],
      languages: Object.keys(translationMap.get(item.id) ?? {}).sort(),
    }));

    await this.writeJson("items.json", output);
    this.logger.success(`items.json (${output.length} items)`);

    return { file: "items.json", count: output.length };
  }
}

interface ImageEntry {
  url: string;
  display_order: number | null;
  captions: Record<string, string>;
  photographers: Record<string, string>;
  copyrights: Record<string, string>;
  photographer: string | null;
  copyright: string | null;
}

interface MediaEntry {
  type: string;
  title: string;
  description: string | null;
  url: string;
  language: string | null;
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
function parseJson(raw: unknown): unknown | null {
  if (raw == null) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw as string) as unknown;
  } catch {
    return null;
  }
}
