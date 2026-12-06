import type { ExportResult } from '../core/types.js'
import { creditKey, loadCollectionCredits, withCollectionCredits } from '../../../shared/credits.mjs'
import { collectionColumnFields, collectionColumnFieldsSelect } from '../../../shared/collection-columns.mjs'
import { VISIT_INFORMATION_COLUMN, visitInformationFields, visitInformationSelect } from '../../../shared/visit-information.mjs'
import { exploreMonumentsSelect, restoreExploreMonuments } from '../../../shared/explore-monuments.mjs'
import { restoreSiteTranslations, withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { type LanguageKey, languageKeyer } from '../core/language-keys.js'
import { PUBLICATION_PATH, siteLink, type Site } from '../../../shared/sites.mjs'
import { BaseExporter } from './base-exporter.js'
import { legacyMediaUrl } from '../../../shared/legacy-media.mjs'
import {
  type LegacyPaths,
  legacyPaths,
  withCountryTextIds,
  withItineraryCountryIds,
  withScopeIds,
} from '../core/legacy-paths.js'
import { loadModelRelations } from '../core/model-relations.js'

/**
 * A collection text's `extra` with the language of each theme's country text
 * (`country_texts[].langId`) as the package writes it (#2394), and, given the
 * legacy paths, each one's country collection (`countryCollectionId`, pass 3).
 * Exported for unit tests.
 */
export function collectionTextExtra(extra: unknown, languageKey: LanguageKey, paths?: LegacyPaths): unknown {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra
  const texts = (extra as Record<string, unknown>).country_texts
  if (!Array.isArray(texts)) return extra
  const keyed = {
    ...(extra as Record<string, unknown>),
    country_texts: texts.map(entry =>
      entry && typeof entry === 'object' && typeof (entry as { langId?: unknown }).langId === 'string'
        ? { ...entry, langId: languageKey((entry as { langId: string }).langId) }
        : entry
    ),
  }
  return paths ? withCountryTextIds(keyed, paths) : keyed
}

/**
 * The root's `extra` with each Travel Book record (`explore_travel.books`)
 * that names its publication (`publication_id`, written by the importer)
 * linked to that publication's page on the Publications site, as
 * `publication: { site, path, url }` (M14 D5, #2539). The record's legacy
 * `read_more` address stays as legacy wrote it. The tour teasers
 * (`explore_travel.tours`) stay as they are while travels.museumwnf.org
 * serves the tours (D-T4). Exported for unit tests.
 */
export function withPublicationLinks(extra: unknown, publications: Site | null): unknown {
  if (!publications || !extra || typeof extra !== 'object' || Array.isArray(extra)) return extra
  const travel = (extra as Record<string, unknown>)['explore_travel']
  if (!travel || typeof travel !== 'object' || Array.isArray(travel)) return extra
  const books = (travel as Record<string, unknown>)['books']
  if (!Array.isArray(books)) return extra
  return {
    ...(extra as Record<string, unknown>),
    explore_travel: {
      ...(travel as Record<string, unknown>),
      books: books.map(book => {
        const id = book && typeof book === 'object' ? (book as Record<string, unknown>)['publication_id'] : null
        return typeof id === 'string' && id !== ''
          ? { ...(book as Record<string, unknown>), publication: siteLink(publications, PUBLICATION_PATH, id) }
          : book
      }),
    },
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * The root's `extra` with the travel layer ready to show (pass 3):
 * - B3: each picture still on the legacy media server also as an address,
 *   so the site needs no media host: a Travel Book's cover per language
 *   (`texts.<language>.cover_url`, the small size the book lists show), a
 *   tour's and an accommodation's picture (`image_url`, full size);
 * - S12: each accommodation's category named in every language it has
 *   (`category_names`, from `accommodation_categories`).
 * The paths and the category code stay. Exported for unit tests.
 */
export function withTravelDisplay(extra: unknown): unknown {
  if (!isRecord(extra) || !isRecord(extra['explore_travel'])) return extra
  const travel = extra['explore_travel']
  const list = (key: string): unknown[] | null => (Array.isArray(travel[key]) ? (travel[key] as unknown[]) : null)
  const categories = new Map(
    (list('accommodation_categories') ?? [])
      .filter(isRecord)
      .map(category => [String(category['code']), category['names'] ?? null] as const)
  )
  const withImage = (record: unknown): unknown =>
    isRecord(record) && legacyMediaUrl(record['image']) !== null
      ? { ...record, image_url: legacyMediaUrl(record['image']) }
      : record
  const out: Record<string, unknown> = { ...travel }
  const books = list('books')
  if (books) {
    out['books'] = books.map(book =>
      isRecord(book) && isRecord(book['texts'])
        ? {
            ...book,
            texts: Object.fromEntries(
              Object.entries(book['texts']).map(([language, texts]) => [
                language,
                isRecord(texts) && legacyMediaUrl(texts['cover']) !== null
                  ? { ...texts, cover_url: legacyMediaUrl(texts['cover'], 'small') }
                  : texts,
              ])
            ),
          }
        : book
    )
  }
  const tours = list('tours')
  if (tours) out['tours'] = tours.map(withImage)
  const accommodations = list('accommodations')
  if (accommodations) {
    out['accommodations'] = accommodations.map(record => {
      const shown = withImage(record)
      if (!isRecord(shown) || shown['category'] == null) return shown
      const names = categories.get(String(shown['category']))
      return names ? { ...shown, category_names: names } : shown
    })
  }
  return { ...extra, explore_travel: out }
}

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
  extra: unknown
  /** The text's own columns and visit information, under the model's names. */
  fields?: Record<string, string>
}

interface CollectionGlossaryRow {
  collection_id: string
  language_id: string
  context_id: string
  glossary_id: string
}

interface CollectionImageRow {
  collection_id: string
  path: string
  alt_text: string | null
  display_order: number
}

interface CollectionItemRow {
  collection_id: string
  item_id: string
  display_order: number | null
  extra: unknown
}

/**
 * collections.json: the Explore tree the scope resolved (core/scope.ts), in
 * its order — the root, its three sections, then themes, countries, regions,
 * locations, itineraries and sub-itineraries.
 *
 * Explore keeps its structure in `extra`, on the collection (the site
 * records on the root, `historical_background` on a location,
 * `explore_itinerary` on an itinerary) and on a membership
 * (`explore_monument_ids` on a location's monuments, an itinerary's per-monument
 * texts), so both are shipped as they are.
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
    const langCodeMap = await this.buildLangCodeMap()
    const languageKey = languageKeyer(langCodeMap)
    const publications = this.context.sites?.find(s => s.slug === 'publications') ?? null

    const [collections, translations, images, itemLinks, glossaryLinks] = await Promise.all([
      this.db.query<CollectionRow>(
        `SELECT id, type, purpose, internal_name, backward_compatibility, parent_id,
                display_order, country_id, latitude, longitude, map_zoom, extra
         FROM collections
         WHERE id IN (${colPh})`,
        collectionIds
      ),
      this.db.query<CollectionTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT collection_id, language_id, context_id, title, description, quote, url, extra,
         ${collectionColumnFieldsSelect('collection_translations')},
         ${visitInformationSelect('collection_translations', 'collection_id')}
         FROM collection_translations
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, language_id, context_id`,
        collectionIds
      ).then(rows =>
        // Each text's own columns and visit information under the model's
        // names (pass 8): no legacy key is selected or put back. A draft is
        // left out by the scope, so no legacy flag ships (A7).
        restoreSiteTranslations(
          rows.map(row => {
            const record = row as unknown as Record<string, unknown>
            const fields = { ...collectionColumnFields(record), ...visitInformationFields(record) }
            for (const column of [...Object.keys(collectionColumnFields(record)), VISIT_INFORMATION_COLUMN]) Reflect.deleteProperty(record, column)
            return { ...row, fields }
          })
        )
      ),
      this.db.query<CollectionImageRow>(
        `SELECT collection_id, path, alt_text, display_order
         FROM collection_images
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, display_order, path`,
        collectionIds
      ),
      this.scope.itemIds.length === 0
        ? Promise.resolve([] as CollectionItemRow[])
        : this.db.query<CollectionItemRow>(
            `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.extra, ${exploreMonumentsSelect('ci')}
             FROM collection_item ci
             WHERE ci.collection_id IN (${colPh})
               AND ci.item_id IN (${itemPh})
             ORDER BY ci.collection_id, ci.display_order IS NULL, ci.display_order, ci.item_id`,
            [...collectionIds, ...this.scope.itemIds]
          ).then(rows => restoreExploreMonuments(rows, { modelIds: true })),
      // The glossary terms each text links, per language and context (pass 3,
      // B4): the model's links (`collection_translation_spelling`), so the site
      // need not scan the whole glossary for spellings.
      this.db.query<CollectionGlossaryRow>(
        `SELECT DISTINCT ct.collection_id, ct.language_id, ct.context_id, gs.glossary_id
         FROM collection_translation_spelling cts
         JOIN collection_translations ct ON ct.id = cts.collection_translation_id
         JOIN glossary_spellings gs ON gs.id = cts.spelling_id
         WHERE ct.collection_id IN (${colPh})
         ORDER BY ct.collection_id, ct.language_id, ct.context_id, gs.glossary_id`,
        collectionIds
      ),
    ])
    const glossaryIds = new Map<string, string[]>()
    for (const link of glossaryLinks) {
      const key = creditKey(link.collection_id, link.language_id, link.context_id)
      if (!glossaryIds.has(key)) glossaryIds.set(key, [])
      glossaryIds.get(key)!.push(link.glossary_id)
    }
    const byId = new Map(collections.map(c => [c.id, c]))
    // The theme texts' country texts are keyed by legacy country code until
    // they are child collections (D5): the one legacy lookup left.
    const paths = legacyPaths(collectionIds.map(id => byId.get(id)).filter((c): c is CollectionRow => c !== undefined))
    // The site records name their pages by collection id, an itinerary its
    // countries by ISO-3 id (pass 6, G3–G5): kept when they ship.
    const shipped = new Set(collectionIds)
    const countryCollections = new Map<string, string>()
    for (const id of collectionIds) {
      const country = byId.get(id)?.country_id
      if (country && !countryCollections.has(country)) countryCollections.set(country, id)
    }

    // The collection credits are Contributors now (M16 I5); each translation's
    // `extra` gets them back under their keys, as the packages ship them.
    const credits = await loadCollectionCredits((sql, params) => this.db.query(sql, params), collectionIds)
    // The relations legacy kept as id lists (`location_ids`, `country_ids`,
    // `historical_background` and the like) ship by id only, in `related` and
    // `countries` below (pass 1, I16): no legacy list goes back into `extra`.
    // collection_id -> lang_code -> fields. A collection translated in two
    // contexts keeps the first row, the sort above deciding.
    const byLang = new Map<string, Record<string, unknown>>()
    for (const t of translations) {
      const extra = withCollectionCredits(
        parseJson(t.extra),
        credits.get(creditKey(t.collection_id, t.language_id, t.context_id))
      )
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      if (!byLang.has(code)) byLang.set(code, {})
      const entries = byLang.get(code)!
      if (entries[t.collection_id] !== undefined) continue
      const glossary = glossaryIds.get(creditKey(t.collection_id, t.language_id, t.context_id))
      entries[t.collection_id] = this.stripNulls({
        title: t.title,
        description: t.description,
        quote: t.quote,
        url: t.url,
        ...(t.fields ?? {}),
        extra: collectionTextExtra(extra, languageKey, paths),
        ...(glossary ? { glossary_ids: glossary } : {}),
      })
    }
    await this.writeTranslationFiles('collections', byLang)

    const imageMap = new Map<
      string,
      { url: string; alt_text: string | null; display_order: number }[]
    >()
    for (const img of images) {
      if (!imageMap.has(img.collection_id)) imageMap.set(img.collection_id, [])
      imageMap.get(img.collection_id)!.push({
        url: this.imageUrl(img.path),
        alt_text: img.alt_text,
        display_order: img.display_order,
      })
    }

    const itemMap = new Map<string, Record<string, unknown>[]>()
    for (const link of itemLinks) {
      if (!itemMap.has(link.collection_id)) itemMap.set(link.collection_id, [])
      // A membership's place is its `display_order` (pass 1, I18): legacy's
      // `mn_order` copy no longer goes into `extra`.
      const extra = parseJson(link.extra) as Record<string, unknown> | null
      itemMap.get(link.collection_id)!.push({
        id: link.item_id,
        display_order: link.display_order,
        ...(extra ? { extra } : {}),
      })
    }

    // Pass 1: the relations as the model holds them, by id, beside the legacy
    // lists in `extra` (which go once the site reads these).
    const model = await loadModelRelations(this.db, collectionIds)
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
        extra: withItineraryCountryIds(
          withScopeIds(
            withTravelDisplay(withPublicationLinks(withSiteCollectionExtra(parseJson(c.extra), c.id), publications)),
            shipped
          ),
          countryCollections
        ),
        related: Object.fromEntries(
          Object.entries(model.get(c.id)?.related ?? {})
            .map(([kind, ids]) => [kind, ids.filter(id => shipped.has(id))] as const)
            .filter(([, ids]) => ids.length > 0)
        ),
        countries: model.get(c.id)?.countries ?? [],
        images: imageMap.get(c.id) ?? [],
        items: itemMap.get(c.id) ?? [],
      }))

    await this.writeJson('collections.json', output)
    this.logger.success(`collections.json (${output.length} collections)`)

    return { file: 'collections.json', count: output.length }
  }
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

/**
 * The key order a MySQL JSON column gives an object (shorter keys first, then
 * by their bytes), so a rebuilt object reads as the stored one did.
 */
export function mysqlJsonOrder(object: Record<string, unknown>): Record<string, unknown> {
  const bytes = (key: string) => Buffer.from(key, 'utf8')
  const keys = Object.keys(object).sort((a, b) => {
    const ab = bytes(a)
    const bb = bytes(b)
    return ab.length - bb.length || Buffer.compare(ab, bb)
  })
  return Object.fromEntries(keys.map(key => [key, object[key]]))
}
