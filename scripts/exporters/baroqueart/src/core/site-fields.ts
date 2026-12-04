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
 * `#/exhibition/<theme>/<page>`, both 1-based in the order above; its home is
 * `#/`. The site adds its `?lang=` itself.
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
      if (origin) urls.set(theme.id, `${origin}/#/exhibition/${t + 1}/1`)
      ;(children.get(theme.id) ?? []).forEach((page, p) => {
        const url = origin ? `${origin}/#/exhibition/${t + 1}/${p + 1}` : null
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
