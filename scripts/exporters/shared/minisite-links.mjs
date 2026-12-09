// @ts-check
/**
 * The addresses of a standalone site's mini-sites and of their pages, worked
 * out once in the exporter instead of in every site (Discover Islamic Art
 * pass 3; the same rule as baroqueart's `core/site-fields.ts`, written here
 * so the other standalone exporters can share it).
 *
 * A mini-site is an instance file of `kind: "minisite"` whose `parent` is the
 * site (`instances/README.md`). Its origin is the instance's (`sites.mjs`).
 * Its pages are addressed by two 1-based numbers, the theme's and the page's,
 * in the order viewer-core reads a collection's children: by
 * `display_order`, an unordered child last, else package order.
 *
 * - An exhibition (`exhibitions-root` → exhibition → theme → page): its home
 *   is `<origin>/#/`, a page `<origin>/#/theme/<theme>/<page>`, a theme
 *   its first page.
 * - An introduction (`artistic-introduction-root` → its one child, the
 *   introduction → theme → page): its home is `<origin>/#/`, a page
 *   `<origin>/#/theme/<theme>/<page>`, a theme its first page.
 *
 * Both are viewer-layout 4.0.0's mini-site routes (ADR 009), which redirect
 * 3.x's `/exhibition/…` and `/page/…`. The site adds the language itself. Types are in `minisite-links.d.mts`.
 */

/** The order viewer-core gives a collection without `display_order`. */
const NO_ORDER = 9999

/**
 * The mini-sites of `parent`: the collection id each one is → its origin (no
 * trailing slash).
 *
 * @param {readonly import('./sites.d.mts').Site[]} sites
 * @param {string} parent
 * @returns {Map<string, string>}
 */
export function minisiteOrigins(sites, parent) {
  const out = new Map()
  for (const site of sites) {
    if (site.kind !== 'minisite' || site.parent !== parent || !site.rule || !('collectionId' in site.rule)) continue
    out.set(site.rule.collectionId, site.origin)
  }
  return out
}

/**
 * Each collection's children, in viewer-core's order.
 *
 * @param {readonly import('./minisite-links.d.mts').LinkedCollection[]} collections
 */
function childrenOf(collections) {
  /** @type {Map<string, import('./minisite-links.d.mts').LinkedCollection[]>} */
  const children = new Map()
  for (const node of collections) {
    if (node.parent_id == null) continue
    const list = children.get(node.parent_id) ?? []
    list.push(node)
    children.set(node.parent_id, list)
  }
  /** @param {import('./minisite-links.d.mts').LinkedCollection} node */
  const order = node => (typeof node.display_order === 'number' ? node.display_order : NO_ORDER)
  for (const list of children.values()) list.sort((a, b) => order(a) - order(b))
  return children
}

/**
 * The exhibitions tree's addresses and, per item, the exhibition pages that
 * place it: once per exhibition and theme, the first such page in package
 * order (legacy's "On display in › Exhibitions").
 *
 * @param {readonly import('./minisite-links.d.mts').LinkedCollection[]} collections
 * @param {ReadonlyMap<string, string>} origins exhibition id → mini-site origin
 * @param {{ rootPurpose?: string }} [options]
 * @returns {import('./minisite-links.d.mts').ExhibitionLinks}
 */
export function exhibitionLinks(collections, origins, { rootPurpose = 'exhibitions-root' } = {}) {
  /** @type {Map<string, string>} */
  const urls = new Map()
  /** @type {Map<string, import('./minisite-links.d.mts').OnDisplayIn[]>} */
  const onDisplayIn = new Map()
  const root = collections.find(c => c.purpose === rootPurpose)
  if (!root) return { urls, onDisplayIn }
  const children = childrenOf(collections)
  /** @type {Map<string, { exhibitionId: string, themeId: string, url: string | null }>} */
  const pages = new Map()
  for (const exhibition of children.get(root.id) ?? []) {
    const origin = origins.get(exhibition.id) ?? null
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
  const seen = new Set()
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

/**
 * The introduction tree's addresses: the marker's one child (the
 * introduction, whose mini-site `origins` names), its themes and their pages.
 *
 * @param {readonly import('./minisite-links.d.mts').LinkedCollection[]} collections
 * @param {ReadonlyMap<string, string>} origins introduction id → mini-site origin
 * @param {{ rootPurpose?: string }} [options]
 * @returns {Map<string, string>} collection id → address
 */
export function introductionLinks(collections, origins, { rootPurpose = 'artistic-introduction-root' } = {}) {
  /** @type {Map<string, string>} */
  const urls = new Map()
  const marker = collections.find(c => c.purpose === rootPurpose)
  if (!marker) return urls
  const children = childrenOf(collections)
  const introduction = (children.get(marker.id) ?? [])[0]
  const origin = introduction ? origins.get(introduction.id) : undefined
  if (!introduction || !origin) return urls
  urls.set(introduction.id, `${origin}/#/`)
  ;(children.get(introduction.id) ?? []).forEach((theme, t) => {
    urls.set(theme.id, `${origin}/#/theme/${t + 1}/1`)
    ;(children.get(theme.id) ?? []).forEach((page, p) => urls.set(page.id, `${origin}/#/theme/${t + 1}/${p + 1}`))
  })
  return urls
}
