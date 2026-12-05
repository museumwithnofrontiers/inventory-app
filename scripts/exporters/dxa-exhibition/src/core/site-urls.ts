import { loadSites, siteLink } from '../../../shared/sites.mjs'
import { loadSiteProjects } from '../../../shared/site-configuration.mjs'

/**
 * The purpose of the collection every thematic gallery hangs under: the
 * galleries hub lists its children (galleries/src/exporters/galleries-exporter.ts),
 * and a gallery's siblings and "On display in" galleries are found the same way,
 * never by a legacy key.
 */
export const GALLERIES_ROOT_PURPOSE = 'galleries-root'

/**
 * The purpose of the collection the thematic exhibitions hang under. Several
 * collections carry it (Discover Islamic Art's, Sharing History's, …): the
 * thematic one is the one sharing the galleries root's context.
 */
export const EXHIBITIONS_ROOT_PURPOSE = 'exhibitions-root'

let sites: ReturnType<typeof loadSites> | null = null

function siteBySlug(slug: string | null | undefined) {
  if (!slug) return null
  sites ??= loadSites()
  return sites.find(site => site.slug === slug) ?? null
}

/**
 * A site's home page, from its instance file (`origin`, or the GitHub Pages
 * address until the site has a domain of its own), in the hash-route form the
 * websites use. Null when no instance file has the slug.
 */
export function siteHomeUrl(slug: string | null | undefined): string | null {
  const site = siteBySlug(slug)
  return site ? `${site.origin}/#/` : null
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
 * collection id should two ever share one). Legacy's item sheet pointed at
 * the record in that home database; a project with no site of its own (the
 * galleries' common one) has none.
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
 * The colour a project wears on the sites (pass 3, V7/V8/V16): its home
 * site's (Discover Islamic Art and Explore Islamic Art Collections share
 * Islamic Art's), every exhibition site's in the exhibitions' colour, and a
 * project with no site of its own in the galleries' colour. A token the
 * viewer turns into its class (`mwnf-chip--…`, `mwnf-dxa-partner-badge--…`);
 * null for a home site with no colour of its own.
 */
const TONE_BY_SITE: Readonly<Record<string, string>> = {
  islamicart: 'isl',
  baroqueart: 'dba',
  sharinghistory: 'awe',
  carpets: 'dca',
  glass: 'dga',
  // dxa-exhibition only (pass 6): Explore's records wear Explore's colour, which
  // the exhibition viewer reads instead of the record's legacy key prefix.
  explore: 'explore',
}

export function projectTone(homeSite: string | null | undefined): string | null {
  if (homeSite === null || homeSite === undefined) return 'galleries'
  if (TONE_BY_SITE[homeSite]) return TONE_BY_SITE[homeSite]!
  const site = siteBySlug(homeSite)
  return site && (site.kind === 'exhibition' || site.kind === 'minisite') ? 'exh' : null
}
