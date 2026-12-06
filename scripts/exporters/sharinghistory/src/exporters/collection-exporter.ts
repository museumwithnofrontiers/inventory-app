import type { ExportResult } from '../core/types.js'
import { creditKey, loadCollectionCredits, withCollectionCredits } from '../../../shared/credits.mjs'
import { collectionColumnFields, collectionColumnFieldsSelect } from '../../../shared/collection-columns.mjs'
import { mysqlJsonOrder } from '../../../shared/credits.mjs'
import { type LanguageKey, languageKeyer, rekeyIfMap, rekeyLanguages, rekeyNested } from '../core/language-keys.js'
import { loadMinisiteInstances } from '../minisite/instance.js'
import { BaseExporter } from './base-exporter.js'
import { itemShipped } from '../../../shared/drafts.mjs'
import { bibliographiesByLanguage } from '../../../shared/bibliography.mjs'

const SITE_KEY = 'sharinghistory'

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
  /** `collections.draft`: 1, 0 (mysql2 gives a number). */
  draft: number | boolean
}

/** Per-item caption/override fields, as pivoted from legacy EAV placement metadata. */
interface CollectionItemCaption {
  name?: string
  date?: string
  dynasty?: string
  location?: string
  museum?: string
  detail_name?: string
  justification?: string
}

/** Each caption field, in the order a caption lists them, and the placement text column it comes from. */
const CAPTION_COLUMNS: [keyof CollectionItemCaption, keyof PlacementText][] = [
  ['name', 'item_name'],
  ['date', 'item_date'],
  ['dynasty', 'item_dynasty'],
  ['location', 'item_location'],
  ['museum', 'item_museum'],
  ['detail_name', 'title'],
]

/** One language's placement text (`collection_item_translations`), as selected by `PLACEMENT_TEXTS`. */
interface PlacementText {
  lang: string
  title: string | null
  curator_justification: string | null
  partner_justification: string | null
  justification: string | null
  item_name: string | null
  item_date: string | null
  item_location: string | null
  item_museum: string | null
  item_dynasty: string | null
}

/** A placement's texts, one JSON list per placement row. */
const PLACEMENT_TEXTS = `(SELECT JSON_ARRAYAGG(JSON_OBJECT(
    'lang', cit.language_id, 'title', cit.title,
    'curator_justification', cit.curator_justification, 'partner_justification', cit.partner_justification,
    'justification', cit.justification, 'item_name', cit.item_name, 'item_date', cit.item_date,
    'item_location', cit.item_location, 'item_museum', cit.item_museum, 'item_dynasty', cit.item_dynasty))
  FROM collection_item_translations cit WHERE cit.collection_item_id = ci.id) AS texts`

interface CollectionTranslationRow {
  collection_id: string
  language_id: string
  context_id: string
  title: string
  description: string | null
  quote: string | null
  url: string | null
  /** The bibliography, entries a blank line apart (M3, pass 10). */
  bibliography: string | null
  extra: unknown
}

interface CollectionImageRow {
  id: string
  collection_id: string
  path: string
  alt_text: string | null
  display_order: number
  extra: unknown
}

/** One text of a collection image (`image_translations`): its caption and the history pages' picture lines. */
interface CollectionImageTextRow {
  image_id: string
  language_id: string
  caption: string | null
  name: string | null
  date: string | null
  museum: string | null
  location: string | null
}

const IMAGE_TEXT_FIELDS = ['caption', 'name', 'date', 'museum', 'location'] as const

interface CollectionImageTypeRow {
  collection_image_id: string
  type: string
}

interface CollectionItemRow {
  collection_id: string
  item_id: string
  display_order: number | null
  /** The placement's texts per language (`PLACEMENT_TEXTS`): a JSON list, or null for none. */
  texts?: unknown
  /** The variant number at its place (legacy `n2`; M16 C1, a column). */
  variant_order?: number | null
  /** The curator's flag (legacy `curator_status` Y/N; M16 C1, a column): 1, 0 or null. */
  curator_selected?: number | boolean | null
  /** The image of the picture item a theme or subtheme image places. */
  picture_path?: string | null
}

