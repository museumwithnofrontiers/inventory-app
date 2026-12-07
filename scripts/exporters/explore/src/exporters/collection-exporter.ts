import type { ExportResult } from '../core/types.js'
import { creditKey, loadCollectionCredits, withCollectionCredits } from '../../../shared/credits.mjs'
import { collectionColumnFields, collectionColumnFieldsSelect } from '../../../shared/collection-columns.mjs'
import { VISIT_INFORMATION_COLUMN, visitInformationFields, visitInformationSelect } from '../../../shared/visit-information.mjs'
import {
  groupExploreMonuments,
  loadExploreMonumentRelations,
  loadMuseumBuildings,
} from '../../../shared/explore-monuments.mjs'
import { recordSources } from '../../../shared/record-source.mjs'
import { restoreSiteTranslations, withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { type LanguageKey, languageKeyer } from '../core/language-keys.js'
import { PUBLICATION_PATH, siteLink, type Site } from '../../../shared/sites.mjs'
import { BaseExporter } from './base-exporter.js'
import { withCountryTextIds, withItineraryCountryIds, withScopeIds } from '../core/site-records.js'
import { loadModelRelations } from '../core/model-relations.js'

/**
 * A collection text's `extra` with the language of each theme's country text
 * (`country_texts[].langId`) as the package writes it (#2394), and, given the
 * country collections by ISO-3 id, each one's country collection
 * (`countryCollectionId`, pass 3; by `country_id` since pass 8, D5).
 * Exported for unit tests.
 */
export function collectionTextExtra(
  extra: unknown,
  languageKey: LanguageKey,
  countryCollections?: ReadonlyMap<string, string>
): unknown {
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
  return countryCollections ? withCountryTextIds(keyed, countryCollections) : keyed
}

/**
 * The root's `extra` with each Travel Book record (`explore_travel.books`)
 * that names its publication (`publication_id`, written by the importer)
 * linked to that publication's page on the Publications site, as
 * `publication: { site, path, url }` (M14 D5, #2539). A `read_more` that
 * the shared new-site rewrite places on a new site keeps its address; one it
 * can't place (legacy's `books_detail.php` links of the Italian and Spanish
 * texts, pass 10 N2) becomes that publication's page, from the record's
 * publication, never from a legacy book id. `placed(href)` says whether the
 * rewrite places an address. The tour teasers
 * (`explore_travel.tours`) stay as they are while travels.museumwnf.org
 * serves the tours (D-T4). Exported for unit tests.
 */
export function withPublicationLinks(
  extra: unknown,
  publications: Site | null,
  placed: (href: string) => boolean = () => true
): unknown {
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
        const id = isRecord(book) ? book['publication_id'] : null
        if (!isRecord(book) || typeof id !== 'string' || id === '') return book
        const publication = siteLink(publications, PUBLICATION_PATH, id)
        const texts = isRecord(book['texts'])
          ? Object.fromEntries(
              Object.entries(book['texts']).map(([lang, text]) => {
                const href = isRecord(text) ? text['read_more'] : null
                return typeof href === 'string' && href !== '' && !placed(href)
                  ? [lang, { ...(text as Record<string, unknown>), read_more: publication.url }]
                  : [lang, text]
              })
            )
          : undefined
        return { ...book, ...(texts ? { texts } : {}), publication }
      }),
    },
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * The root's `extra` with the travel layer ready to show: each
 * accommodation's category named in every language it has (`category_names`,
 * from `accommodation_categories`; pass 3, S12). The pictures ship as their
 * paths only: the site keeps its own copy of each (pass 8, D4), so no address
 * on the legacy media server ships. Exported for unit tests.
 */
