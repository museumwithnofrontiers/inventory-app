import type { ExportResult } from '../core/types.js'
import { creditKey, loadCollectionCredits } from '../../../shared/credits.mjs'
import { collectionColumnFields, collectionColumnFieldsSelect } from '../../../shared/collection-columns.mjs'
import { dropPlacementTexts, placementTexts, placementTextsSelect } from '../../../shared/placement-translations.mjs'
import { type LanguageKey, languageKeyer } from '../core/language-keys.js'
import { publishedLanguageCodes } from '../../../shared/iso-codes.mjs'
import { loadMinisiteInstances } from '../minisite/instance.js'
import { BaseExporter } from './base-exporter.js'
import { dropProjectRoots } from '../../../shared/project-roots.mjs'
import { itemIdShipped, itemShipped, loadDraftCollectionIds } from '../../../shared/drafts.mjs'

/** The site this exporter's own package is, as the mini-site instances name it. */
const SITE_KEY = 'islamicart'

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

const CAPTION_FIELD_MAP: Record<string, keyof CollectionItemCaption> = {
  item_name: 'name',
  item_date: 'date',
  item_dynasty: 'dynasty',
  item_location: 'location',
  item_museum: 'museum',
  detail_name: 'detail_name',
  detail_justification: 'justification',
}

/** One selectable detail sub-image of an item (e.g. a close-up of one part of a monument). */
interface CollectionItemDetailEntry {
  image_url: string | null
  caption?: Record<string, CollectionItemCaption>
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
  // The introduction and subtitle columns (collectionColumnFields), shipped
  // under their own names.
  own_introduction?: string | null
  own_subtitle?: string | null
}

interface CollectionGlossaryRow {
  collection_id: string
  language_id: string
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
  /** The variant number at its place (legacy `n2`; M16 C1, a column). */
  variant_order?: number | null
  /** For a detail view, the variant number of the view it details (M16 C1); null for a view of its own. */
  parent_variant_order?: number | null
  /** The image of the picture the placement shows, when it links one. */
  picture_path: string | null
  /** The placement's texts by language id, under the model's names (placementTexts). */
  texts?: Record<string, Record<string, string>>
}

