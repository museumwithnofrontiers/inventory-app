/**
 * Fields the site used to work out for itself, computed once from the
 * package (site pillar, pass 1). Each is read from the records the export
 * has already written, so a field never disagrees with the records it
 * describes; none reads a legacy key.
 *
 * - `items[].sort_rank` (S1): the Permanent Collection order. The start date
 *   (a record with none first), then the MWNF reference (its letters, then
 *   its number), then the id.
 * - `items[].holder_partner_id` (S7): the partner the holder text links to,
 *   or null for an associated partner, which gets no link.
 * - `items[].on_display_in` (S6): each exhibition page that places the item,
 *   once per exhibition and theme, linked to that page of the exhibition's
 *   mini-site.
 * - `collections[].url` (S5): the address of an exhibition's mini-site, of
 *   a theme's first page and of a page, for the exhibitions that have one.
 * - `partners[].item_ids` (S9): a museum's objects or an institution's
 *   monuments, in `sort_rank` order.
 * - `partners[].profile_languages` (S10): the languages whose text has a
 *   description.
 */

export interface ItemRecord {
  id: string
  type: string
  partner_id?: string | null
  start_date?: number | null
  mwnf_reference?: string | null
  [key: string]: unknown
}

export interface CollectionRecord {
  id: string
  parent_id: string | null
  purpose?: string | null
  display_order?: number | null
  items?: Array<{ id: string } | string>
  [key: string]: unknown
}

export interface PartnerRecord {
  id: string
  type: string
  level?: string | null
  [key: string]: unknown
}

export interface OnDisplayIn {
  exhibition_id: string
  theme_id: string
  url: string | null
}

/** The collection purpose of the root of the exhibitions tree. */
export const EXHIBITIONS_ROOT_PURPOSE = 'exhibitions-root'

/** A partner level that gets no link from an item's holder text (legacy `associated_museums`). */
const UNLINKED_LEVEL = 'associated_partner'

/** The order viewer-core gives a collection without `display_order`. */
const NO_ORDER = 9999

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** An MWNF reference ("HU 22") as its letters and its number. */
function referenceParts(reference: string | null | undefined): [string, number] {
  const match = /^(.*?)(\d+)\s*$/.exec(reference ?? '')
  return match ? [match[1]!.trim(), Number(match[2])] : [(reference ?? '').trim(), 0]
}

/** The `sort_rank` of every item, 1 first. */
export function sortRanks(items: readonly ItemRecord[]): Map<string, number> {
  const start = (item: ItemRecord): number =>
    typeof item.start_date === 'number' && Number.isFinite(item.start_date)
      ? item.start_date
      : -Infinity
  const sorted = [...items].sort((a, b) => {
    const [ta, na] = referenceParts(a.mwnf_reference)
    const [tb, nb] = referenceParts(b.mwnf_reference)
    return start(a) - start(b) || 0 || byText(ta, tb) || na - nb || byText(a.id, b.id)
  })
  return new Map(sorted.map((item, index) => [item.id, index + 1]))
}

/** The partner an item's holder text links to: its partner, unless that is an associated partner. */
export function holderPartnerId(
  item: ItemRecord,
  partners: ReadonlyMap<string, PartnerRecord>
): string | null {
  const partner = item.partner_id ? partners.get(item.partner_id) : undefined
  return partner && partner.level !== UNLINKED_LEVEL ? partner.id : null
}

/** A collection's children, as viewer-core orders them: by `display_order`, unordered last, else package order. */
function childrenOf(collections: readonly CollectionRecord[]): Map<string, CollectionRecord[]> {
  const children = new Map<string, CollectionRecord[]>()
  for (const node of collections) {
    if (node.parent_id == null) continue
    const list = children.get(node.parent_id) ?? []
    list.push(node)
    children.set(node.parent_id, list)
  }
  const order = (node: CollectionRecord): number =>
    typeof node.display_order === 'number' ? node.display_order : NO_ORDER
  for (const list of children.values()) list.sort((a, b) => order(a) - order(b))
  return children
}

