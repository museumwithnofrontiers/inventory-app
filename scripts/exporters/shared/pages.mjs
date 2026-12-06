// @ts-check
/**
 * Which page of a site opens an item (M15, the global search).
 *
 * `sites.mjs` says which sites SHOW an item, on purpose coarsely. Most sites
 * have a page per item at their `itemPath`, but two do not:
 *
 * - **Explore** has a page per monument of a location, not per record: a
 *   location's records are grouped by `explore_monument_ids` (on their
 *   membership), and the group opens on its main record, the one from the
 *   best-ranked source (Travels, then a Virtual Museum, Sharing History,
 *   Explore's own; `record-source.mjs`, the rule Explore's package ships as
 *   each item's `source`), records of one source in membership order. Any other
 *   record of the group is shown there as related content. The page is
 *   `/monument/<main>?location=<location>`, as Explore's `findMonument()`
 *   reads it. A detail opens on its monument's page.
 * - **Travels** has no item page at all: a monument of an itinerary's
 *   location shows in that itinerary's image gallery,
 *   `/itinerary/<itinerary>?tab=vl`.
 * - **A mini-site** (kind `minisite`) has no item page either: its items show
 *   on its exhibition pages (`/exhibition/<theme>/<page>` for Islamic Art's;
 *   Baroque Art's and Sharing History's have pages of their own), numbered by
 *   legacy's layout. Every item a mini-site shows is also its product's, whose
 *   item page opens it, so its link is dropped, unless the caller asks for
 *   `minisitePages` (the global search): then it opens on the first page
 *   that places the item, by `minisite-links.mjs`'s rules, for the
 *   mini-sites numbered by them (EXHIBITION_PAGE_PARENTS). Sharing History's
 *   mini-sites number theirs otherwise (`#/theme/<n>/<page>`): still dropped.
 *
 * `resolveItemPages()` turns each SiteLink into the page that opens it, and
 * drops a link no page opens, so a link never leads to "This page does not
 * exist". The rules mirror Explore's `monumentsOf()`/`sourceOf()`
 * (museumwithnofrontiers/explore `src/composables/explore.js`) and the
 * Travels itinerary page (viewer-layout `src/travels/Itinerary.vue`): change
 * them together.
 *
 * Types are in `pages.d.mts`.
 */

import { itemShipped } from './drafts.mjs'
import { exploreMonumentsSelect, restoreExploreMonuments } from './explore-monuments.mjs'
import { exhibitionLinks, introductionLinks } from './minisite-links.mjs'
import { loadHomeSites, recordSourceRank, recordSources } from './record-source.mjs'
import { siteLink } from './sites.mjs'

/**
 * Explore's source order by legacy key prefix. Deprecated (Explore pass 8):
 * `resolveItemPages` ranks by `record-source.mjs`; kept for callers that
 * still pass `key` to `exploreMonuments`, until none is left.
 */
export const EXPLORE_SOURCES = ['mwnf3_travels:', 'mwnf3:', 'mwnf3_sharing_history:', 'mwnf3_explore:']

/**
 * Deprecated, see `EXPLORE_SOURCES`.
 * @param {string | null} key
 */
export function sourceRank(key) {
  const rank = EXPLORE_SOURCES.findIndex(prefix => (key ?? '').startsWith(prefix))
  return rank === -1 ? EXPLORE_SOURCES.length : rank
}

const CHUNK = 500
/** @param {unknown[]} values */
const marks = values => values.map(() => '?').join(', ')
/**
 * @template T
 * @param {T[]} values
 */
function chunks(values) {
  /** @type {T[][]} */
  const out = []
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK))
  return out
}

/** @param {unknown} extra */
function monumentIds(extra) {
  let value = extra
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return []
    }
  }
  const ids = /** @type {Record<string, unknown> | null} */ (value)?.['explore_monument_ids']
  return Array.isArray(ids) ? ids.map(String) : []
}

/**
 * Explore's monuments of some locations: for every record, the
 * `{ location, main }` pairs it belongs to, in location order.
 *
 * @param {{ location: string, item: string, order: number | null, source?: string | null, key?: string | null, extra: unknown }[]} members
 *   every membership of those locations, in any order; each record's `source`
 *   (`record-source.mjs`), or, deprecated, its legacy `key`
 * @returns {Map<string, { location: string, main: string }[]>}
 */