export class CollectionExporter extends BaseExporter {
  getName(): string {
    return 'Collections'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting collections.json...')

    // The site's collections are its root collections and every collection
    // below them (src/core/site-tree.ts), whatever their context.
    const ph = this.placeholders(this.projectIds.length)
    const scope = this.context.scope

    // The project roots are left out (shared/project-roots.mjs, M16 J5): they
    // are the instance file's `root_collection_ids`.
    const rootIds = new Set<string>(scope ? [] : this.context.site.rootCollectionIds)

    // A mini-site's package holds its own subtree only.
    const inScope = scope ? scope.collectionIds : this.context.siteCollectionIds
    const collections = dropProjectRoots(
      await this.db.query<CollectionRow>(
        `SELECT c.id, c.type, c.purpose, c.internal_name, c.backward_compatibility,
                c.parent_id, c.display_order, c.country_id, c.latitude, c.longitude
         FROM collections c
         WHERE c.id IN (${this.placeholders(Math.max(inScope.length, 1))})
         ORDER BY c.parent_id IS NOT NULL, c.display_order, c.internal_name`,
        inScope.length > 0 ? inScope : ['']
      ),
      rootIds
    )

    if (collections.length === 0) {
      await this.writeJson('collections.json', [])
      this.logger.warning('collections.json (0 collections)')
      return { file: 'collections.json', count: 0 }
    }

    const collectionIds = collections.map(c => c.id)
    const colPh = this.placeholders(collectionIds.length)
    const langCodeMap = await this.buildLangCodeMap()
    const languageKey = languageKeyer(langCodeMap, new Set(publishedLanguageCodes().keys()))

    const [allTranslations, images, itemLinks, glossaryLinks] = await Promise.all([
      this.db.query<CollectionTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT collection_id, language_id, context_id, title, description, quote, url, extra,
         ${collectionColumnFieldsSelect('collection_translations')}
         FROM collection_translations
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, language_id`,
        collectionIds
      ).then(rows =>
        // Pass 6 (N1): the text columns under their own names only; no legacy
        // key is selected and nothing is put back into `extra`.
        rows.map(row => {
          const { introduction, subtitle } = collectionColumnFields(row as unknown as Record<string, unknown>)
          const {
            subtitle: _subtitle,
            introduction: _introduction,
            duration: _duration,
            cover_caption: _coverCaption,
            ...rest
          } = row as CollectionTranslationRow & Record<string, unknown>
          return { ...rest, own_introduction: introduction ?? null, own_subtitle: subtitle ?? null } as CollectionTranslationRow
        })
      ),
      this.db.query<CollectionImageRow>(
        `SELECT collection_id, path, alt_text, display_order
         FROM collection_images
         WHERE collection_id IN (${colPh})
         ORDER BY collection_id, display_order, id`,
        collectionIds
      ),
      // Items in these collections from the project. A placement names the
      // picture it shows (`picture_item_id`, the panel's "Picture shown"): it
      // ships as its item, with that picture's image. An imported exhibition
      // placement links the picture child item legacy showed instead: it ships
      // as its parent item, with that picture's image. A mini-site also ships
      // the custom photos placed with no item, each a picture of its own with
      // no parent.
      this.db.query<CollectionItemRow>(
        `SELECT ci.collection_id,
                IF(ci.picture_item_id IS NULL AND i.type = 'picture' AND i.parent_id IS NOT NULL, i.parent_id, i.id) AS item_id,
                ci.display_order, ci.variant_order, ci.parent_variant_order, ci.extra, ${placementTextsSelect('ci')},
                IF(ci.picture_item_id IS NOT NULL,
                   (SELECT ii.path FROM item_images ii WHERE ii.item_id = ci.picture_item_id
                    ORDER BY ii.display_order, ii.id LIMIT 1),
                   IF(i.type = 'picture',
                      (SELECT ii.path FROM item_images ii WHERE ii.item_id = i.id
                       ORDER BY ii.display_order, ii.id LIMIT 1),
                      NULL)) AS picture_path
         FROM collection_item ci
         JOIN items i ON i.id = ci.item_id
         LEFT JOIN items parent ON parent.id = i.parent_id
         WHERE ci.collection_id IN (${colPh})
           AND ${itemShipped('i')}
           AND (ci.picture_item_id IS NULL OR ${itemIdShipped('ci.picture_item_id', 'dr_picture')})
           AND ((i.type IN ('object', 'monument', 'detail') AND i.project_id IN (${ph}))
             OR (i.type = 'picture' AND parent.type IN ('object', 'monument') AND parent.project_id IN (${ph}))${
               scope ? `\n             OR (i.type = 'picture' AND i.parent_id IS NULL AND i.project_id IN (${ph}))` : ''
             })
         ORDER BY ci.collection_id, ci.display_order, ci.variant_order, ci.item_id`,
        [...collectionIds, ...this.projectIds, ...this.projectIds, ...(scope ? this.projectIds : [])]
      ),
      // The glossary terms each text links, per language: legacy linked a
      // text's own terms (its Glossary list), never every spelling it holds.
      this.db.query<CollectionGlossaryRow>(
        `SELECT DISTINCT ct.collection_id, ct.language_id, gs.glossary_id
         FROM collection_translation_spelling cts
         JOIN collection_translations ct ON ct.id = cts.collection_translation_id
         JOIN glossary_spellings gs ON gs.id = cts.spelling_id
         WHERE ct.collection_id IN (${colPh})
         ORDER BY ct.collection_id, ct.language_id, gs.glossary_id`,
        collectionIds
      ),
    ])
    // Pass 6 (N1): each placement's texts under the model's names; no legacy
    // key is selected (the collection's or the text's).
    for (const link of itemLinks) link.texts = placementTexts(link as unknown as Record<string, unknown>)
    dropPlacementTexts(itemLinks)
    const glossaryIds = new Map<string, string[]>()
    for (const link of glossaryLinks) {
      const key = `${link.collection_id} ${link.language_id}`
      if (!glossaryIds.has(key)) glossaryIds.set(key, [])
      glossaryIds.get(key)!.push(link.glossary_id)
    }

    // A draft collection and its subtree ship nowhere (shared/drafts.mjs,
    // M17 B3): unpublished exhibitions, and their theme and page subtrees,
    // stay in the inventory as the source of truth but don't ship.
    const excludedIds = new Set(
      [...(await loadDraftCollectionIds((sql, params) => this.db.query(sql, params)))].filter(id =>
        collectionIds.includes(id)
      )
    )
    const publishedCollections = collections.filter(c => !excludedIds.has(c.id))
    const translations = allTranslations.filter(t => !excludedIds.has(t.collection_id))
    if (excludedIds.size > 0) {
      this.logger.info(
        `Excluding ${excludedIds.size} draft collection(s) and their subtrees`
      )
    }

    // An exhibition that is a mini-site of its own (inventory-app#2359)
    // keeps here only what this site shows of it: its title (the exhibitions
    // list), its themes' titles and which items its pages place, in their
    // order (an item sheet's "on display in" link to the mini-site page).
    // Its texts, quotes, introduction, captions and pictures are the
    // mini-site's package's.
    const minisite = scope
      ? new Map<string, number>()
      : minisiteDepths(publishedCollections, loadMinisiteInstances(SITE_KEY).map(i => i.collectionId))
    if (minisite.size > 0) {
      this.logger.info(`Keeping titles and page placements only of ${minisite.size} mini-site collection(s)`)
    }

    // collection_id -> lang_code -> fields
    // The collection credits are Contributors now (M16 I5). The exhibition's
    // credits ship under their own name; `extra` is the translation's own
    // (pass 8, N10: no second copy of the credits in it).
    const credits = await loadCollectionCredits((sql, params) => this.db.query(sql, params), collectionIds)
    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    for (const t of translations) {
      const textCredits = credits.get(creditKey(t.collection_id, t.language_id, t.context_id))
      const extra = parseJson(t.extra)
      const depth = minisite.get(t.collection_id)
      if (depth !== undefined) {
        // A page's title is the mini-site's: the link names the exhibition and the theme.
        if (depth >= 2) continue
        const code = langCodeMap.get(t.language_id)
        if (!code) continue
        if (!translationMap.has(t.collection_id)) translationMap.set(t.collection_id, {})
        translationMap.get(t.collection_id)![code] = { title: t.title }
        continue
      }
      if (!translationMap.has(t.collection_id)) translationMap.set(t.collection_id, {})
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      translationMap.get(t.collection_id)![code] = {
        title: t.title,
        description: t.description,
        quote: t.quote,
        url: t.url,
        // Pass 3 (I-b2): the introduction and the subtitle under their inventory
        // names, for the mini-site layout to read instead of `extra.intro_text`
        // and `extra.subtitle`, which stay for comparison.
        introduction: t.own_introduction ?? null,
        subtitle: t.own_subtitle ?? null,
        // Pass 6 (I-b2): the exhibition's credits, a Contributor of the
        // collection, under their own name.
        exhibition_credits: textCredits?.['exhibition_credits'] ?? null,
        ...(extra ? { extra } : {}),
        ...(glossaryIds.has(`${t.collection_id} ${t.language_id}`)
          ? { glossary_ids: glossaryIds.get(`${t.collection_id} ${t.language_id}`) }
          : {}),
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
    const imageMap = new Map<
      string,
      { url: string; alt_text: string | null; display_order: number }[]
    >()
    for (const img of images) {
      if (minisite.has(img.collection_id)) continue
      if (!imageMap.has(img.collection_id)) imageMap.set(img.collection_id, [])
      imageMap.get(img.collection_id)!.push({
        url: this.imageUrl(img.path),
        alt_text: img.alt_text,
        display_order: img.display_order,
      })
    }

    // collection_id -> items[]
    const imageUrlFn = (path: string) => this.imageUrl(path)
    const itemMap = new Map<string, ReturnType<typeof buildCollectionItemEntry>[]>()
    for (const link of itemLinks) {
      const depth = minisite.get(link.collection_id)
      // Legacy's item sheet linked the pages that place an item, not an
      // exhibition's introduction: a mini-site page keeps its items, bare.
      if (depth !== undefined && depth < 2) continue
      if (!itemMap.has(link.collection_id)) itemMap.set(link.collection_id, [])
      const entries = itemMap.get(link.collection_id)!
      if (depth === undefined) {
        entries.push(buildCollectionItemEntry(link, imageUrlFn, languageKey))
      } else if (!entries.some(e => e.id === link.item_id)) {
        entries.push({ id: link.item_id, display_order: link.display_order, variant_order: null })
      }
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
      images: imageMap.get(c.id) ?? [],
      items: itemMap.get(c.id) ?? [],
    }))

    await this.writeJson('collections.json', output)
    this.logger.success(`collections.json (${output.length} collections)`)

    return { file: 'collections.json', count: output.length }
  }
}

/**
 * Every collection of the subtrees rooted at `rootIds`, with its depth below
 * its root: 0 the exhibition, 1 a theme, 2 a page. Exported for unit tests.
 */
export function minisiteDepths(
  collections: Pick<CollectionRow, 'id' | 'parent_id'>[],
  rootIds: string[]
): Map<string, number> {
  const childrenByParent = new Map<string, string[]>()
  for (const c of collections) {
    if (!c.parent_id) continue
    if (!childrenByParent.has(c.parent_id)) childrenByParent.set(c.parent_id, [])
    childrenByParent.get(c.parent_id)!.push(c.id)
  }
  const present = new Set(collections.map(c => c.id))
  const depths = new Map<string, number>()
  const queue: Array<[string, number]> = rootIds.filter(id => present.has(id)).map(id => [id, 0])
  for (const [id] of queue) depths.set(id, 0)
  while (queue.length > 0) {
    const [id, depth] = queue.shift()!
    for (const childId of childrenByParent.get(id) ?? []) {
      if (depths.has(childId)) continue
      depths.set(childId, depth + 1)
      queue.push([childId, depth + 1])
    }
  }
  return depths
}

/**
 * A placement's caption per language from its texts (placementTexts): the
 * page's own name, date, dynasty, place, museum, detail name and description
 * (shipped as `justification`, whatever the collection's origin). Fields in
 * the caption's order, each language in the texts' order.
 */
const CAPTION_TEXT_MAP: [string, keyof CollectionItemCaption][] = [
  ['item_name', 'name'],
  ['item_date', 'date'],
  ['item_dynasty', 'dynasty'],
  ['item_location', 'location'],
  ['item_museum', 'museum'],
  ['title', 'detail_name'],
  ['description', 'justification'],
]

function captionsFromTexts(
  texts: Record<string, Record<string, string>> | undefined,
  languageKey: LanguageKey
): Record<string, CollectionItemCaption> {
  const caption: Record<string, CollectionItemCaption> = {}
  if (!texts) return caption
  for (const [field, outField] of CAPTION_TEXT_MAP) {
    for (const [languageId, fields] of Object.entries(texts)) {
      const text = fields[field]
      if (!text) continue
      const lang = languageKey(languageId)
      if (lang === '') continue
      if (!caption[lang]) caption[lang] = {}
      caption[lang]![outField] ??= text
    }
  }
  return caption
}

/**
 * Pivots caption/override fields (item_name, item_date, item_dynasty,
 * item_location, item_museum, detail_name, detail_justification — each a
 * language-keyed map) into a per-language caption record.
 */
function extractCaptions(
  fields: Record<string, unknown>,
  languageKey: LanguageKey
): Record<string, CollectionItemCaption> {
  const caption: Record<string, CollectionItemCaption> = {}
  for (const [legacyField, outField] of Object.entries(CAPTION_FIELD_MAP)) {
    const langMap = fields[legacyField]
    if (!langMap || typeof langMap !== 'object') continue
    for (const [key, text] of Object.entries(langMap as Record<string, string>)) {
      if (!text) continue
      // Keyed by language as the package writes it (#2394).
      const lang = languageKey(key)
      if (lang === '') continue
      if (!caption[lang]) caption[lang] = {}
      caption[lang]![outField] ??= text
    }
  }
  return caption
}

/**
 * Builds one collections.json item entry from a collection_item pivot row.
 * Exported for unit tests.
 *
 * `extra` holds legacy placement metadata: `n`/`n2` (grid row/column — items
 * sharing the same row can have several selectable variants at different
 * columns, mirroring the legacy artintro/exhibition thumbnail-grid UI),
 * per-language caption overrides, and — for exhibitions only — a `details`
 * array of additional selectable sub-images of the same item (e.g. a
 * close-up of one part of a monument), each with its own image and caption.
 */
export function buildCollectionItemEntry(
  link: CollectionItemRow,
  imageUrlFn: (path: string) => string,
  languageKey: LanguageKey = key => key
): {
  id: string
  display_order: number | null
  variant_order: number | null
  parent_variant_order?: number
  image_url?: string
  caption?: Record<string, CollectionItemCaption>
  details?: CollectionItemDetailEntry[]
} {
  const extra = parseJson(link.extra) as Record<string, unknown> | null
  const variantOrder = typeof link.variant_order === 'number' ? link.variant_order : null
  const caption = captionsFromTexts(link.texts, languageKey)
  // A detail view's captions, and any caption left in `extra`, as stored there.
  if (extra) {
    for (const [lang, fields] of Object.entries(extractCaptions(extra, languageKey))) {
      caption[lang] = { ...fields, ...caption[lang] }
    }
  }

  const details: CollectionItemDetailEntry[] = []
  if (extra && Array.isArray(extra.details)) {
    for (const raw of extra.details as Record<string, unknown>[]) {
      const picture = typeof raw.picture_details === 'string' ? raw.picture_details : null
      const detailCaption = extractCaptions(raw, languageKey)
      details.push({
        image_url: picture ? imageUrlFn(picture) : null,
        ...(Object.keys(detailCaption).length > 0 ? { caption: detailCaption } : {}),
      })
    }
  }

  return {
    id: link.item_id,
    display_order: link.display_order,
    variant_order: variantOrder,
    ...(typeof link.parent_variant_order === 'number' ? { parent_variant_order: link.parent_variant_order } : {}),
    ...(link.picture_path ? { image_url: imageUrlFn(link.picture_path) } : {}),
    ...(Object.keys(caption).length > 0 ? { caption } : {}),
    ...(details.length > 0 ? { details } : {}),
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
