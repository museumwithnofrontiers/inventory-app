import mysql from 'mysql2/promise'
import { MYSQL_CONNECTION_OPTIONS } from '../../../shared/mysql-options.mjs'
import { siteProjectId } from '../../../shared/site-configuration.mjs'
import type { Exhibition, Theme } from './types.js'
import { itemShipped } from '../../../shared/drafts.mjs'

interface CollectionRow {
  id: string
  backward_compatibility: string
  type: string
  draft?: number | boolean | null
  context_id?: string | null
  cover_item_id?: string | null
  extra: unknown
}

interface MemberRow {
  item_id: string
  project_id: string | null
}

interface ProjectRow {
  id: string
  internal_name: string | null
  context_id: string | null
}

interface ThemeRow {
  id: string
  internal_name: string
  backward_compatibility: string | null
  display_order: number | null
  parent_id: string | null
  cover_item_id?: string | null
  draft?: number | boolean | null
}

export class Database {
  private connection: mysql.Connection | null = null

  async connect(): Promise<void> {
    this.connection = await mysql.createConnection({
      ...MYSQL_CONNECTION_OPTIONS,
      host: process.env['DB_HOST'] ?? 'localhost',
      port: parseInt(process.env['DB_PORT'] ?? '3306', 10),
      user: process.env['DB_USERNAME'] ?? 'root',
      password: process.env['DB_PASSWORD'] ?? '',
      database: process.env['DB_DATABASE'] ?? 'inventory',
    })
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.end()
      this.connection = null
    }
  }

  async query<T>(sql: string, params?: (string | number | null)[]): Promise<T[]> {
    if (!this.connection) {
      throw new Error('Database not connected')
    }
    const [rows] = await this.connection.execute(sql, params)
    return rows as T[]
  }

  /**
   * Resolve the exhibition collection this exporter is pinned to.
   *
   * A DXA exhibition is one `collections` row of type 'exhibition', identified
   * by its UUID — the instance file is the only place a legacy id appears, and
   * it is resolved to this UUID ahead of time, once, via `php artisan
   * importer:find-collection`. Everything the site shows hangs off the row:
   * the membership union in `collection_item` and the curated theme tree in
   * child collections. The site's own settings are its instance file's named
   * fields (pass 8, E2a), read by the CLI, not here.
   */
  async resolveExhibition(collectionId: string): Promise<Exhibition> {
    const rows = await this.query<CollectionRow>(
      `SELECT id, backward_compatibility, type, draft, context_id, cover_item_id, extra
       FROM collections
       WHERE id = ?`,
      [collectionId]
    )

    const row = rows[0]
    if (!row) {
      throw new Error(
        `Exhibition collection not found: ${collectionId}\n` +
          `Run: php artisan importer:find-collection exhibition <legacy id|slug|exact English title> --json ` +
          `to look up the right collection UUID.`
      )
    }

    if (row.type !== 'exhibition') {
      throw new Error(
        `${collectionId} is a '${row.type}', not an 'exhibition'. ` +
          `Galleries have no curated theme layer — use scripts/exporters/dxa-gallery instead.`
      )
    }

    // A draft exhibition ships nowhere (M17 B3): there is no package to export.
    if (row.draft === true || Number(row.draft) === 1) {
      throw new Error(`Exhibition ${collectionId} is a draft (collections.draft): it ships nowhere`)
    }

    return {
      id: row.id,
      backwardCompatibility: row.backward_compatibility,
      contextId: row.context_id ?? null,
      coverItemId: row.cover_item_id ?? null,
      // The exhibition's own project: `project_id` in its instance file
      // (developer configuration), not the anchor's legacy project code.
      projectId: siteProjectId(row.id),
    }
  }

  /**
   * The curated theme tree.
   *
   * Themes and sub-themes are both `collections.type = 'theme'` — the nesting
   * lives in `parent_id`, not in the type. A top-level theme's parent is the
   * exhibition collection; a sub-theme's parent is a theme. Legacy nests
   * exactly one level (`isSubTheme` in the API), and this exporter ships the
   * flat list with `parentId` so the viewer builds the same shape without
   * having to trust that depth.
   *
   * The theme id in the keyspace is NOT the display order and the two must not
   * be conflated: on some exhibitions the top-level theme ids skip numbers or
   * run out of sequence entirely, so the rule has to be inherited rather than
   * re-derived from whichever site is in front of you.
   */
  async resolveThemes(collectionId: string): Promise<Theme[]> {
    const rows = await this.query<ThemeRow>(
      `SELECT c.id, c.internal_name, c.backward_compatibility, c.display_order,
              c.parent_id, c.cover_item_id, c.draft
       FROM collections c
       WHERE c.type = 'theme'
         AND (c.parent_id = ?
              OR c.parent_id IN (SELECT id FROM (
                   SELECT id FROM collections WHERE type = 'theme' AND parent_id = ?
                 ) AS top_level))
       ORDER BY c.display_order, c.internal_name`,
      [collectionId, collectionId]
    )

    // A draft theme and the sub-themes under it ship nowhere (M17 B3); a draft
    // cover picture is left out where themes.json is written.
    const isSet = (flag: number | boolean | null | undefined) => flag === true || Number(flag) === 1
    const drafts = new Set(rows.filter(row => isSet(row.draft)).map(row => row.id))
    return rows
      .filter(row => !drafts.has(row.id) && !(row.parent_id !== null && drafts.has(row.parent_id)))
      .map(row => ({
        id: row.id,
        backwardCompatibility: row.backward_compatibility,
        internalName: row.internal_name,
        displayOrder: row.display_order ?? 0,
        parentId: row.parent_id,
        coverPictureItemId: row.cover_item_id ?? null,
      }))
  }

  /**
   * The exhibition's item universe: the members of its collection.
   *
   * Legacy computed this as an OR predicate — items of the exhibition's native
   * mwnf3 project UNION items listed in the six `thg_gallery_*` link tables.
   * The importer materializes that union in `collection_item`
   * (museumwithnofrontiers/inventory-app#1517, gap G1), so membership is a plain join here.
   *
   * 'picture' children are excluded: they ship as `images` on their parent, and
   * separately as the curated selections of `themes.json`.
   */
  async resolveMembers(collectionId: string): Promise<MemberRow[]> {
    return this.query<MemberRow>(
      `SELECT i.id AS item_id, i.project_id
       FROM collection_item ci
       JOIN items i ON i.id = ci.item_id
       WHERE ci.collection_id = ?
         AND i.type IN ('object', 'monument')
         AND ${itemShipped('i')}
       ORDER BY i.type, i.display_order, i.internal_name`,
      [collectionId]
    )
  }

  /**
   * Per-item project name (for the run's log) and own-project context, for the member items.
   *
   * An exhibition mixes its own records with BORROWED ones in whatever
   * proportion its curator chose, and the proportion is not a property of the
   * format — an exhibition's own project may hold a small minority of its
   * members, or most of them. So neither the project key shown on the item
   * sheet nor the context that selects its canonical translation can be a
   * per-export constant.
   */
  async resolveItemProjects(members: MemberRow[]): Promise<{
    projectKeys: Map<string, string>
    ownContextIds: Map<string, string>
  }> {
    const projectKeys = new Map<string, string>()
    const ownContextIds = new Map<string, string>()

    const projectIds = [...new Set(members.map(m => m.project_id).filter((p): p is string => !!p))]
    if (projectIds.length === 0) return { projectKeys, ownContextIds }

    const placeholders = projectIds.map(() => '?').join(', ')
    const projects = await this.query<ProjectRow>(
      `SELECT id, internal_name, context_id
       FROM projects
       WHERE id IN (${placeholders})`,
      projectIds
    )

    const keyByProject = new Map<string, string>()
    const contextByProject = new Map<string, string>()
    for (const project of projects) {
      // Named in the run's log by the project's own name, not a legacy code.
      if (project.internal_name) keyByProject.set(project.id, project.internal_name)
      if (project.context_id) contextByProject.set(project.id, project.context_id)
    }

    for (const member of members) {
      if (!member.project_id) continue
      const key = keyByProject.get(member.project_id)
      if (key) projectKeys.set(member.item_id, key)
      const contextId = contextByProject.get(member.project_id)
      if (contextId) ownContextIds.set(member.item_id, contextId)
    }

    return { projectKeys, ownContextIds }
  }
}