export interface ExhibitionLinks {
  /** Collection id → its address on its exhibition's mini-site. */
  urls: Map<string, string>
  /** Item id → the exhibition pages that place it. */
  onDisplayIn: Map<string, OnDisplayIn[]>
}

/**
 * The exhibitions tree (root → exhibition → theme → page) and its links
 * into the mini-sites: `minisites` maps an exhibition's collection id to its
 * mini-site's origin (no trailing slash). A mini-site's pages are
 * `#/theme/<theme>/<page>`, both 1-based in the order above (viewer-layout
 * 4.0.0's mini-site route, ADR 009); its home is `#/`. The site adds the
 * language itself.
 */
export function exhibitionLinks(
  collections: readonly CollectionRecord[],
  minisites: ReadonlyMap<string, string>
): ExhibitionLinks {
  const urls = new Map<string, string>()
  const onDisplayIn = new Map<string, OnDisplayIn[]>()
  const root = collections.find(c => c.purpose === EXHIBITIONS_ROOT_PURPOSE)
  if (!root) return { urls, onDisplayIn }

  const children = childrenOf(collections)
  // page id → where it is: its exhibition, its theme and its address.
  const pages = new Map<string, { exhibitionId: string; themeId: string; url: string | null }>()
  for (const exhibition of children.get(root.id) ?? []) {
    const origin = minisites.get(exhibition.id) ?? null
    if (origin) urls.set(exhibition.id, `${origin}/#/`)
    ;(children.get(exhibition.id) ?? []).forEach((theme, t) => {
      if (origin) urls.set(theme.id, `${origin}/#/theme/${t + 1}/1`)
      ;(children.get(theme.id) ?? []).forEach((page, p) => {
        const url = origin ? `${origin}/#/theme/${t + 1}/${p + 1}` : null
        if (url) urls.set(page.id, url)
        pages.set(page.id, { exhibitionId: exhibition.id, themeId: theme.id, url })
      })
    })
  }

  // In package order, as the site read `containing(itemId)`: the first page
  // of each exhibition and theme that places the item.
  const seen = new Set<string>()
  for (const node of collections) {
    const page = pages.get(node.id)
    if (!page) continue
    for (const entry of node.items ?? []) {
      const itemId = typeof entry === 'string' ? entry : entry.id
      const key = `${itemId}:${page.exhibitionId}:${page.themeId}`
      if (seen.has(key)) continue
      seen.add(key)
      const list = onDisplayIn.get(itemId) ?? []
      list.push({ exhibition_id: page.exhibitionId, theme_id: page.themeId, url: page.url })
      onDisplayIn.set(itemId, list)
    }
  }
  return { urls, onDisplayIn }
}

/** A partner's own records: a museum's objects, an institution's monuments, in rank order. */
export function partnerItemIds(
  partner: PartnerRecord,
  items: readonly ItemRecord[],
  ranks: ReadonlyMap<string, number>
): string[] {
  const kind = partner.type === 'institution' ? 'monument' : 'object'
  return items
    .filter(item => item.partner_id === partner.id && item.type === kind)
    .sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0))
    .map(item => item.id)
}

/**
 * The partner's languages whose text has a description (legacy
 * getAvailableLang's `description<>''`), in the order of `codes`.
 */
export function profileLanguages(
  partnerId: string,
  codes: readonly string[],
  textsByLanguage: ReadonlyMap<string, Record<string, { description?: unknown } | undefined>>
): string[] {
  return codes.filter(code => {
    const description = textsByLanguage.get(code)?.[partnerId]?.description
    return typeof description === 'string' && description !== ''
  })
}

// ── Pass 3: the ready fields the site and its mini-sites still worked out ──
//
// - `items[].export_filename` (S2): the base name of the record's Word file,
//   its type and id; the site adds `_<language>.doc`.
// - `items[].show_country` (S28): whether the record's place is printed with
//   its country (`shared/no-country.mjs`).
// - `items[].has_timeline` (S25): whether the record's country has timeline
//   events, so the sheet offers the timeline window.
// - `items[].facet_province` (S11, S22): the Province facet's value, the
//   record's English province.
// - `items[].citation_writers` (S11): the citation's writers, as the English
//   text names them.
// - item texts' `place_line` (S15), `patrons_shown` (S14), `catalogue_url`
//   (S14) and `artist_line` (S17).
// - `partner_lists.json` (S8) and `partners[].lists_about` (S8).
// - `manifest.site.period` and `manifest.site.timeline` (S22, S25).

