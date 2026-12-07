// @ts-check
/**
 * Where a record comes from, as Explore names it (Explore pass 3, shared in
 * pass 8): an Exhibition Trails (Travels) record, a Virtual Museum one, a
 * Sharing History one or Explore's own. Explore orders a monument's records
 * by it and labels its search results with it; the global search opens an
 * Explore monument on its first record by it (`pages.mjs`). Derived from the
 * model and the sites, never from a legacy key:
 *
 * - no project, or Explore's own (the project of the Explore root's context,
 *   pass 11): Explore's own record (its monuments' texts);
 * - shown by the Travels site (an item of its trails' locations): `trails`;
 * - its project's home site is Sharing History: `sharingHistory`;
 * - any other project: `virtualMuseum`.
 *
 * Types are in `record-source.d.mts`.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INSTANCES_DIR, resolveItemSites } from './sites.mjs'

/** The order Explore lists a monument's records in, by source. */
export const RECORD_SOURCES = Object.freeze(['trails', 'virtualMuseum', 'sharingHistory', 'explore'])

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** @type {ReadonlySet<string>} */
const NO_PROJECTS = new Set()

/**
 * @param {{ project_id: string | null }} item
 * @param {readonly string[]} showingSites the slugs of the sites that show it
 * @param {string | null} homeSite its project's home site, if any
 * @param {ReadonlySet<string>} [exploreProjectIds] Explore's own projects (`loadExploreProjectIds`)
 * @returns {'trails' | 'virtualMuseum' | 'sharingHistory' | 'explore'}
 */
export function recordSource(item, showingSites, homeSite, exploreProjectIds = NO_PROJECTS) {
  if (item.project_id === null || exploreProjectIds.has(item.project_id)) return 'explore'
  if (showingSites.includes('travels')) return 'trails'
  if (homeSite === 'sharinghistory') return 'sharingHistory'
  return 'virtualMuseum'
}

/**
 * A source's place in `RECORD_SOURCES`; an unknown one goes last.
 *
 * @param {string | null | undefined} source
 * @returns {number}
 */
export function recordSourceRank(source) {
  const rank = RECORD_SOURCES.indexOf(/** @type {any} */ (source))
  return rank === -1 ? RECORD_SOURCES.length : rank
}

/**
 * Explore's own projects: those of the context of the Explore site's root
 * (the collection of purpose `explore-root`). Legacy had none; the importer
 * creates one (pass 11, `mwnf3_explore:project`).
 *
 * @param {import('./sites.d.mts').Query} query
 * @returns {Promise<Set<string>>}
 */
export async function loadExploreProjectIds(query) {
  const rows = /** @type {{ id: string }[]} */ (
    await query(
      `SELECT DISTINCT p.id
       FROM projects p
       JOIN collections c ON c.context_id = p.context_id
       WHERE c.purpose = 'explore-root' AND c.parent_id IS NULL
       ORDER BY p.id`
    )
  )
  return new Set(rows.map(row => row.id))
}

/**
 * Each project's home site: the slug of the instance file that lists the
 * project in its `project_ids`.
 *
 * @param {string} [dir]
 * @returns {Map<string, string>}
 */
export function loadHomeSites(dir = INSTANCES_DIR) {
  /** @type {Map<string, string>} */
  const byProject = new Map()
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
    const path = join(dir, file)
    /** @type {Record<string, unknown>} */
    let data
    try {
      data = JSON.parse(readFileSync(path, 'utf-8'))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Invalid JSON in instance file ${path}: ${message}`, { cause: err })
    }
    const slug = data['slug']
    const projectIds = data['project_ids']
    if (typeof slug !== 'string' || projectIds === undefined) continue
    if (!Array.isArray(projectIds) || projectIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
      throw new Error(`Instance file ${path}: "project_ids" must be an array of lowercase UUIDs.`)
    }
    for (const id of /** @type {string[]} */ (projectIds)) {
      const other = byProject.get(id)
      if (other && other !== slug) throw new Error(`Instance file ${path}: project ${id} is already the home of "${other}".`)
      byProject.set(id, slug)
    }
  }
  return byProject
}

/**
 * The source of each of these items.
 *
 * @param {import('./sites.d.mts').Query} query
 * @param {string[]} itemIds
 * @param {import('./sites.d.mts').Site[]} sites
 * @param {ReadonlyMap<string, string>} homeSites project id → home site slug
 * @returns {Promise<Map<string, 'trails' | 'virtualMuseum' | 'sharingHistory' | 'explore'>>}
 */
export async function recordSources(query, itemIds, sites, homeSites) {
  /** @type {Map<string, 'trails' | 'virtualMuseum' | 'sharingHistory' | 'explore'>} */
  const out = new Map()
  const ids = [...new Set(itemIds)]
  if (ids.length === 0) return out
  const showing = await resolveItemSites(query, ids, sites)
  const exploreProjectIds = await loadExploreProjectIds(query)
  for (let start = 0; start < ids.length; start += 500) {
    const part = ids.slice(start, start + 500)
    const rows = /** @type {{ id: string, project_id: string | null }[]} */ (
      await query(`SELECT id, project_id FROM items WHERE id IN (${part.map(() => '?').join(', ')}) ORDER BY id`, part)
    )
    for (const row of rows) {
      const sitesOf = (showing.get(row.id) ?? []).map(link => link.site)
      out.set(
        row.id,
        recordSource(row, sitesOf, row.project_id ? (homeSites.get(row.project_id) ?? null) : null, exploreProjectIds)
      )
    }
  }
  return out
}