export class CollectionExporter extends BaseExporter {
  getName(): string {
    return 'Collections'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting collections.json...')

    // Collections are scoped to a project via its context_id.
    // All collections (root + exhibitions + themes + pages) for a project
    // share the same context_id as the project itself.
    const ph = this.placeholders(this.projectIds.length)
    const scope = this.context.scope

    // A mini-site's package holds its own subtree only.
    const collections = await this.db.query<CollectionRow>(
      `SELECT c.id, c.type, c.purpose, c.internal_name, c.backward_compatibility,
              c.parent_id, c.display_order, c.country_id, c.latitude, c.longitude, c.draft
       FROM collections c
       WHERE ${
         scope
           ? `c.id IN (${this.placeholders(scope.collectionIds.length)})`
           : `c.context_id IN (SELECT p.context_id FROM projects p WHERE p.id IN (${ph}))`
       }
       ORDER BY c.parent_id IS NOT NULL, c.display_order, c.internal_name`,
      scope ? scope.collectionIds : this.projectIds
    )

    if (collections.length === 0) {
      await this.writeJson('collections.json', [])
      this.logger.warning('collections.json (0 collections)')
      return { file: 'collections.json', count: 0 }
    }

    const collectionIds = collections.map(c => c.id)
    const colPh = this.placeholders(collectionIds.length)
    const langCodeMap = await this.buildLangCodeMap()
    const languageKey = languageKeyer(langCodeMap)

    const modelColumns = new Map<string, Record<string, unknown>>()
    const [allTranslations, images, imageTypes, imageTexts, itemLinks] = await Promise.all([
      this.db.query<CollectionTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT collection_id, language_id, context_id, title, description, quote, url, bibliography, extra,
         ${collectionColumnFieldsSelect('collection_translations')}
         FROM collection_translations
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, language_id`,
        collectionIds
      ).then(rows => {
        // The text columns under their own names (pass 3); nothing is put
        // back under a legacy key in `extra` (pass 6, N8/N9).
        for (const row of rows) modelColumns.set(translationKey(row), collectionColumnFields(row as unknown as Record<string, unknown>))
        return rows
      }),
      this.db.query<CollectionImageRow>(
        `SELECT id, collection_id, path, alt_text, display_order, extra
         FROM collection_images
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, display_order, id`,
        collectionIds
      ),
      // What each image is on the exhibition's pages (its home image, its
      // thumbnail, a partner logo…): its `image-type` tag, matched on the
      // tag's identity, as the DXA exporters match the logo tag.
      this.db.query<CollectionImageTypeRow>(
        `SELECT cit.collection_image_id, t.internal_name AS type
         FROM collection_image_tag cit
         JOIN tags t ON t.id = cit.tag_id
         JOIN collection_images ci ON ci.id = cit.collection_image_id
         WHERE ci.collection_id IN (${colPh}) AND t.category = 'image-type'
         ORDER BY cit.collection_image_id, t.internal_name`,
        collectionIds
      ),
      // Each image's own texts (pass 6, N8): its caption and the history
      // pages' picture lines, by the image's id.
      this.db.query<CollectionImageTextRow>(
        `SELECT it.image_id, it.language_id, it.caption, it.name, it.date, it.museum, it.location
         FROM image_translations it
         JOIN collection_images ci ON it.image_type = 'collection_image' AND it.image_id = ci.id
         WHERE ci.collection_id IN (${colPh})
         ORDER BY it.image_id, it.language_id`,
        collectionIds
      ),
      // Items in these collections from the project. An exhibition, theme or
      // subtheme image places the picture item legacy showed: it ships as its parent item,
      // with that picture's image (mergePlacements below). A placement of the
      // item itself shows the picture its `picture_item_id` names, if any.
      this.db.query<CollectionItemRow>(
        `SELECT ci.collection_id,
                IF(i.type = 'picture', i.parent_id, i.id) AS item_id,
                ci.display_order, ci.variant_order, ci.curator_selected, ${PLACEMENT_TEXTS},
                (SELECT ii.path FROM item_images ii
                 WHERE ii.item_id = IF(i.type = 'picture', i.id, ci.picture_item_id)
                 ORDER BY ii.display_order, ii.id LIMIT 1) AS picture_path
         FROM collection_item ci
         JOIN items i ON i.id = ci.item_id
         LEFT JOIN items parent ON parent.id = i.parent_id
         WHERE ci.collection_id IN (${colPh})
           AND ${itemShipped('i')}
           AND ((i.type IN ('object', 'monument', 'detail') AND i.project_id IN (${ph}))
             OR (i.type = 'picture' AND parent.type IN ('object', 'monument') AND parent.project_id IN (${ph})))
         ORDER BY ci.collection_id, ci.display_order, ci.variant_order, item_id`,
        [...collectionIds, ...this.projectIds, ...this.projectIds]
      ),
    ])

    // A draft collection (`collections.draft`) and its subtree ship as their
    // titles and placements only, `published: false`; their National Context
    // pages do not ship. The site's timeline still searches one of them, the
    // political context: its gallery lists the records the exhibition places.
    // Sharing History is the one exception to the shared rule that a draft
    // collection ships nowhere (shared/drafts.mjs, M17 B3).
    const unpublished = computeUnpublishedExhibitionSubtree(collections)
    const excludedIds = withinNationalContext(collections, unpublished)
    const hidden = new Set([...unpublished].filter(id => !excludedIds.has(id)))
    const publishedCollections = collections.filter(c => !excludedIds.has(c.id))
    const translations = allTranslations.filter(t => !excludedIds.has(t.collection_id))
    if (unpublished.size > 0) {
      this.logger.info(
        `Keeping titles and placements only of ${hidden.size} collection(s) under draft collections, excluding their ${excludedIds.size} National Context collection(s)`
      )
    }

    // An exhibition that is a mini-site of its own (inventory-app#2359)
    // keeps here only what this site shows of it: the titles of the
    // exhibition, its themes and its subthemes (the lists, the Permanent
    // Collection's exhibition filter, an item sheet's "on display in") and
    // which items each one places. Its texts, pictures, captions and
    // justifications are the mini-site's package's. Its National Context
    // collections are this site's own pages, not the mini-site's: they stay whole.
    const minisite = scope
      ? new Set<string>()
      : minisiteCollections(publishedCollections, loadMinisiteInstances(SITE_KEY).map(i => i.collectionId))
    if (minisite.size > 0) {
      this.logger.info(`Keeping titles and placements only of ${minisite.size} mini-site collection(s)`)
    }

    // collection_id -> lang_code -> fields
    // The collection credits are Contributors now (M16 I5); each translation's
    // `extra` gets them back under their keys, as the packages ship them.
    const credits = await loadCollectionCredits((sql, params) => this.db.query(sql, params), collectionIds)
    // Each collection's bibliographies by language (M3, pass 10): every text
    // of the collection ships them all, keyed by language, under
    // `extra.bibliography`, as the package did when the importer copied the
    // map into each text's `extra`.
    const bibliographies = new Map<string, Record<string, string[]>>()
    for (const [collectionId, texts] of groupBy(allTranslations, t => t.collection_id)) {
      const byLanguage = bibliographiesByLanguage(texts)
      if (Object.keys(byLanguage).length > 0) bibliographies.set(collectionId, byLanguage)
    }
    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    for (const t of translations) {
      const extra = withBibliographies(
        withCollectionCredits(parseJson(t.extra), credits.get(creditKey(t.collection_id, t.language_id, t.context_id))),
        bibliographies.get(t.collection_id)
      )
      if (!translationMap.has(t.collection_id)) translationMap.set(t.collection_id, {})
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      if (minisite.has(t.collection_id) || hidden.has(t.collection_id)) {
        translationMap.get(t.collection_id)![code] = { title: t.title }
        continue
      }
      translationMap.get(t.collection_id)![code] = {
        title: t.title,
        description: t.description,
        quote: t.quote,
        url: t.url,
        ...modelColumns.get(translationKey(t)),
        ...collectionCreditFields(credits.get(creditKey(t.collection_id, t.language_id, t.context_id))),
        ...(extra ? { extra: collectionTextExtra(extra, languageKey) } : {}),
      }
    }

    // Write one translations/collections.{lang}.json per language (null fields omitted)
    const byLang = new Map<string, Record<string, unknown>>()
    for (const [colId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {})
        byLang.get(langCode)![colId] = this.stripNulls(fields)
      }
    }
    await this.writeTranslationFiles('collections', byLang)

    // collection_id -> images[]
    const typeOf = new Map(imageTypes.map(row => [row.collection_image_id, row.type]))
    const textsOf = imageTextsById(imageTexts, langCodeMap)
    const imageMap = new Map<string, ReturnType<typeof buildCollectionImageEntry>[]>()
    for (const img of images) {
      if (minisite.has(img.collection_id) || hidden.has(img.collection_id)) continue
      if (!imageMap.has(img.collection_id)) imageMap.set(img.collection_id, [])
      imageMap
        .get(img.collection_id)!
        .push(buildCollectionImageEntry(img, typeOf.get(img.id) ?? null, this.imageUrl(img.path), textsOf.get(img.id)))
    }

    // collection_id -> items[]
    const imageUrlFn = (path: string) => this.imageUrl(path)
    const itemMap = new Map<string, ReturnType<typeof buildCollectionItemEntry>[]>()
    for (const link of itemLinks) {
      if (!itemMap.has(link.collection_id)) itemMap.set(link.collection_id, [])
      itemMap.get(link.collection_id)!.push(buildCollectionItemEntry(link, imageUrlFn, languageKey))
    }
    for (const [collectionId, entries] of itemMap) {
      const merged = mergePlacements(entries)
      itemMap.set(collectionId, minisite.has(collectionId) || hidden.has(collectionId) ? barePlacements(merged) : merged)
    }

    const output = publishedCollections.map(c => ({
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
      // false for an exhibition legacy did not list (show='n') and its themes.
      published: !hidden.has(c.id),
      images: imageMap.get(c.id) ?? [],
      items: itemMap.get(c.id) ?? [],
    }))

    await this.writeJson('collections.json', output)
    this.logger.success(`collections.json (${output.length} collections)`)

    return { file: 'collections.json', count: output.length }
  }
}

/**
 * Returns the ids of every draft collection (`collections.draft`) plus all of
 * its descendants (themes, pages). Exported for unit tests.
 */
export function computeUnpublishedExhibitionSubtree(
  collections: Pick<CollectionRow, 'id' | 'parent_id' | 'draft'>[]
): Set<string> {
  const excluded = new Set<string>(collections.filter(c => Boolean(c.draft)).map(c => c.id))
  if (excluded.size === 0) return excluded

  const childrenByParent = new Map<string, string[]>()
  for (const c of collections) {
    if (!c.parent_id) continue
    if (!childrenByParent.has(c.parent_id)) childrenByParent.set(c.parent_id, [])
    childrenByParent.get(c.parent_id)!.push(c.id)
  }
  const queue = [...excluded]
  while (queue.length > 0) {
    const id = queue.pop()!
    for (const childId of childrenByParent.get(id) ?? []) {
      if (!excluded.has(childId)) {
        excluded.add(childId)
        queue.push(childId)
      }
    }
  }
  return excluded
}

/**
 * The collections of the subtrees rooted at `rootIds` (the mini-sites'
 * exhibitions, their themes and subthemes), without the National Context
 * collections and what hangs from them. Exported for unit tests.
 */
export function minisiteCollections(
  collections: Pick<CollectionRow, 'id' | 'parent_id' | 'purpose'>[],
  rootIds: string[]
): Set<string> {
  const childrenByParent = new Map<string, Pick<CollectionRow, 'id' | 'purpose'>[]>()
  for (const c of collections) {
    if (!c.parent_id) continue
    if (!childrenByParent.has(c.parent_id)) childrenByParent.set(c.parent_id, [])
    childrenByParent.get(c.parent_id)!.push(c)
  }
  const present = new Set(collections.map(c => c.id))
  const found = new Set(rootIds.filter(id => present.has(id)))
  const queue = [...found]
  while (queue.length > 0) {
    const id = queue.pop()!
    for (const child of childrenByParent.get(id) ?? []) {
      if (found.has(child.id) || child.purpose === 'national-context') continue
      found.add(child.id)
      queue.push(child.id)
    }
  }
  return found
}

/**
 * Those of `ids` that are a National Context collection or lie under one.
 * Exported for unit tests.
 */
export function withinNationalContext(
  collections: Pick<CollectionRow, 'id' | 'parent_id' | 'purpose'>[],
  ids: Set<string>
): Set<string> {
  const byId = new Map(collections.map(c => [c.id, c]))
  const found = new Set<string>()
  for (const id of ids) {
    for (let node = byId.get(id); node; node = node.parent_id ? byId.get(node.parent_id) : undefined) {
      if (node.purpose === 'national-context') {
        found.add(id)
        break
      }
    }
  }
  return found
}

/**
 * A mini-site collection's placements as this site keeps them: each item
 * once, at its first position, without its picture, caption or
 * justifications, but with its relation's `curator_status`: legacy listed a
 * relation the curator had not confirmed ('N') nowhere on this site (an item
 * sheet's "on display in", the timeline's gallery). Exported for unit tests.
 */
export function barePlacements(
  entries: { id: string; display_order: number | null; curator_status?: string }[]
): { id: string; display_order: number | null; variant_order: null; curator_status?: string }[] {
  const seen = new Set<string>()
  const bare: { id: string; display_order: number | null; variant_order: null; curator_status?: string }[] = []
  for (const entry of entries) {
    if (seen.has(entry.id)) continue
    seen.add(entry.id)
    bare.push({
      id: entry.id,
      display_order: entry.display_order,
      variant_order: null,
      ...(entry.curator_status ? { curator_status: entry.curator_status } : {}),
    })
  }
  return bare
}

/**
 * One collections.json image entry. `type` is what the image is on the
 * exhibition's pages (its `image-type` tag: `home image`, `thumbnail`,
 * `portal image`, `logo`), and `link` where a partner logo leads (its
 * `extra.link`). Exported for unit tests.
 */
export function buildCollectionImageEntry(
  img: Pick<CollectionImageRow, 'id' | 'alt_text' | 'display_order' | 'extra'>,
  type: string | null,
  url: string,
  texts?: Record<string, Record<string, string>>
): { id: string; url: string; alt_text: string | null; display_order: number; type?: string; texts?: Record<string, Record<string, string>> } {
  return {
    id: img.id,
    url,
    alt_text: img.alt_text,
    display_order: img.display_order,
    ...(type ? { type } : {}),
    ...(texts && Object.keys(texts).length > 0 ? { texts } : {}),
  }
}

/**
 * Each collection image's texts by its id: `{ <language code>: { caption,
 * name, date, museum, location } }`, only the fields that hold a text, only
 * the languages the package ships (pass 6, N8: in place of the captions the
 * shared helper rebuilt by legacy key). Exported for unit tests.
 */
export function imageTextsById(
  rows: CollectionImageTextRow[],
  langCodeMap: ReadonlyMap<string, string>
): Map<string, Record<string, Record<string, string>>> {
  const out = new Map<string, Record<string, Record<string, string>>>()
  for (const row of rows) {
    const code = langCodeMap.get(row.language_id)
    if (!code) continue
    const fields: Record<string, string> = {}
    for (const field of IMAGE_TEXT_FIELDS) {
      const value = row[field]
      if (typeof value === 'string' && value.trim()) fields[field] = value
    }
    if (Object.keys(fields).length === 0) continue
    if (!out.has(row.image_id)) out.set(row.image_id, {})
    out.get(row.image_id)![code] = fields
  }
  return out
}

/**
 * A placement's caption per language, from its texts' columns: the item's
 * name, date, dynasty, location and museum as the placement writes them, and
 * the detail's name (`title`). Languages come in the order MySQL gives a JSON
 * object, keyed as the package writes them (#2394).
 */
function placementCaptions(texts: PlacementText[], languageKey: LanguageKey): Record<string, CollectionItemCaption> {
  const caption: Record<string, CollectionItemCaption> = {}
  for (const [field, column] of CAPTION_COLUMNS) {
    const byLanguage: Record<string, unknown> = {}
    for (const text of texts) if (typeof text[column] === 'string' && text[column]) byLanguage[text.lang] = text[column]
    for (const [key, value] of Object.entries(mysqlJsonOrder(byLanguage))) {
      const lang = languageKey(key)
      if (!caption[lang]) caption[lang] = {}
      caption[lang]![field] ??= value as string
    }
  }
  return caption
}

/**
 * A collection text's `extra` with the collection's bibliographies (M3, pass
 * 10) under `bibliography`, by language, in MySQL's key order; a list the
 * importer left in `extra` (no text in its language) is kept beside them.
 * With no bibliography, `extra` is returned as it came. Exported for unit tests.
 */
export function withBibliographies(extra: unknown, bibliographies: Record<string, string[]> | undefined): unknown {
  if (!bibliographies) return extra
  const base = extra && typeof extra === 'object' && !Array.isArray(extra) ? (extra as Record<string, unknown>) : {}
  const left = base['bibliography']
  const kept = left && typeof left === 'object' && !Array.isArray(left) ? (left as Record<string, unknown>) : {}
  return mysqlJsonOrder({ ...base, bibliography: mysqlJsonOrder({ ...kept, ...bibliographies }) })
}

/** Rows grouped by a key, in their order. */
function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const row of rows) {
    const list = out.get(key(row))
    if (list) list.push(row)
    else out.set(key(row), [row])
  }
  return out
}

/**
 * A collection text's `extra` with its language-keyed maps keyed by the
 * legacy code (#2394): the bibliographies (`bibliography`,
 * `disabled_bibliography`), and the captions and map texts
 * (`image_captions.{image}`, `map_descriptions.{map}`). Exported for unit tests.
 */
export function collectionTextExtra(extra: unknown, languageKey: LanguageKey): unknown {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra
  const out: Record<string, unknown> = { ...(extra as Record<string, unknown>) }
  for (const name of ['bibliography', 'disabled_bibliography']) {
    if (name in out) out[name] = rekeyIfMap(out[name], languageKey)
  }
  for (const name of ['image_captions', 'map_descriptions']) {
    if (name in out) out[name] = rekeyNested(out[name], languageKey)
  }
  return out
}

/**
 * Builds one collections.json item entry from a collection_item row and its
 * texts (`collection_item_translations`): the caption per language, and the
 * curator's and partner's justifications (Sharing History's hover cards).
 */
export function buildCollectionItemEntry(
  link: CollectionItemRow,
  imageUrlFn: (path: string) => string,
  languageKey: LanguageKey = key => key
): {
  id: string
  display_order: number | null
  variant_order: number | null
  image_url?: string
  caption?: Record<string, CollectionItemCaption>
  justifications?: Record<string, { partner: string | null; curator: string | null } | string>
  curator_status?: string
} {
  const parsed = parseJson(link.texts)
  const texts = (Array.isArray(parsed) ? parsed : []) as PlacementText[]
  const variantOrder = typeof link.variant_order === 'number' ? link.variant_order : null
  const caption = placementCaptions(texts, languageKey)

  // A language's justification: its single text where the placement has one,
  // else the curator's and the partner's.
  const byLanguage: Record<string, unknown> = {}
  for (const text of texts) {
    if (typeof text.justification === 'string') byLanguage[text.lang] = text.justification
    else if (text.curator_justification != null || text.partner_justification != null) {
      byLanguage[text.lang] = { curator: text.curator_justification ?? null, partner: text.partner_justification ?? null }
    }
  }
  const justifications = rekeyLanguages(mysqlJsonOrder(byLanguage), languageKey) as Record<
    string,
    { partner: string | null; curator: string | null } | string
  >
  // The package keeps legacy's Y/N; no flag (NULL) ships no key.
  const curatorStatus =
    link.curator_selected === null || link.curator_selected === undefined ? null : link.curator_selected ? 'Y' : 'N'

  return {
    id: link.item_id,
    display_order: link.display_order,
    variant_order: variantOrder,
    ...(link.picture_path ? { image_url: imageUrlFn(link.picture_path) } : {}),
    ...(Object.keys(caption).length > 0 ? { caption } : {}),
    ...(Object.keys(justifications).length > 0 ? { justifications } : {}),
    ...(curatorStatus ? { curator_status: curatorStatus } : {}),
  }
}

/**
 * One collection's entries, merged. A collection places an item twice over:
 * the rel_* table relates it (with the curator's and partner's
 * justification), and an image table shows one of its pictures at a position
 * (`image_url`, one entry per view). Each picture entry takes its item's
 * justification; a relation whose item a picture shows is then dropped, so an
 * item is listed once per picture it shows, or once. Exported for unit tests.
 */
export function mergePlacements<
  T extends {
    id: string
    image_url?: string
    justifications?: Record<string, unknown>
    curator_status?: string
  },
>(entries: T[]): T[] {
  const shown = new Set(entries.filter(e => e.image_url).map(e => e.id))
  const related = new Map(entries.filter(e => !e.image_url).map(e => [e.id, e]))
  return entries
    .filter(e => e.image_url || !shown.has(e.id))
    .map(e => {
      const relation = e.image_url ? related.get(e.id) : undefined
      if (!relation) return e
      return {
        ...e,
        ...(relation.justifications && !e.justifications ? { justifications: relation.justifications } : {}),
        ...(relation.curator_status && !e.curator_status ? { curator_status: relation.curator_status } : {}),
      }
    })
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

/** The key of one collection text: its collection, language and context. */
function translationKey(row: { collection_id: string; language_id: string; context_id?: string | null }): string {
  return `${row.collection_id}|${row.language_id}|${row.context_id ?? ''}`
}

/** The collection text's credits (Contributors) under their category, as top-level fields. */
export function collectionCreditFields(credits: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!credits) return {}
  return Object.fromEntries(Object.entries(credits).filter(([, value]) => value !== null && value !== undefined))
}
