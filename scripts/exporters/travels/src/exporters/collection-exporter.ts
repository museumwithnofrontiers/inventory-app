import { publicationLinks } from '../../../shared/links.mjs'
import { collectionColumnFields, collectionColumnFieldsSelect } from '../../../shared/collection-columns.mjs'
import { dropPlacementTexts, placementTexts, placementTextsSelect } from '../../../shared/placement-translations.mjs'
import type { PageLink } from '../../../shared/links.mjs'
import type { ExportResult } from '../core/types.js'
import { type LanguageKey, languageKeyer, rekeyLanguages } from '../core/language-keys.js'
import { TRAIL_TYPE } from '../core/scope.js'
import { BaseExporter, parseJson } from './base-exporter.js'
import { itemShipped } from '../../../shared/drafts.mjs'

interface CollectionRow {
  id: string
  type: string
  purpose: string | null
  internal_name: string
  backward_compatibility: string | null
  parent_id: string | null
  display_order: number | null
  country_id: string | null
  latitude: string | null
  longitude: string | null
  map_zoom: number | null
  days: number | null
  cover_item_id: string | null
  cover_image_id: string | null
  extra: unknown
}

interface CollectionTranslationRow {
  collection_id: string
  language_id: string
  context_id: string
  title: string
  description: string | null
  quote: string | null
  url: string | null
  subtitle: string | null
  introduction: string | null
  duration: string | null
  cover_caption: string | null
  extra: unknown
}

interface CollectionImageRow {
  collection_id: string
  path: string
  alt_text: string | null
  display_order: number
  language_id: string | null
}

interface CollectionItemRow {
  collection_id: string
  item_id: string
  display_order: number | null
  extra: unknown
  /** The placement's texts by language id (placementTextsSelect), set before the row is used. */
  texts?: Record<string, Record<string, string>>
}

interface CollectionPartnerRow {
  collection_id: string
  partner_id: string
  level: string | null
}

/**
 * A placement's texts (collection_item_translations) by language, keyed as the
 * package keys languages, under the model's names (`title`, `description`,
 * `caption`, `item_name` …). `{}` where it has none.
 */
export function placementTextsByLanguage(row: CollectionItemRow, languageKey: LanguageKey): Record<string, Record<string, string>> {
  return rekeyLanguages(row.texts ?? {}, languageKey)
}

/**
 * A trail entry: the item (a reference in references.json) and its texts in
 * the trail per language (the placement's `description` is legacy's
 * justification of it).
 */
export function trailEntry(row: CollectionItemRow, languageKey: LanguageKey): Record<string, unknown> {
  return {
    id: row.item_id,
    display_order: row.display_order,
    texts: placementTextsByLanguage(row, languageKey),
  }
}

/** The rows with their placement texts read (pass 6: no legacy key selected or read). */
function withPlacementTexts(rows: CollectionItemRow[]): CollectionItemRow[] {
  for (const row of rows) row.texts = placementTexts(row as unknown as Record<string, unknown>)
  return dropPlacementTexts(rows)
}

/**
 * collections.json: the Travels tree the scope resolved (core/scope.ts), in
 * its order — the root, the exhibition trails, their itineraries and the
 * itineraries' locations.
 *
 * Each membership in `items` keeps its `extra` (the model's own) and ships
 * its texts per language under the model's names (`texts`). An exhibition
 * trail also carries:
 * - `entries`: its own members, Islamic Art's objects and monuments, which
 *   ship as references (references.json), never as items, each with its
 *   `texts` in the trail;
 * - `partners`: the partners it links, its "Starting point" museum at level
 *   `partner`;
 * - `publications`: the publications that accompany it, each with its page on
 *   the Publications site.
 */