export function exploreMonuments(members) {
  const sorted = [...members].sort(
    (a, b) =>
      (a.location < b.location ? -1 : a.location > b.location ? 1 : 0) ||
      (a.order === null ? 1 : 0) - (b.order === null ? 1 : 0) ||
      (a.order ?? 0) - (b.order ?? 0) ||
      (a.item < b.item ? -1 : a.item > b.item ? 1 : 0)
  )
  /** @type {Map<string, { location: string, records: { item: string, rank: number }[] }>} */
  const groups = new Map()
  for (const m of sorted) {
    for (const id of monumentIds(m.extra)) {
      const key = `${m.location}\u0000${id}`
      const group = groups.get(key) ?? { location: m.location, records: [] }
      group.records.push({ item: m.item, rank: m.source !== undefined ? recordSourceRank(m.source) : sourceRank(m.key ?? null) })
      groups.set(key, group)
    }
  }
  /** @type {Map<string, { location: string, main: string }[]>} */
  const out = new Map()
  for (const group of groups.values()) {
    // A stable sort, as Explore's: records of one source keep the membership's order.
    const [main] = [...group.records].sort((a, b) => a.rank - b.rank)
    for (const record of group.records) {
      const list = out.get(record.item) ?? []
      if (!list.some(p => p.location === group.location && p.main === main.item)) list.push({ location: group.location, main: main.item })
      out.set(record.item, list)
    }
  }
  return out
}

/**
 * The page that opens each item on each site that shows it.
 *
 * @param {import('./sites.d.mts').Query} query
 * @param {Map<string, import('./sites.d.mts').SiteLink[]>} links what `resolveItemSites()` returned
 * @param {import('./sites.d.mts').Site[]} sites
 * @param {Map<string, string | null>} parents item id → its parent item (a detail's monument)
 * @param {{ minisitePages?: boolean, sourcesOf?: (itemIds: string[]) => Promise<Map<string, string>> }} [options]
 *   minisitePages: open a mini-site link on its page (see above); sourcesOf: each record's source
 *   (`record-source.mjs`), by default from the database and the instance files
 * @returns {Promise<Map<string, import('./sites.d.mts').SiteLink[]>>}
 */
