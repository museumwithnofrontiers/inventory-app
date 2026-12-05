import { existsSync, readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'
import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { loadSites } from '../../../shared/sites.mjs'
import { minisiteOrigins } from '../../../shared/minisite-links.mjs'

/** The main site's slug, the `parent` of every Sharing History mini-site instance. */
const SITE_SLUG = 'sharinghistory'

/**
 * The package's ready-made fields (pass 3): what the site used to work out
 * from the raw records, worked out once here from the files the other
 * exporters wrote. Everything is additive: no field the sites read changes.
 * Field names and shapes are listed in the package spec (README, "Ready-made
 * fields").
 *
 * - items.json: `on_display_in` (W13), each place with its mini-site `url`
 *   (W7, pass 6).
 * - translations/items.<lang>.json: the display lines `tile_dates`,
 *   `location_line`, `place_line`, `holder_line`, `caption_place` (W20, W26).
 * - collections.json: `level` and `children` of the exhibition tree (W12),
 *   and each node's `url` on its exhibition's mini-site (W7, pass 6).
 * - translations/{countries,partners,collections}.<lang>.json: `sort_key`,
 *   the rank of the name in that language (W14).
 * - countries.json `has_timeline` and `timeline_bibliography` (N2, pass 6);
 *   timelines.json `kind`, `gallery_collection_id`; timeline_events.json
 *   `sort_key`, `pictures`; translations/timeline_events.<lang>.json
 *   `date_label`, `picture_captions` (W17).
 * - partners.json `listed`, `items_kind` (W15).
 * - A mini-site's collections.json: `slots` (W16).
 *
 * The finisher reshapes and never invents a text (inventory principles, "The
 * exporters serve products"): a part a record lacks in a language is left
 * out, never filled from English, from another record or from an internal
 * name. The site falls back by whole record at runtime (pass 6, N5).
 */
export class PackageFinisher extends BaseExporter {
  getName(): string {
    return 'Ready-made fields'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Adding the ready-made fields...')
    const files = new PackageFiles(this.context.outputDir)
    const pkg = files.load()
    const minisite = Boolean(this.context.scope)
    // Each exhibition's mini-site, by its collection id → origin, from the instance files.
    const origins = minisite ? new Map<string, string>() : minisiteOrigins(loadSites(), SITE_SLUG)
    finishPackage(pkg, { minisite, origins })
    for (const [name, data] of files.changed(pkg)) await this.writeJson(name, data)
    this.logger.success('Ready-made fields added')
    return { file: 'ready-made fields', count: pkg.items.length }
  }
}

type Rec = Record<string, unknown>
type Texts = Record<string, Rec>

/** The package as the exporters wrote it: the files the finisher reads and rewrites. */
export interface PackageData {
  items: Rec[]
  collections: Rec[]
  countries: Rec[]
  partners: Rec[]
  timelines: Rec[]
  events: Rec[]
  /** languages.json: each language's inventory `id` and its `code`. */
  languages?: Rec[]
  /** translations[entity][lang] = { id: fields } */
  translations: Record<string, Record<string, Texts>>
}

const ENTITIES = ['items', 'collections', 'countries', 'partners', 'timeline_events'] as const

class PackageFiles {
  private original = new Map<string, string>()

  constructor(private dir: string) {}

  private read(name: string): unknown {
    const path = resolve(this.dir, name)
    if (!existsSync(path)) return null
    const json = readFileSync(path, 'utf-8')
    this.original.set(name, json)
    return JSON.parse(json)
  }

  load(): PackageData {
    const list = (name: string) => (this.read(name) as Rec[] | null) ?? []
    const translations: PackageData['translations'] = {}
    const dir = resolve(this.dir, 'translations')
    const names = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort() : []
    for (const entity of ENTITIES) {
      translations[entity] = {}
      for (const name of names) {
        const match = name.match(/^(.+)\.([^.]+)\.json$/)
        if (match?.[1] === entity) translations[entity]![match[2]!] = this.read(`translations/${name}`) as Texts
      }
    }
    return {
      items: list('items.json'),
      collections: list('collections.json'),
      countries: list('countries.json'),
      partners: list('partners.json'),
      timelines: list('timelines.json'),
      events: list('timeline_events.json'),
      languages: list('languages.json'),
      translations,
    }
  }

  /** The files whose content the finisher changed, with their new content. */
  changed(pkg: PackageData): [string, unknown][] {
    const out: [string, unknown][] = []
    const check = (name: string, data: unknown) => {
      if (this.original.has(name) && this.original.get(name) !== JSON.stringify(data)) out.push([name, data])
    }
    check('items.json', pkg.items)
    check('collections.json', pkg.collections)
    check('countries.json', pkg.countries)
    check('partners.json', pkg.partners)
    check('timelines.json', pkg.timelines)
    check('timeline_events.json', pkg.events)
    for (const [entity, byLang] of Object.entries(pkg.translations)) {
      for (const [lang, texts] of Object.entries(byLang)) check(`translations/${entity}.${lang}.json`, texts)
    }
    return out
  }
}

/** Adds every ready-made field to `pkg`, in place. */
export function finishPackage(
  pkg: PackageData,
  { minisite = false, origins = new Map() }: { minisite?: boolean; origins?: ReadonlyMap<string, string> } = {}
): void {
  addDisplayLines(pkg)
  if (minisite) {
    addSlots(pkg.collections)
    return
  }
  addExhibitionTree(pkg)
  addOnDisplayIn(pkg, origins)
  addNameRanks(pkg)
  addTimelineFields(pkg)
  addPartnerFields(pkg)
}

// ── Text helpers, as the site wrote them ─────────────────────────────────────

/**
 * viewer-core's removeEndingPoint: the final full stops off, except the one
 * of an abbreviation ending in C ("B.C.").
 */
export function removeEndingPoint(text: unknown): string {
  if (typeof text !== 'string') return ''
  const body = text.trimEnd()
  let start = body.length
  while (start > 0 && body[start - 1] === '.') start--
  if (start === body.length) return text
  if (start === 0 || body[start - 1] === 'C') return body.length - start > 1 ? body.slice(0, start + 1) : text
  return body.slice(0, start)
}

/** A display part: no line breaks, no final full stop. */
export function plain(value: unknown): string {
  return removeEndingPoint(String(value ?? '').replace(/[\r\n]/g, ''))
}

/** A Markdown label as plain text: links to their words, emphasis and code marks dropped. */
export function markdownPlain(text: unknown): string {
  return String(text ?? '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .trim()
}

/** MySQL's utf8_general_ci order: accents and case folded, then character by character. */
export function foldedCompare(a: string, b: string): number {
  const x = a.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const y = b.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return x < y ? -1 : x > y ? 1 : 0
}

/** A record's text in `lang` only: no other language stands in for it. */
function textOf(pkg: PackageData, entity: string, id: unknown, lang: string): Rec {
  return pkg.translations[entity]?.[lang]?.[String(id ?? '')] ?? {}
}

/** A record's name in `lang` as plain text; '' when it has none in that language. */
function nameIn(pkg: PackageData, entity: 'countries' | 'partners' | 'items', id: unknown, lang: string): string {
  if (!id) return ''
  const name = textOf(pkg, entity, id, lang)['name']
  return typeof name === 'string' ? markdownPlain(name) : ''
}

// ── W20, W26: the display lines ──────────────────────────────────────────────

/**
 * Each item text's display lines, as the site composed them: the tile's
 * date line (dates, dynasty), the location line (location, province, country),
 * the place line (location, country), an object's holder, and the mini-site
 * caption's place line (object: holder, location, present-day country,
 * country; monument: location, present-day country, country). Each part
 * without line breaks or a final full stop; the country's name in the text's
 * language, left out when the country has none in it.
 */
export function addDisplayLines(pkg: PackageData): void {
  const byId = new Map(pkg.items.map(item => [item['id'] as string, item]))
  for (const [lang, texts] of Object.entries(pkg.translations['items'] ?? {})) {
    const country = (id: unknown) => nameIn(pkg, 'countries', id, lang)
    const countryName = (id: unknown) => (id ? removeEndingPoint(String(textOf(pkg, 'countries', id, lang)['name'] ?? '')) : '')
    for (const [id, text] of Object.entries(texts)) {
      const item = byId.get(id)
      if (!item) continue
      const isObject = item['type'] !== 'monument'
      const join = (parts: string[]) => parts.filter(Boolean).join(', ')
      const lines: Rec = {
        tile_dates: join([plain(text['dates']), plain(text['dynasty'])]),
        location_line: join([plain(text['location']), plain(text['region']), country(item['country_id'])]),
        place_line: join([plain(text['location']), country(item['country_id'])]),
        holder_line: item['type'] === 'object' && text['holder'] ? plain(text['holder']) : '',
        caption_place: [isObject ? text['holder'] : '', text['location'], countryName(text['country_id_present_days']), countryName(item['country_id'])]
          .map(part => String(part ?? '').trim())
          .filter(Boolean)
          .join(', '),
      }
      for (const [key, value] of Object.entries(lines)) if (value) text[key] = value
    }
  }
}

// ── W12: the exhibition tree ─────────────────────────────────────────────────

const LEVELS = ['exhibition', 'theme', 'chapter'] as const
const LEVEL_TYPES = ['exhibition', 'theme', 'subtheme']

const byDisplayOrder = (a: Rec, b: Rec) => ((a['display_order'] as number | null) ?? 9999) - ((b['display_order'] as number | null) ?? 9999)

/**
 * The published exhibition tree under the exhibitions-root collection: each
 * node's `level` and its `children` in their order. An exhibition legacy did
 * not list (`published: false`) and National Context pages (type
 * `collection`) are not in it.
 */
export function addExhibitionTree(pkg: PackageData): void {
  const root = pkg.collections.find(c => c['purpose'] === 'exhibitions-root')
  if (!root) return
  const childrenOf = (parent: Rec, depth: number) =>
    pkg.collections
      .filter(c => c['parent_id'] === parent['id'] && c['published'] !== false && c['type'] === LEVEL_TYPES[depth])
      .sort(byDisplayOrder)
  const visit = (node: Rec, depth: number) => {
    if (depth >= LEVELS.length) return
    const children = childrenOf(node, depth)
    node['children'] = children.map(c => c['id'])
    for (const child of children) {
      child['level'] = LEVELS[depth]
      visit(child, depth + 1)
    }
  }
  visit(root, 0)
}


// ── W13: "On display in" ─────────────────────────────────────────────────────

/**
 * Each item's exhibitions, themes and chapters, as its sheet lists them: the
 * collections under the exhibitions root (in collections.json's order) that place it by a confirmed
 * relation (curator_status not 'N'), a chapter collapsed to its theme, a
 * National Context page to its exhibition's introduction. `at` is the place on
 * the exhibition's mini-site: 'introduction', or `{ theme, page }` numbered
 * over the siblings titled in English (page 0, the theme's overview).
 *
 * `url` (W7, pass 6) is that place's address on the exhibition's mini-site,
 * its origin from the instance files (`origins`: exhibition id → origin), on
 * each place and on each node of the exhibition tree the mini-site shows: the
 * exhibition `<origin>/#/`, a theme `#/theme/<n>`, a chapter
 * `#/theme/<n>/<page>`, the introduction `#/introduction`. No `url` for an
 * exhibition without a mini-site, or a page the mini-site doesn't number.
 */
export function addOnDisplayIn(pkg: PackageData, origins: ReadonlyMap<string, string> = new Map()): void {
  const byId = new Map(pkg.collections.map(c => [c['id'] as string, c]))
  const root = pkg.collections.find(c => c['purpose'] === 'exhibitions-root')
  if (!root) return
  const titled = (id: unknown) => !!String(pkg.translations['collections']?.['en']?.[String(id)]?.['title'] ?? '').trim()
  const childIds = (node: Rec) => (Array.isArray(node['children']) ? (node['children'] as string[]) : [])
  const number = (parent: Rec, id: string) => childIds(parent).filter(titled).indexOf(id) + 1
  /** The address of `at` on exhibition `exhibitionId`'s mini-site, or null. */
  const urlOf = (exhibitionId: unknown, at: unknown): string | null => {
    const origin = origins.get(String(exhibitionId))
    if (!origin) return null
    if (at === null) return `${origin}/#/`
    if (typeof at === 'string') return `${origin}/#/${at}`
    const { theme, page } = at as { theme: number; page: number }
    if (theme < 1 || page < 0) return null
    return `${origin}/#/theme/${theme}${page ? `/${page}` : ''}`
  }
  // Each node of the published tree: its address on its exhibition's mini-site.
  for (const exhibitionId of childIds(root)) {
    const exhibition = byId.get(exhibitionId)
    if (!exhibition) continue
    const home = urlOf(exhibitionId, null)
    if (home) exhibition['url'] = home
    for (const themeId of childIds(exhibition)) {
      const theme = byId.get(themeId)
      if (!theme || !titled(themeId)) continue
      const n = number(exhibition, themeId)
      const themeUrl = urlOf(exhibitionId, { theme: n, page: 0 })
      if (themeUrl) theme['url'] = themeUrl
      for (const chapterId of childIds(theme)) {
        const chapter = byId.get(chapterId)
        if (!chapter || !titled(chapterId)) continue
        const chapterUrl = urlOf(exhibitionId, { theme: n, page: number(theme, chapterId) })
        if (chapterUrl) chapter['url'] = chapterUrl
      }
    }
  }
  /** The node's ancestry below the root, null when outside the root's subtree. */
  const ancestry = (node: Rec): Rec[] | null => {
    const chain: Rec[] = []
    let current = byId.get(String(node['parent_id'] ?? ''))
    while (current) {
      if (current === root) return chain.reverse()
      chain.push(current)
      current = byId.get(String(current['parent_id'] ?? ''))
    }
    return null
  }
  const links = new Map<string, Rec[]>()
  const seen = new Map<string, Set<string>>()
  for (const node of pkg.collections) {
    const chain = ancestry(node)
    if (!chain) continue
    const exhibition = chain.length === 0 ? node : chain[0]!
    if (exhibition['published'] === false) continue
    const themeId =
      chain.length === 1 && node['purpose'] === 'national-context'
        ? null
        : chain.length === 1
          ? (node['id'] as string)
          : chain.length === 2
            ? (chain[1]!['id'] as string)
            : null
    let at: unknown = 'introduction'
    if (themeId) {
      const theme = byId.get(themeId)!
      const themeChain = ancestry(theme) ?? []
      if (themeChain.length === 1) at = { theme: number(themeChain[0]!, themeId), page: 0 }
    }
    for (const entry of (node['items'] as Rec[] | undefined) ?? []) {
      const itemId = typeof entry === 'object' ? (entry['id'] as string) : (entry as unknown as string)
      if (typeof entry === 'object' && entry['curator_status'] === 'N') continue
      const key = `${exhibition['id']}:${themeId ?? ''}`
      if (!seen.has(itemId)) seen.set(itemId, new Set())
      if (seen.get(itemId)!.has(key)) continue
      seen.get(itemId)!.add(key)
      if (!links.has(itemId)) links.set(itemId, [])
      const url = urlOf(exhibition['id'], at)
      links.get(itemId)!.push({ exhibition_id: exhibition['id'], theme_id: themeId, at, ...(url ? { url } : {}) })
    }
  }
  for (const item of pkg.items) item['on_display_in'] = links.get(item['id'] as string) ?? []
}

// ── W14: name ranks per language ─────────────────────────────────────────────

/**
 * Each country's, partner's and collection's `sort_key` in every language:
 * the rank of its name (a collection's title) as MySQL's utf8_general_ci
 * orders, ties by id. A record with no name in the language ranks by the name
 * the site shows instead (its English record, the whole-record fallback);
 * one with no name at all comes last. A rank orders; it ships no text.
 */
export function addNameRanks(pkg: PackageData): void {
  const rank = (entity: 'countries' | 'partners' | 'collections', records: Rec[], field: 'name' | 'title') => {
    for (const [lang, texts] of Object.entries(pkg.translations[entity] ?? {})) {
      const named = (record: Rec, code: string) => {
        const value = textOf(pkg, entity, record['id'], code)[field]
        return typeof value === 'string' && value.trim() ? markdownPlain(value) : null
      }
      const label = (record: Rec) => named(record, lang) ?? named(record, 'en')
      const sorted = [...records].sort((a, b) => {
        const x = label(a)
        const y = label(b)
        if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0) || String(a['id']).localeCompare(String(b['id']))
        return foldedCompare(x, y) || String(a['id']).localeCompare(String(b['id']))
      })
      sorted.forEach((record, index) => {
        const id = record['id'] as string
        if (texts[id]) texts[id]!['sort_key'] = index + 1
      })
    }
  }
  rank('countries', pkg.countries, 'name')
  rank('partners', pkg.partners, 'name')
  rank('collections', pkg.collections, 'title')
}

// ── W17: timelines ───────────────────────────────────────────────────────────

/** Plain text: the tags taken out, again until none is left (a tag split by another). */
function plainHtml(html: unknown): string {
  let text = String(html ?? '')
  for (let previous = ''; previous !== text; ) {
    previous = text
    text = text.replace(/<[^>]*>/g, '')
  }
  return text.trim()
}

/**
 * The timeline pages' ready-made fields: which countries have events; each
 * timeline's kind (`political`, a timeline of no published exhibition;
 * `thematic`) and the exhibition its gallery lists; each event's order (start
 * year, then date), its pictures (its own, then its items' first pictures)
 * with a caption per language (the item relation's justification in that
 * language, else the picture's caption; '' when it has neither, and the site
 * shows the item's name), and its date label per language. A country's
 * `timeline_bibliography` (N2, pass 6): its timelines' bibliographies
 * together, each entry once, by text as utf8_general_ci orders.
 */
export function addTimelineFields(pkg: PackageData): void {
  const withEvents = new Set(pkg.events.map(e => e['country_id']).filter(Boolean))
  for (const country of pkg.countries) country['has_timeline'] = withEvents.has(country['id'])
  const bibliographies = new Map<string, Map<string, Set<string>>>()
  for (const timeline of pkg.timelines) {
    const lists = ((timeline['extra'] as Rec | undefined)?.['bibliography'] ?? {}) as Record<string, unknown>
    const countryId = timeline['country_id'] as string | undefined
    if (!countryId || typeof lists !== 'object' || lists === null) continue
    for (const [code, list] of Object.entries(lists)) {
      if (!Array.isArray(list)) continue
      for (const entry of list) {
        if (typeof entry !== 'string' || !entry.trim()) continue
        if (!bibliographies.has(countryId)) bibliographies.set(countryId, new Map())
        const byCode = bibliographies.get(countryId)!
        if (!byCode.has(code)) byCode.set(code, new Set())
        byCode.get(code)!.add(entry)
      }
    }
  }
  for (const country of pkg.countries) {
    const byCode = bibliographies.get(country['id'] as string)
    if (!byCode) continue
    country['timeline_bibliography'] = Object.fromEntries(
      [...byCode.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([code, set]) => [code, [...set].sort(foldedCompare)])
    )
  }
  const languageIds = new Map((pkg.languages ?? []).map(l => [l['code'] as string, l['id'] as string]))
  for (const timeline of pkg.timelines) {
    timeline['kind'] = timeline['collection_id'] ? 'thematic' : 'political'
    timeline['gallery_collection_id'] = timeline['collection_id'] ?? timeline['exhibition_id'] ?? null
  }

  const sorted = [...pkg.events].sort(
    (a, b) =>
      (a['year_from'] as number) - (b['year_from'] as number) ||
      String(a['date_from'] ?? '').localeCompare(String(b['date_from'] ?? '')) ||
      String(a['id']).localeCompare(String(b['id']))
  )
  sorted.forEach((event, index) => (event['sort_key'] = index + 1))

  const itemById = new Map(pkg.items.map(item => [item['id'] as string, item]))
  const eventTexts = pkg.translations['timeline_events'] ?? {}
  for (const event of pkg.events) {
    const own = [...((event['images'] as Rec[] | undefined) ?? [])]
      .sort((a, b) => ((a['display_order'] as number) ?? 0) - ((b['display_order'] as number) ?? 0))
      .map(image => ({ url: image['url'], item_id: null, caption: () => plainHtml(image['alt_text']) }))
    const shown = ((event['item_ids'] as string[] | undefined) ?? [])
      .map(id => itemById.get(id))
      .filter((item): item is Rec => Array.isArray(item?.['images']) && (item!['images'] as Rec[]).length > 0)
      .map(item => {
        const image = (item['images'] as Rec[])[0]!
        // The relation's texts, keyed by language id: only the page language's counts.
        const texts = (event['item_extras'] as Record<string, Rec> | undefined)?.[item['id'] as string]?.['texts'] as Record<string, Rec> | undefined
        return {
          url: image['url'],
          item_id: item['id'],
          caption: (lang: string) => {
            const own = texts?.[languageIds.get(lang) ?? lang] ?? {}
            return plainHtml(own['detail_justification'] || image['alt_text'])
          },
        }
      })
    const pictures = [...own, ...shown]
    event['pictures'] = pictures.map(({ url, item_id }) => ({ url, item_id }))
    for (const [lang, texts] of Object.entries(eventTexts)) {
      const text = texts[event['id'] as string]
      if (!text) continue
      const from = (text['date_from_description'] as string) || String(event['year_from'] ?? '')
      const to = (text['date_to_description'] as string) || (event['year_to'] != null ? String(event['year_to']) : '')
      text['date_label'] = !to || to === from ? from : `${from} - ${to}`
      if (pictures.length > 0) text['picture_captions'] = pictures.map(p => p.caption(lang))
    }
  }
}

// ── W15: partners ────────────────────────────────────────────────────────────

/**
 * Each partner's place in the partner list (`listed`: a name in English and a
 * country, legacy's INNER JOINs) and what its "View objects" opens
 * (`items_kind`: its objects when it holds any, else its monuments, counting
 * the items database search lists).
 */
export function addPartnerFields(pkg: PackageData): void {
  const kinds = new Map<string, Set<string>>()
  for (const item of pkg.items) {
    if (item['searchable'] === false || !item['partner_id']) continue
    const id = item['partner_id'] as string
    if (!kinds.has(id)) kinds.set(id, new Set())
    kinds.get(id)!.add(item['type'] as string)
  }
  for (const partner of pkg.partners) {
    const id = partner['id'] as string
    partner['listed'] = !!pkg.translations['partners']?.['en']?.[id]?.['name'] && !!partner['country_id']
    const held = kinds.get(id)
    partner['items_kind'] = held?.has('object') ? 'object' : held?.has('monument') ? 'monument' : null
  }
}

// ── W16: a mini-site page's slots ────────────────────────────────────────────

/**
 * A theme or subtheme page's picture slots, as the mini-site drew them: the
 * placements with a picture the curator approved (curator_status 'Y'), by
 * position (`display_order`), a slot for each main view (variant 1), the
 * position's other views as its related ones. `variants` are indexes into the
 * collection's `items`, main view first.
 */
export function addSlots(collections: Rec[]): void {
  for (const node of collections) {
    const entries = (node['items'] as Rec[] | undefined) ?? []
    const byPosition = new Map<number, number[]>()
    entries.forEach((entry, index) => {
      if (typeof entry !== 'object' || !entry['image_url'] || entry['curator_status'] !== 'Y') return
      const n = (entry['display_order'] as number | null) ?? 0
      if (!byPosition.has(n)) byPosition.set(n, [])
      byPosition.get(n)!.push(index)
    })
    const variant = (index: number) => (entries[index]!['variant_order'] as number | null) ?? 1
    node['slots'] = [...byPosition.entries()]
      .sort(([a], [b]) => a - b)
      .flatMap(([position, indexes]) => {
        const related = indexes.filter(i => variant(i) !== 1).sort((a, b) => variant(a) - variant(b))
        return indexes.filter(i => variant(i) === 1).map(main => ({ position, variants: [main, ...related] }))
      })
  }
}
