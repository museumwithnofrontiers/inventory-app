import { loadSites, siteLink } from '../../../shared/sites.mjs'
import { loadSiteProjects } from '../../../shared/site-configuration.mjs'

/**
 * Each project's home site and colour, as the dxa-gallery packages ship them
 * (dxa-gallery `src/core/site-urls.ts`, inventory-app#2883; pass 3, V7/V8/V13
 * on the hub's side). Kept the same so the hub's object sheets and partner
 * badges read the same fields as a gallery's.
 */

let sites: ReturnType<typeof loadSites> | null = null

function siteBySlug(slug: string | null | undefined) {
  if (!slug) return null
  sites ??= loadSites()
  return sites.find(site => site.slug === slug) ?? null
}

/** An item's page on a site (its instance file's `item_path`), or null. */
export function siteItemUrl(slug: string | null | undefined, itemId: string): string | null {
  const site = siteBySlug(slug)
  return site ? siteLink(site, site.itemPath, itemId).url : null
}

/**
 * Project UUID → the slug of the site that is its records' home: a
 * standalone site's own `project_ids`, else the gallery or exhibition site
 * whose instance file names the project (`project_id`; the first by
 * collection id should two ever share one). A project with no site of its
 * own (MWNF Galleries) has none.
 */
export function homeSiteByProject(
  homeSites: { byProject: ReadonlyMap<string, string>; bySiteCollection: ReadonlyMap<string, string> },
  siteProjects: ReadonlyMap<string, string> = loadSiteProjects()
): Map<string, string> {
  const homes = new Map(homeSites.byProject)
  const collections = [...homeSites.bySiteCollection.keys()].sort()
  for (const collectionId of collections) {
    const projectId = siteProjects.get(collectionId)
    const slug = homeSites.bySiteCollection.get(collectionId)
    if (projectId && slug && !homes.has(projectId)) homes.set(projectId, slug)
  }
  return homes
}

/**
 * The colour a project wears on the sites: its home site's, every exhibition
 * site's in the exhibitions' colour, and a project with no site of its own in
 * the galleries' colour. A token the viewer turns into its class; null for a
 * home site with no colour of its own.
 */
const TONE_BY_SITE: Readonly<Record<string, string>> = {
  islamicart: 'isl',
  baroqueart: 'dba',
  sharinghistory: 'awe',
  carpets: 'dca',
  glass: 'dga',
}

export function projectTone(homeSite: string | null | undefined): string | null {
  if (homeSite === null || homeSite === undefined) return 'galleries'
  if (TONE_BY_SITE[homeSite]) return TONE_BY_SITE[homeSite]!
  const site = siteBySlug(homeSite)
  return site && (site.kind === 'exhibition' || site.kind === 'minisite') ? 'exh' : null
}

/**
 * Two records' legacy keys in the order the gallery viewer compared them
 * before pass 3 (viewer-core `compareKeys`): segment by segment, numbers as
 * numbers, text in English collation. A record without a key comes last.
 * Used only to cut `sort_key` at export (the frozen-at-cutover exception,
 * as `legacy_paths.json`), so the viewer never reads the key.
 */
export function legacyKeyOrder(a: string | null, b: string | null): number {
  if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1)
  const left = a.split(':')
  const right = b.split(':')
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i] ?? ''
    const y = right[i] ?? ''
    if (x === y) continue
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y)
    return x.localeCompare(y, 'en')
  }
  return 0
}
