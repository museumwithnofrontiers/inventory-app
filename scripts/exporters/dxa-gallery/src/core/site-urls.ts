import { loadSites, siteLink } from '../../../shared/sites.mjs'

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