export async function resolveItemPages(query, links, sites, parents, { minisitePages = false, sourcesOf } = {}) {
  const explore = sites.find(s => s.rule?.type === 'tree' && s.rule.rootPurpose === 'explore-root') ?? null
  const travels = sites.find(s => s.rule?.type === 'tree' && s.rule.rootPurpose === 'travels-root') ?? null

  /** @param {import('./sites.d.mts').Site | null} site */
  const holders = site => (site ? [...links].filter(([, l]) => l.some(x => x.site === site.slug)).map(([id]) => id) : [])
  const exploreIds = holders(explore)
  const travelsIds = holders(travels)

  // Every collection's type and parent, to know the locations and their itineraries.
  const collections = new Map(
    /** @type {{ id: string, parent_id: string | null, type: string, purpose: string | null }[]} */ (
      await query('SELECT id, parent_id, type, purpose FROM collections ORDER BY id')
    ).map(c => [c.id, c])
  )
  /** @param {string} id @param {string} purpose */
  const under = (id, purpose) => {
    const seen = new Set()
    for (let c = collections.get(id); c && !seen.has(c.id); c = c.parent_id ? collections.get(c.parent_id) : undefined) {
      if (c.purpose === purpose) return true
      seen.add(c.id)
    }
    return false
  }

  /** @type {Map<string, { location: string, main: string }[]>} */
  let monuments = new Map()
  if (explore && exploreIds.length) {
    // The records and their monuments' parents (a detail opens on its monument).
    const wanted = [...new Set([...exploreIds, ...exploreIds.map(id => parents.get(id)).filter(p => typeof p === 'string')])]
    const locations = new Set()
    for (const part of chunks(wanted)) {
      const rows = /** @type {{ collection_id: string }[]} */ (
        await query(`SELECT DISTINCT ci.collection_id FROM collection_item ci JOIN collections c ON c.id = ci.collection_id
                     WHERE c.type = 'location' AND ci.item_id IN (${marks(part)}) ORDER BY ci.collection_id`, part)
      )
      for (const r of rows) if (under(r.collection_id, 'explore-root')) locations.add(r.collection_id)
    }
    /** @type {{ location: string, item: string, order: number | null, source: string | null, extra: unknown }[]} */
    const members = []
    for (const part of chunks([...locations].sort())) {
      const rows = /** @type {{ collection_id: string, item_id: string, display_order: number | null, extra: unknown }[]} */ (
        restoreExploreMonuments(
          /** @type {{ extra?: unknown }[]} */ (
            await query(
              `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.extra, ${exploreMonumentsSelect('ci')}
               FROM collection_item ci JOIN items i ON i.id = ci.item_id
               WHERE ci.collection_id IN (${marks(part)}) AND ${itemShipped('i')} ORDER BY ci.collection_id, ci.item_id`,
              part
            )
          )
        )
      )
      for (const r of rows) members.push({ location: r.collection_id, item: r.item_id, order: r.display_order, source: null, extra: r.extra })
    }
    const ids = members.map(m => m.item)
    const sources = sourcesOf ? await sourcesOf(ids) : await recordSources(query, ids, sites, loadHomeSites())
    for (const m of members) m.source = sources.get(m.item) ?? null
    monuments = exploreMonuments(members)
  }

  /** @type {Map<string, string[]>} */
  const itineraries = new Map()
  if (travels && travelsIds.length) {
    for (const part of chunks(travelsIds)) {
      const rows = /** @type {{ item_id: string, collection_id: string }[]} */ (
        await query(`SELECT ci.item_id, ci.collection_id FROM collection_item ci JOIN collections c ON c.id = ci.collection_id
                     WHERE c.type = 'location' AND ci.item_id IN (${marks(part)}) ORDER BY ci.item_id, ci.collection_id`, part)
      )
      for (const r of rows) {
        const parent = collections.get(r.collection_id)?.parent_id
        if (!parent || collections.get(parent)?.type !== 'itinerary' || !under(parent, 'travels-root')) continue
        const list = itineraries.get(r.item_id) ?? []
        if (!list.includes(parent)) list.push(parent)
        itineraries.set(r.item_id, list)
      }
    }
  }

  const minisites = new Set(sites.filter(s => s.kind === 'minisite').map(s => s.slug))
  const minisiteLinks = minisitePages ? await minisitePagesOf(query, links, sites) : new Map()

  /** @type {Map<string, import('./sites.d.mts').SiteLink[]>} */
  const out = new Map()
  for (const [id, list] of links) {
    /** @type {import('./sites.d.mts').SiteLink[]} */
    const pages = []
    for (const link of list) {
      if (minisites.has(link.site)) {
        const page = minisiteLinks.get(`${id} ${link.site}`)
        if (page) pages.push(page)
        continue
      }
      if (explore && link.site === explore.slug) {
        const own = monuments.get(id) ?? []
        const parent = parents.get(id)
        const page = own[0] ?? (parent ? (monuments.get(parent) ?? [])[0] : undefined)
        if (page) {
          const route = `/monument/${page.main}?location=${page.location}`
          pages.push({ site: link.site, path: route, url: `${explore.origin}/#${route}` })
        }
        continue
      }
      if (travels && link.site === travels.slug) {
        const itinerary = (itineraries.get(id) ?? [])[0]
        if (itinerary) pages.push(siteLink(travels, '/itinerary/:id?tab=vl', itinerary))
        continue
      }
      pages.push(link)
    }
    out.set(id, pages)
  }
  return out
}

/**
 * The sites whose mini-sites number their pages by `minisite-links.mjs`:
 * Islamic Art's exporter uses it, Baroque Art's `core/site-fields.ts` is the
 * same rule (`#/exhibition/<theme>/<page>`).
 */
export const EXHIBITION_PAGE_PARENTS = ['islamicart', 'baroqueart']

