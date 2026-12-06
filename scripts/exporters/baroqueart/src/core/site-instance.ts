import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

/** The site's own instance file, `scripts/exporters/instances/baroqueart.json`. */
const INSTANCE_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'instances',
  'baroqueart.json'
)

const LANGUAGE_PATTERN = /^[a-z]{3}$/

export interface SiteInstance {
  /** The site's display name (the instance file's `name`). */
  name: string
  /** The projects the site is home to, primary first (the instance file's `project_ids`). */
  projectIds: string[]
  /**
   * The languages the website offers its interface in (the instance file's
   * `languages`, ISO 639-3 ids): a setting of the site, the list legacy
   * Discover Baroque Art offered (`Extras::getglobalLanguages`: English only).
   */
  languages: string[]
}

/** An instance file's `languages`: a non-empty list of ISO 639-3 ids, or the error message. */
export function parseLanguages(value: unknown): string[] | string {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every(id => typeof id === 'string' && LANGUAGE_PATTERN.test(id))
  ) {
    return '"languages" must be a non-empty list of ISO 639-3 language ids'
  }
  return value as string[]
}

/**
 * Discover Baroque Art's identity, read from its instance file rather than
 * from a legacy project code: its name, the UUIDs of the projects whose
 * records it is home to and the languages it offers.
 */
export function loadSiteInstance(file: string = INSTANCE_FILE): SiteInstance {
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  const name = data['name']
  const projectIds = data['project_ids']
  if (typeof name !== 'string' || name.trim() === '')
    throw new Error(`${file}: "name" must be a non-empty string`)
  if (
    !Array.isArray(projectIds) ||
    projectIds.length === 0 ||
    !projectIds.every(id => typeof id === 'string')
  ) {
    throw new Error(`${file}: "project_ids" must be a non-empty array of project UUIDs`)
  }
  const languages = parseLanguages(data['languages'])
  if (typeof languages === 'string') throw new Error(`${file}: ${languages}`)
  return {
    name,
    projectIds: projectIds as string[],
    languages,
  }
}