export class CollectionExporter extends BaseExporter {
  getName(): string {
    return 'Collections'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting collections.json...')

    const collectionIds = this.scope.collectionIds
    if (collectionIds.length === 0) {
      await this.writeJson('collections.json', [])
      this.logger.warning('collections.json (0 collections)')
      return { file: 'collections.json', count: 0 }
    }
    const colPh = this.placeholders(collectionIds.length)
    const itemPh = this.placeholders(this.scope.itemIds.length)
    const trailIds = this.scope.trailIds
    const trailPh = this.placeholders(trailIds.length)
    const langCodeMap = await this.buildLangCodeMap()
    const languageKey = languageKeyer(langCodeMap)

    const [collections, translations, images, itemLinks, entryRows, partnerRows, publicationRows] =
      await Promise.all([
        this.db.query<CollectionRow>(
          `SELECT id, type, purpose, internal_name, backward_compatibility, parent_id,
                  display_order, country_id, latitude, longitude, map_zoom, days, cover_item_id, cover_image_id, extra
           FROM collections
           WHERE id IN (${colPh})`,
          collectionIds
        ),
        this.db.query<CollectionTranslationRow>(
          // Row order is unspecified; sorted so two exports of one database are byte-identical.
          // The text columns ship under their own names (pass 3), not back
          // under legacy's `extra` keys; `extra` is the model's own.
          `SELECT collection_id, language_id, context_id, title, description, quote, url, extra,
           ${collectionColumnFieldsSelect('collection_translations')}
           FROM collection_translations
           WHERE collection_id IN (${colPh})
           ORDER BY collection_id, language_id, context_id`,
          collectionIds
        ),
        this.db.query<CollectionImageRow>(
          `SELECT collection_id, path, alt_text, display_order, language_id
           FROM collection_images
           WHERE collection_id IN (${colPh})
           ORDER BY collection_id, display_order, path`,
          collectionIds
        ),
        this.scope.itemIds.length === 0
          ? Promise.resolve([] as CollectionItemRow[])
          : this.db.query<CollectionItemRow>(
              // In display order (a location's monuments have legacy's order,
              // tr_monuments ORDER BY number, as their display order); the id
              // only keeps two exports of one database identical. No legacy
              // key is read (pass 6, D2).
              `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.extra, ${placementTextsSelect('ci')}
               FROM collection_item ci
               JOIN items i ON i.id = ci.item_id
               WHERE ci.collection_id IN (${colPh})
                 AND ci.item_id IN (${itemPh})
               ORDER BY ci.collection_id, ci.display_order IS NULL, ci.display_order, ci.item_id`,
              [...collectionIds, ...this.scope.itemIds]
            ).then(withPlacementTexts),
        this.scope.entryIds.length === 0
          ? Promise.resolve([] as CollectionItemRow[])
          : this.db.query<CollectionItemRow>(
              `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.extra, ${placementTextsSelect('ci')}
               FROM collection_item ci
               WHERE ci.collection_id IN (${trailPh})
                 AND ci.item_id IN (${this.placeholders(this.scope.entryIds.length)})
               ORDER BY ci.collection_id, ci.display_order IS NULL, ci.display_order, ci.item_id`,
              [...trailIds, ...this.scope.entryIds]
            ).then(withPlacementTexts),
        trailIds.length === 0
          ? Promise.resolve([] as CollectionPartnerRow[])
          : this.db.query<CollectionPartnerRow>(
              `SELECT collection_id, partner_id, level
               FROM collection_partner
               WHERE collection_id IN (${trailPh})
               ORDER BY collection_id, partner_id`,
              trailIds
            ),
        trailIds.length === 0
          ? Promise.resolve([] as { collection_id: string; publication_id: string }[])
          : this.db.query<{ collection_id: string; publication_id: string }>(
              `SELECT collection_id, publication_id
               FROM publication_collection
               WHERE collection_id IN (${trailPh})
               ORDER BY collection_id, display_order IS NULL, display_order, publication_id`,
              trailIds
            ),
      ])

    // The credits (Contributors) ship under `credits`, added by the display
    // stage; the relations are the collection's own fields. Neither goes back
    // into `extra` under legacy's keys (pass 3).
    // collection_id -> lang_code -> fields. A collection translated in two
    // contexts keeps the first row, the sort above deciding.
    const byLang = new Map<string, Record<string, unknown>>()
    for (const t of translations) {
      const extra = parseJson(t.extra)
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      if (!byLang.has(code)) byLang.set(code, {})
      const entries = byLang.get(code)!
      if (entries[t.collection_id] !== undefined) continue
      entries[t.collection_id] = this.stripNulls({
        title: t.title,
        description: t.description,
        quote: t.quote,
        url: t.url,
        ...collectionColumnFields(t as unknown as Record<string, unknown>),
        extra,
      })
    }
    await this.writeTranslationFiles('collections', byLang)

    // Each image's `language` (M4): the language it is made for (a trail's
    // cover or map, an itinerary's sketch, one file per language), or null
    // when it serves every language. The site shows a record's images in the
    // page language, else falls back by whole record. An image in a language
    // the package does not publish ships nowhere.
    const imageMap = new Map<string, { url: string; alt_text: string | null; display_order: number; language: string | null }[]>()
    for (const img of images) {
      const language = img.language_id ? (langCodeMap.get(img.language_id) ?? null) : null
      if (img.language_id && !language) continue
      if (!imageMap.has(img.collection_id)) imageMap.set(img.collection_id, [])
      imageMap.get(img.collection_id)!.push({
        url: this.imageUrl(img.path),
        alt_text: img.alt_text,
        display_order: img.display_order,
        language,
      })
    }

    // The cover image (collections.cover_image_id; M4, C6): a collection image
    // another collection owns, such as an itinerary's main picture that is one
    // of its locations' pictures. It ships when its owner ships.
    const shippedCollections = new Set(collectionIds)
    const coverImageIds = [...new Set(collections.map(c => c.cover_image_id).filter((id): id is string => !!id))]
    const coverImageRows =
      coverImageIds.length === 0
        ? []
        : await this.db.query<{ id: string; collection_id: string; path: string; alt_text: string | null }>(
            `SELECT id, collection_id, path, alt_text
             FROM collection_images
             WHERE id IN (${this.placeholders(coverImageIds.length)})
             ORDER BY id`,
            coverImageIds
          )
    const coverCollectionImage = new Map<string, { url: string; alt_text: string | null }>()
    for (const row of coverImageRows) {
      if (shippedCollections.has(row.collection_id))
        coverCollectionImage.set(row.id, { url: this.imageUrl(row.path), alt_text: row.alt_text })
    }

    // The cover item's picture (collections.cover_item_id; pass 8, D5): an
    // itinerary's main picture, the one legacy's itinerary list shows. Its
    // first image, when the item ships.
    const coverIds = [...new Set(collections.map(c => c.cover_item_id).filter((id): id is string => !!id))]
    const coverRows =
      coverIds.length === 0
        ? []
        : await this.db.query<{ item_id: string; path: string; alt_text: string | null }>(
            `SELECT ii.item_id, ii.path, ii.alt_text
             FROM item_images ii
             JOIN items i ON i.id = ii.item_id
             WHERE ii.item_id IN (${this.placeholders(coverIds.length)}) AND ${itemShipped('i')}
             ORDER BY ii.item_id, ii.display_order, ii.path`,
            coverIds
          )
    const coverImage = new Map<string, { url: string; alt_text: string | null }>()
    for (const row of coverRows) {
      if (!coverImage.has(row.item_id)) coverImage.set(row.item_id, { url: this.imageUrl(row.path), alt_text: row.alt_text })
    }

    const itemMap = new Map<string, Record<string, unknown>[]>()
    for (const link of itemLinks) {
      if (!itemMap.has(link.collection_id)) itemMap.set(link.collection_id, [])
      const extra = parseJson(link.extra)
      const texts = placementTextsByLanguage(link, languageKey)
      itemMap.get(link.collection_id)!.push({
        id: link.item_id,
        display_order: link.display_order,
        ...(extra ? { extra } : {}),
        ...(Object.keys(texts).length > 0 ? { texts } : {}),
      })
    }

    const entryMap = new Map<string, Record<string, unknown>[]>()
    for (const row of entryRows) {
      entryMap.set(row.collection_id, [...(entryMap.get(row.collection_id) ?? []), trailEntry(row, languageKey)])
    }
    const partnerMap = new Map<string, { id: string; level: string | null }[]>()
    for (const row of partnerRows) {
      partnerMap.set(row.collection_id, [
        ...(partnerMap.get(row.collection_id) ?? []),
        { id: row.partner_id, level: row.level },
      ])
    }
    const links = await publicationLinks(
      (sql, params) => this.db.query(sql, params),
      publicationRows.map(r => r.publication_id),
      this.sites
    )
    const linkById = new Map(links.map(l => [l.id, l]))
    const publicationMap = new Map<string, PageLink[]>()
    for (const row of publicationRows) {
      const link = linkById.get(row.publication_id)
      if (link) publicationMap.set(row.collection_id, [...(publicationMap.get(row.collection_id) ?? []), link])
    }

    const byId = new Map(collections.map(c => [c.id, c]))
    const output = collectionIds
      .map(id => byId.get(id))
      .filter((c): c is CollectionRow => c !== undefined)
      .map(c => ({
        id: c.id,
        type: c.type,
        purpose: c.purpose,
        internal_name: c.internal_name,
        backward_compatibility: c.backward_compatibility,
        parent_id: c.parent_id,
        country_id: c.country_id,
        display_order: c.display_order,
        latitude: c.latitude !== null ? parseFloat(c.latitude) : null,
        longitude: c.longitude !== null ? parseFloat(c.longitude) : null,
        map_zoom: c.map_zoom,
        days: c.days,
        extra: parseJson(c.extra),
        images: imageMap.get(c.id) ?? [],
        ...(c.cover_item_id && coverImage.has(c.cover_item_id)
          ? { cover_item_id: c.cover_item_id, cover_image: coverImage.get(c.cover_item_id) }
          : c.cover_image_id && coverCollectionImage.has(c.cover_image_id)
            ? { cover_image_id: c.cover_image_id, cover_image: coverCollectionImage.get(c.cover_image_id) }
            : {}),
        items: itemMap.get(c.id) ?? [],
        ...(c.type === TRAIL_TYPE
          ? {
              entries: entryMap.get(c.id) ?? [],
              partners: partnerMap.get(c.id) ?? [],
              publications: publicationMap.get(c.id) ?? [],
            }
          : {}),
      }))

    await this.writeJson('collections.json', output)
    this.logger.success(`collections.json (${output.length} collections)`)

    return { file: 'collections.json', count: output.length }
  }
}
