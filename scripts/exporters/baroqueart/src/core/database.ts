import mysql from 'mysql2/promise'
import { MYSQL_CONNECTION_OPTIONS } from '../../../shared/mysql-options.mjs'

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
   * The site's scope from inventory concepts only: the projects the site is
   * home to (its instance file's `project_ids`), each project's context
   * (`projects.context_id`), and the collection that represents the primary
   * project — the one collection of that context with no parent.
   *
   * Ids come back in argument order: `projectIds[0]` is the primary project.
   */
  async resolveSiteScope(projectIds: string[]): Promise<SiteScope> {
    if (projectIds.length === 0) throw new Error('The site names no project (instance file `project_ids`)')
    const placeholders = projectIds.map(() => '?').join(', ')
    const rows = await this.query<{ id: string; context_id: string | null }>(
      `SELECT id, context_id FROM projects WHERE id IN (${placeholders})`,
      projectIds
    )
    const byId = new Map(rows.map(r => [r.id, r]))
    const missing = projectIds.filter(id => !byId.has(id))
    if (missing.length > 0) throw new Error(`Projects not found: ${missing.join(', ')}`)
    const noContext = projectIds.filter(id => !byId.get(id)!.context_id)
    if (noContext.length > 0) throw new Error(`Projects without a context: ${noContext.join(', ')}`)
    const contextIds = projectIds.map(id => byId.get(id)!.context_id as string)

    const roots = await this.query<{ id: string }>(
      `SELECT id FROM collections WHERE context_id = ? AND parent_id IS NULL ORDER BY id`,
      [contextIds[0]!]
    )
    if (roots.length !== 1) {
      throw new Error(
        `Expected one root collection (no parent) in context ${contextIds[0]}, found ${roots.length}`
      )
    }
    return { projectIds, contextIds, rootCollectionId: roots[0]!.id }
  }
}

export interface SiteScope {
  projectIds: string[]
  contextIds: string[]
  /** The collection that represents the primary project: its context's only parentless collection. */
  rootCollectionId: string
}