/** A text without its ending period, as viewer-core's `removeEndingPoint` cuts it (`7.` keeps a lone period after "C"). */
export function removeEndingPoint(text: unknown): string {
  if (typeof text !== 'string') return ''
  const body = text.trimEnd()
  let start = body.length
  while (start > 0 && body[start - 1] === '.') start--
  if (start === body.length) return text
  if (start === 0 || body[start - 1] === 'C') return body.length - start > 1 ? body.slice(0, start + 1) : text
  return body.slice(0, start)
}

/** The base name of the record's Word export: its type and id. */
export function exportFilename(item: { type: string; id: string }): string {
  return `${item.type}_${item.id}`
}

/** One language's text of an item, as the translation files carry it. */
export type ItemText = Record<string, unknown>

const lifePart = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/**
 * The artist line legacy's sheet printed: the artist, then the life data in
 * brackets after a no-break space, `Name (1660, Chemnitz-1736, Augsburg)`;
 * '' with no artist.
 */
export function artistLine(text: ItemText): string {
  const name = lifePart(text.artist)
  const born = lifePart(text.artist_birthdate)
  const bornAt = lifePart(text.artist_birthplace)
  const died = lifePart(text.artist_deathdate)
  const diedAt = lifePart(text.artist_deathplace)
  if (!name) return ''
  if (!(born || bornAt || died || diedAt)) return name
  return `${name}\u00a0(${born}${bornAt ? `, ${bornAt}` : ''}${died ? `-${died}` : ''}${diedAt ? `, ${diedAt}` : ''})`
}

/**
 * The place line: the location and the province without their ending period
 * or line breaks, then the country's name in that language when the record
 * shows its country.
 */
export function placeLine(text: ItemText, countryName: string, showCountry: boolean): string {
  const plain = (value: unknown): string => removeEndingPoint(String(value ?? '').replace(/[\r\n]/g, ''))
  return [plain(text.location), plain(text.province), showCountry ? countryName : '']
    .filter(Boolean)
    .join(', ')
}

/** A monument's patrons, else its first owner, as the sheet printed them. */
export function patronsShown(text: ItemText): string | null {
  const value = text.patrons ?? text.initial_owner
  return typeof value === 'string' && value !== '' ? value : null
}

/** The catalogue link's address: the record's catalogue entry, without its ending period. */
export function catalogueUrl(text: ItemText): string | null {
  return removeEndingPoint(String(text.catalogue_holding_link ?? '')) || null
}

/** The fields added to one language's text of an item. */
export function itemTextFields(
  text: ItemText,
  countryName: string,
  showCountry: boolean
): Record<string, string> {
  const fields: Record<string, string> = {}
  const place = placeLine(text, countryName, showCountry)
  if (place) fields.place_line = place
  const patrons = patronsShown(text)
  if (patrons) fields.patrons_shown = patrons
  const catalogue = catalogueUrl(text)
  if (catalogue) fields.catalogue_url = catalogue
  const artist = artistLine(text)
  if (artist) fields.artist_line = artist
  return fields
}

// ── The partner lists (S8) ──────────────────────────────────────────────────

/** Legacy's ORDER BY, as MySQL's utf8_general_ci compares: case and accents folded. */
const folded = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const legacyCompare = (a: string, b: string): number => {
  const x = folded(a)
  const y = folded(b)
  return x < y ? -1 : x > y ? 1 : 0
}

export interface PartnerText {
  name?: string
  city?: string
  region?: string
  [key: string]: unknown
}

export interface PartnerListEntry {
  id: string
  label: string
}

export interface PartnerListGroup {
  label: string
  main: PartnerListEntry[]
  associated: PartnerListEntry[]
}

