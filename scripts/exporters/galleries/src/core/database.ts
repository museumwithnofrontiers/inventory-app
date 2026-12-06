import mysql from 'mysql2/promise'
import { MYSQL_CONNECTION_OPTIONS } from '../../../shared/mysql-options.mjs'
import type { Hub } from './types.js'
import { itemShipped } from '../../../shared/drafts.mjs'

/** A member item and its project. */
export interface MemberRow {
  item_id: string
  project_id: string | null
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
   * The hub's own collection, by its inventory UUID. Its legacy key is read
   * only because the package still carries it (`backward_compatibility`).
   */
  async resolveHub(id: string): Promise<Hub> {
    const rows = await this.query<{ id: string; backward_compatibility: string }>(
      `SELECT id, backward_compatibility FROM collections WHERE id = ?`,
      [id]
    )
    const row = rows[0]
    if (!row) {
      throw new Error(`Hub collection not found: ${id} — check that the importer's phase 10 ran against this database.`)
    }
    return { id: row.id, backwardCompatibility: row.backward_compatibility }
  }

  /**
   * The hub's objects: the MWNF Galleries records (the partner project's
   * objects and monuments) of the hub's partners, the museums legacy's hub
   * listed with "View objects" (Pascal, 2026-11-06, #2425). Their 'picture'
   * children ship as `images` on their parent, as in a gallery package.
   */
  async resolveHubMembers(projectId: string): Promise<MemberRow[]> {
    return this.query<MemberRow>(
      `SELECT i.id AS item_id, i.project_id
       FROM items i
       JOIN partners p ON p.id = i.partner_id
       WHERE i.project_id = ?
         AND p.project_id = ?
         AND p.type = 'museum'
         AND i.type IN ('object', 'monument')
         AND ${itemShipped('i')}
       ORDER BY i.type, i.display_order, i.internal_name`,
      [projectId, projectId]
    )
  }

  /**
   * Each member item's own-project context, which selects its canonical
   * translation, as in the dxa-gallery exporter.
   */
  async resolveOwnContexts(members: MemberRow[]): Promise<Map<string, string>> {
    const ownContextIds = new Map<string, string>()
    const projectIds = [...new Set(members.map(m => m.project_id).filter((p): p is string => !!p))]
    if (projectIds.length === 0) return ownContextIds

    const placeholders = projectIds.map(() => '?').join(', ')
    const projects = await this.query<{ id: string; context_id: string | null }>(
      `SELECT id, context_id FROM projects WHERE id IN (${placeholders})`,
      projectIds
    )
    const contextByProject = new Map(
      projects.filter(p => p.context_id).map(p => [p.id, p.context_id as string] as const)
    )
    for (const member of members) {
      const contextId = member.project_id ? contextByProject.get(member.project_id) : undefined
      if (contextId) ownContextIds.set(member.item_id, contextId)
    }
    return ownContextIds
  }

  /**
   * The partner project's objects and monuments that the hub leaves out, by
   * reason (pass 1, I18): nothing is dropped silently. `held_elsewhere` is
   * held by no museum of the directory; `draft` is a draft, or under one.
   */
  async outOfScopeItems(projectId: string): Promise<{ reason: string; n: number }[]> {
    const rows = await this.query<{ reason: string; n: number | string }>(
      `SELECT CASE
                WHEN NOT (${itemShipped('i')}) THEN 'draft'
                ELSE 'held_elsewhere'
              END AS reason, COUNT(*) AS n
       FROM items i
       LEFT JOIN partners p ON p.id = i.partner_id
       WHERE i.project_id = ?
         AND i.type IN ('object', 'monument')
         AND (NOT COALESCE(p.project_id = ? AND p.type = 'museum', FALSE) OR NOT (${itemShipped('i')}))
       GROUP BY reason
       ORDER BY reason`,
      [projectId, projectId]
    )
    return rows.map(row => ({ reason: row.reason, n: Number(row.n) }))
  }

  /** A project's inventory UUID, checked to exist. */
  async resolveProjectId(id: string): Promise<string> {
    const rows = await this.query<{ id: string }>(`SELECT id FROM projects WHERE id = ?`, [id])
    const row = rows[0]
    if (!row) {
      throw new Error(`Project not found: ${id}`)
    }
    return row.id
  }
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
export function parseJson<T>(raw: unknown): T | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw as T
  try {
    return JSON.parse(raw as string) as T
  } catch {
    return null
  }
}