export function withTravelDisplay(extra: unknown): unknown {
  if (!isRecord(extra) || !isRecord(extra['explore_travel'])) return extra
  const travel = extra['explore_travel']
  const accommodations = Array.isArray(travel['accommodations']) ? (travel['accommodations'] as unknown[]) : null
  if (!accommodations) return extra
  const categories = new Map(
    (Array.isArray(travel['accommodation_categories']) ? (travel['accommodation_categories'] as unknown[]) : [])
      .filter(isRecord)
      .map(category => [String(category['code']), category['names'] ?? null] as const)
  )
  return {
    ...extra,
    explore_travel: {
      ...travel,
      accommodations: accommodations.map(record => {
        if (!isRecord(record) || record['category'] == null) return record
        const names = categories.get(String(record['category']))
        return names ? { ...record, category_names: names } : record
      }),
    },
  }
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

/** A location's monument, as the package ships it (pass 10 M2). */
interface ShippedMonument {
  main: string
  related: string[]
  parts: string[]
  museum_ids: string[]
  position: { latitude: number; longitude: number; map_zoom: number | null } | null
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
 * Explore keeps its site records in `extra`, on the collection (the site
 * records on the root, `explore_itinerary` on an itinerary). A location ships
 * its monuments (`monuments`: each one's main record, related records, parts,
 * museums and position; `explore-monuments.mjs`, pass 10 M2), and an
 * itinerary's stop the location it stands in (`location_collection_id`): the
 * itinerary's location holding the record.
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
    // An address the shared new-site rewrite changes is one it places on a new site.
    const rewrite = this.context.newSiteLinks
    const placed = (href: string) => !rewrite || rewrite(href) !== href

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
            `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.extra
             FROM collection_item ci
             WHERE ci.collection_id IN (${colPh})
               AND ci.item_id IN (${itemPh})
             ORDER BY ci.collection_id, ci.display_order IS NULL, ci.display_order, ci.item_id`,
            [...collectionIds, ...this.scope.itemIds]
          ),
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
    // The site records name their pages by collection id, an itinerary its
    // countries and a theme its country texts by ISO-3 id (pass 6, G3–G5;
    // pass 8, D5): kept when they ship.
    const shipped = new Set(collectionIds)
    const shippedItems = new Set(this.scope.itemIds)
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
        extra: collectionTextExtra(extra, languageKey, countryCollections),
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

    // Pass 1: the relations as the model holds them, by id, beside the legacy
    // lists in `extra` (which go once the site reads these).
    const model = await loadModelRelations(this.db, collectionIds)

    // Each location's monuments, from the model (pass 10 M2, A10).
    const monuments = await this.locationMonuments(
      collections.filter(c => c.type === 'location').map(c => c.id),
      itemLinks
    )
    // The records each location's monuments hold, for an itinerary's stops.
    const locationRecords = new Map<string, Set<string>>()
    for (const [location, list] of monuments) {
      locationRecords.set(location, new Set(list.flatMap(m => [m.main, ...m.related, ...m.parts])))
    }

    const itemMap = new Map<string, Record<string, unknown>[]>()
    for (const link of itemLinks) {
      if (!itemMap.has(link.collection_id)) itemMap.set(link.collection_id, [])
      // A membership's place is its `display_order` (pass 1, I18): legacy's
      // `mn_order` copy no longer goes into `extra`.
      const extra = parseJson(link.extra) as Record<string, unknown> | null
      // An itinerary's stop stands in the first of the itinerary's locations
      // whose monuments hold the record.
      const location = byId.get(link.collection_id)?.type === 'location'
        ? undefined
        : (model.get(link.collection_id)?.related['location'] ?? []).find(id => locationRecords.get(id)?.has(link.item_id))
      itemMap.get(link.collection_id)!.push({
        id: link.item_id,
        display_order: link.display_order,
        ...(location ? { location_collection_id: location } : {}),
        ...(extra ? { extra } : {}),
      })
    }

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
            withTravelDisplay(withPublicationLinks(withSiteCollectionExtra(parseJson(c.extra), c.id), publications, placed)),
            shipped,
            shippedItems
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
        ...(c.type === 'location' ? { monuments: monuments.get(c.id) ?? [] } : {}),
      }))

    await this.writeJson('collections.json', output)
    this.logger.success(`collections.json (${output.length} collections)`)

    return { file: 'collections.json', count: output.length }
  }

  /**
   * Each location's monuments (`explore-monuments.mjs`): its main record, its
   * related records and parts that ship, the museums whose building is its
   * main or a related record, and its position, the first of those records
   * with coordinates.
   */
  private async locationMonuments(
    locationIds: string[],
    itemLinks: CollectionItemRow[]
  ): Promise<Map<string, ShippedMonument[]>> {
    const locations = new Set(locationIds)
    const members = itemLinks
      .filter(link => locations.has(link.collection_id))
      .map(link => ({ location: link.collection_id, item: link.item_id, order: link.display_order, source: null as string | null }))
    const out = new Map<string, ShippedMonument[]>()
    if (members.length === 0) return out
    const query = (sql: string, params?: (string | number | null)[]) => this.db.query(sql, params)
    const ids = [...new Set(members.map(m => m.item))]
    const sources = await recordSources(query, ids, this.context.sites ?? [], this.context.homeSites ?? new Map())
    for (const member of members) member.source = sources.get(member.item) ?? null
    const grouped = groupExploreMonuments(
      members,
      await loadExploreMonumentRelations(query, ids, this.scope.exploreContextId)
    )
    const shippedItems = new Set(this.scope.itemIds)
    const shippedMuseums = new Set(this.scope.museumIds)
    const museums = await loadMuseumBuildings(query, ids)
    const positions = new Map(
      (
        await this.db.query<{ id: string; latitude: string | null; longitude: string | null; map_zoom: number | null }>(
          `SELECT id, latitude, longitude, map_zoom FROM items WHERE id IN (${this.placeholders(ids.length)}) ORDER BY id`,
          ids
        )
      ).map(row => [row.id, row] as const)
    )
    for (const [location, list] of grouped) {
      out.set(
        location,
        list.map(monument => {
          const records = [monument.main, ...monument.related]
          const placed = records.map(id => positions.get(id)).find(p => p && p.latitude !== null && p.longitude !== null)
          return {
            main: monument.main,
            related: monument.related,
            parts: monument.parts.filter(id => shippedItems.has(id)),
            museum_ids: [...new Set(records.flatMap(id => museums.get(id) ?? []))].filter(id => shippedMuseums.has(id)),
            position: placed
              ? { latitude: parseFloat(placed.latitude!), longitude: parseFloat(placed.longitude!), map_zoom: placed.map_zoom }
              : null,
          }
        })
      )
    }
    return out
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
