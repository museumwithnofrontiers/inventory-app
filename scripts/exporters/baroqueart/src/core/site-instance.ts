import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

/** The site's own instance file, `scripts/exporters/instances/baroqueart.json`. */
const INSTANCE_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances', 'baroqueart.json')

export interface SiteInstance {
  /** The site's display name (the instance file's `name`). */
  name: string
  /** The projects the site is home to, primary first (the instance file's `project_ids`). */
  projectIds: string[]
}

/**
 * Discover Baroque Art's identity, read from its instance file rather than
 * from a legacy project code: its name and the UUIDs of the projects whose
 * records it is home to.
 */
export function loadSiteInstance(file: string = INSTANCE_FILE): SiteInstance {
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  const name = data['name']
  const projectIds = data['project_ids']
  if (typeof name !== 'string' || name.trim() === '') throw new Error(`${file}: "name" must be a non-empty string`)
  if (!Array.isArray(projectIds) || projectIds.length === 0 || !projectIds.every(id => typeof id === 'string')) {
    throw new Error(`${file}: "project_ids" must be a non-empty array of project UUIDs`)
  }
  return { name, projectIds: projectIds as string[] }
}
