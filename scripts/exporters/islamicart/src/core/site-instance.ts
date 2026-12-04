import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'

/**
 * The Discover Islamic Art site's settings, from its instance file
 * (`scripts/exporters/instances/islamicart.json`): which inventory records
 * the site is, named by their ids. Nothing here is read from a legacy key:
 * the exporter computes on the inventory's own ids (pass 1 of the
 * legacy-free exporter).
 */
export interface SiteSettings {
  slug: string
  name: string
  packageName: string
  /** The site's projects, the primary one first (Discover Islamic Art, then Explore Islamic Art Collections). */
  projectIds: string[]
  /** The collections the site's trees hang from, one per project: the export walks the tree below them. */
  rootCollectionIds: string[]
  /** The languages the site's switcher offers (ISO 639-3 ids), when the items carry them. */
  languages: string[]
  /** The collections the Thematic Galleries hang from: an item sheet names the galleries (their children) that place the item. */
  thematicGalleryRootIds: string[]
  /** The project whose works are the MWNF Travel Books an item sheet links to, or null for none. */
  travelBooksProjectId: string | null
  /** Ship the country timelines that belong to no collection (they are this site's). */
  unlinkedTimelines: boolean
  /** Ship the glossary terms the dynasty texts link (the dynasties are this site's). */
  dynastyGlossary: boolean
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const LANGUAGE_PATTERN = /^[a-z]{3}$/

/** The instance file of the site, resolved against scripts/exporters/instances/ (the exporter runs from its own folder). */
export function siteInstancePath(slug = 'islamicart'): string {
  return resolve(process.cwd(), '..', 'instances', `${slug}.json`)
}

/** Reads and checks the site's settings. Throws, naming every problem, on an invalid file. */
export function loadSiteSettings(path = siteInstancePath()): SiteSettings {
  if (!existsSync(path)) throw new Error(`Instance file not found: ${path}`)
  const data = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, unknown>
  return parseSiteSettings(data, path)
}

/** Checks an instance file's contents. Exported for unit tests. */
export function parseSiteSettings(data: Record<string, unknown>, path = 'islamicart.json'): SiteSettings {
  const errors: string[] = []
  const text = (key: string): string => {
    const value = data[key]
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`"${key}" must be a non-empty string`)
      return ''
    }
    return value
  }
  const ids = (key: string): string[] => {
    const value = data[key]
    if (!Array.isArray(value) || value.length === 0 || value.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
      errors.push(`"${key}" must be a non-empty list of lowercase UUIDs`)
      return []
    }
    return value as string[]
  }
  const flag = (key: string): boolean => {
    const value = data[key] ?? false
    if (typeof value !== 'boolean') errors.push(`"${key}" must be true or false`)
    return value === true
  }
  const slug = text('slug')
  const name = text('name')
  const packageName = text('package_name')
  const projectIds = ids('project_ids')
  const rootCollectionIds = ids('root_collection_ids')
  const thematicGalleryRootIds = data['thematic_gallery_root_ids'] === undefined ? [] : ids('thematic_gallery_root_ids')
  const languages = data['languages']
  if (!Array.isArray(languages) || languages.length === 0 || languages.some(l => typeof l !== 'string' || !LANGUAGE_PATTERN.test(l))) {
    errors.push('"languages" must be a non-empty list of ISO 639-3 language ids')
  }
  const travelBooks = data['travel_books_project_id'] ?? null
  if (travelBooks !== null && (typeof travelBooks !== 'string' || !UUID_PATTERN.test(travelBooks))) {
    errors.push('"travel_books_project_id" must be a lowercase UUID or null')
  }
  const unlinkedTimelines = flag('unlinked_timelines')
  const dynastyGlossary = flag('dynasty_glossary')
  if (errors.length > 0) throw new Error(`Invalid instance file ${path}:\n  - ${errors.join('\n  - ')}`)
  return {
    slug,
    name,
    packageName,
    projectIds,
    rootCollectionIds,
    languages: languages as string[],
    thematicGalleryRootIds,
    travelBooksProjectId: travelBooks as string | null,
    unlinkedTimelines,
    dynastyGlossary,
  }
}