/** A "Further Associated" entry: listed by name alone, last, and with no About tab. */
const FURTHER_ASSOCIATED = /^further associated /i

/** Whether the partner lists give the partner an About tab (not a "Further Associated" entry). */
export function listsAbout(english: PartnerText | undefined): boolean {
  return !FURTHER_ASSOCIATED.test(english?.name ?? '')
}

/**
 * The partner lists, as legacy's pm_partner_list.php read them: the
 * partners of one type and level `partner` with an English name, grouped by
 * country (English name) and, when the page language's text has one, region;
 * each "name, city" in English; under each group the associated partners of
 * its members, the "Further Associated" entries by name alone, last.
 */
export function partnerLists(
  partners: readonly (PartnerRecord & { country_id?: string | null; parent_id?: string | null })[],
  type: string,
  english: ReadonlyMap<string, PartnerText>,
  local: ReadonlyMap<string, PartnerText>,
  countryName: (id: string | null | undefined) => string
): PartnerListGroup[] {
  const nameOf = (id: string): string => english.get(id)?.name ?? ''
  const named = (id: string): boolean => Boolean(english.get(id)?.name)
  const label = (id: string, withCity = true): string => {
    const city = english.get(id)?.city
    return withCity && city ? `${nameOf(id)}, ${city}` : nameOf(id)
  }
  const byLabel = (a: { id: string }, b: { id: string }): number => legacyCompare(label(a.id), label(b.id))
  const members = partners
    .filter(p => p.type === type && p.level === 'partner' && named(p.id))
    .sort((a, b) => legacyCompare(countryName(a.country_id), countryName(b.country_id)) || byLabel(a, b))
  const groups = new Map<string, { label: string; main: typeof members }>()
  for (const partner of members) {
    // The page language's text, else the English one, as the site's `tr` read it.
    const region = (local.get(partner.id) ?? english.get(partner.id))?.region
    const heading = region ? `${countryName(partner.country_id)} / ${region}` : countryName(partner.country_id)
    if (!groups.has(heading)) groups.set(heading, { label: heading, main: [] })
    groups.get(heading)!.main.push(partner)
  }
  const entry = (id: string, withCity: boolean): PartnerListEntry => ({ id, label: label(id, withCity) })
  return [...groups.values()].map(group => {
    const main = [...group.main].sort(byLabel)
    const associated = main.flatMap(parent => {
      const own = partners.filter(p => p.parent_id === parent.id && named(p.id))
      const further = (p: { id: string }): boolean => !listsAbout(english.get(p.id))
      return [
        ...own.filter(p => !further(p)).sort(byLabel).map(p => entry(p.id, true)),
        ...own
          .filter(further)
          .sort((a, b) => legacyCompare(nameOf(a.id), nameOf(b.id)))
          .map(p => entry(p.id, false)),
      ]
    })
    return { label: group.label, main: main.map(p => entry(p.id, true)), associated }
  })
}

// ── The timeline (S25) ──────────────────────────────────────────────────────

export interface TimelineEventRecord {
  country_id?: string | null
  year_from?: number | string | null
}

export interface TimelineFacts {
  /** The countries with events. */
  countries: string[]
  /** Of those, the countries with objects. */
  countries_with_objects: string[]
  /** Each country's first and last event year (`year_from`). */
  years: Record<string, [number, number]>
}

/** What the timeline pages list: the countries with events, those with objects, and each one's event years. */
export function timelineFacts(
  events: readonly TimelineEventRecord[],
  items: readonly ItemRecord[]
): TimelineFacts {
  const years: Record<string, [number, number]> = {}
  for (const event of events) {
    if (!event.country_id) continue
    const year = Number(event.year_from) || 0
    const range = years[event.country_id]
    years[event.country_id] = range ? [Math.min(range[0], year), Math.max(range[1], year)] : [year, year]
  }
  const countries = Object.keys(years).sort()
  const withObjects = new Set(items.filter(i => i.type === 'object').map(i => i.country_id))
  return {
    countries,
    countries_with_objects: countries.filter(id => withObjects.has(id)),
    years: Object.fromEntries(countries.map(id => [id, years[id]!])),
  }
}