/**
 * The mini-site pages of the items linked to a mini-site: `<item> <slug>` →
 * the first page of that mini-site placing the item, by `minisite-links.mjs`.
 * The collections and their members are read in the order the Islamic Art
 * exporter writes them (its `collections.json`), which those rules number.
 *
 * @param {import('./sites.d.mts').Query} query
 * @param {Map<string, import('./sites.d.mts').SiteLink[]>} links
 * @param {import('./sites.d.mts').Site[]} sites
 * @returns {Promise<Map<string, import('./sites.d.mts').SiteLink>>}
 */
async function minisitePagesOf(query, links, sites) {
  /** @type {Map<string, import('./sites.d.mts').Site>} collection id → its mini-site */
  const byCollection = new Map()
  for (const site of sites) {
    if (site.kind !== 'minisite' || !EXHIBITION_PAGE_PARENTS.includes(site.parent ?? '')) continue
    if (site.rule && 'collectionId' in site.rule) byCollection.set(site.rule.collectionId, site)
  }
  const slugs = new Set([...byCollection.values()].map(s => s.slug))
  const ids = [...links].filter(([, list]) => list.some(l => slugs.has(l.site))).map(([id]) => id)
  /** @type {Map<string, import('./sites.d.mts').SiteLink>} */
  const out = new Map()
  if (ids.length === 0) return out

  const rows = /** @type {{ id: string, parent_id: string | null, purpose: string | null, display_order: number | null }[]} */ (
    await query('SELECT id, parent_id, purpose, display_order FROM collections ORDER BY parent_id IS NOT NULL, display_order, internal_name, id')
  )
  /** @type {Map<string, string[]>} */
  const members = new Map()
  for (const part of chunks(ids.sort())) {
    const found = /** @type {{ collection_id: string, item_id: string }[]} */ (
      // A page places the item itself or one of its pictures, as `readItemFacts` reads a membership.
      await query(
        `SELECT ci.collection_id, ci.item_id, ci.display_order, ci.variant_order, ci.item_id AS placed
         FROM collection_item ci WHERE ci.item_id IN (${marks(part)})
         UNION ALL
         SELECT ci.collection_id, p.parent_id AS item_id, ci.display_order, ci.variant_order, ci.item_id AS placed
         FROM collection_item ci JOIN items p ON p.id = ci.item_id
         WHERE p.type = 'picture' AND p.parent_id IN (${marks(part)}) AND ${itemShipped('p')}
         ORDER BY collection_id, display_order, variant_order, placed`,
        [...part, ...part]
      )
    )
    for (const r of found) members.set(r.collection_id, [...(members.get(r.collection_id) ?? []), r.item_id])
  }
  const collections = rows.map(c => ({ ...c, items: members.get(c.id) ?? [] }))
  const origins = new Map([...byCollection].map(([id, site]) => [id, site.origin]))

  /** @param {string} item @param {string | undefined} slug @param {string | null | undefined} url */
  const add = (item, slug, url) => {
    const site = slug ? sites.find(s => s.slug === slug) : undefined
    if (!site || !url || !url.startsWith(`${site.origin}/#/`) || out.has(`${item} ${slug}`)) return
    out.set(`${item} ${slug}`, { site: site.slug, path: url.slice(site.origin.length + 2), url })
  }
  // Every product has its own roots (Islamic Art's, Baroque Art's, …); the
  // rules read one root each, so each root is given alone.
  /** @param {string} purpose */
  const roots = purpose => collections.filter(c => c.purpose === purpose).map(root => collections.filter(c => c.purpose !== purpose || c.id === root.id))
  for (const tree of roots('exhibitions-root')) {
    const { onDisplayIn } = exhibitionLinks(tree, origins)
    for (const [item, places] of onDisplayIn) for (const place of places) add(item, byCollection.get(place.exhibition_id)?.slug, place.url)
  }
  // An introduction: the first of its pages (in collection order) holding the item.
  for (const tree of roots('artistic-introduction-root')) {
    const urls = introductionLinks(tree, origins)
    const marker = tree.find(c => c.purpose === 'artistic-introduction-root')
    const introduction = tree.find(c => c.parent_id === marker?.id && origins.has(c.id))
    if (!introduction) continue
    const home = urls.get(introduction.id)
    for (const c of tree) {
      const url = urls.get(c.id)
      if (!url || url === home) continue
      for (const item of c.items) add(item, byCollection.get(introduction.id)?.slug, url)
    }
  }
  return out
}
