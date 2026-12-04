import { loadSites, siteOf } from '../../../shared/sites.mjs'

/** The instance file that names this site: `scripts/exporters/instances/sharinghistory.json`. */
export const SITE_SLUG = 'sharinghistory'

/**
 * The projects the site shows, as its instance file names them (`project_ids`):
 * the inventory's own ids, never a legacy project key.
 *
 * @param dir the instance files' folder (tests pass their own)
 */
export function instanceProjectIds(dir?: string): string[] {
  const site = siteOf(SITE_SLUG, loadSites(dir))
  if (site.rule?.type !== 'project' || site.rule.projectIds.length === 0) {
    throw new Error(`Instance file ${SITE_SLUG}.json must name the site's projects in "project_ids".`)
  }
  return [...site.rule.projectIds]
}

/**
 * The root collections of the thematic exhibitions that have a site of their
 * own (instance files of kind `exhibition`): they began as thematic galleries
 * and are listed with them on an item's sheet.
 *
 * @param dir the instance files' folder (tests pass their own)
 */
export function exhibitionSiteCollectionIds(dir?: string): string[] {
  return loadSites(dir)
    .filter(site => site.kind === 'exhibition' && site.rule?.type === 'collection')
    .map(site => (site.rule as { collectionId: string }).collectionId)
    .sort()
}
