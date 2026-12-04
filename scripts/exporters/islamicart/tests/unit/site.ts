import type { SiteSettings } from '../../src/core/site-instance.js'

/** The site settings the unit tests export with: two projects, each with its root collection. */
export const TEST_SITE: SiteSettings = {
  slug: 'islamicart',
  name: 'Discover Islamic Art',
  packageName: '@museumwnf/islamicart-data',
  projectIds: ['isl-uuid', 'epm-uuid'],
  rootCollectionIds: ['isl-root', 'epm-root'],
  languages: ['ara', 'deu', 'ell', 'eng', 'spa', 'fra', 'ita', 'por', 'swe', 'tur'],
  thematicGalleryRootIds: ['galleries-root'],
  travelBooksProjectId: null,
  unlinkedTimelines: true,
  dynastyGlossary: true,
}
