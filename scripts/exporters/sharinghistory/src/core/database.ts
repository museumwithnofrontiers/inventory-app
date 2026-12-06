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
   * The context of each project (`projects.context_id`), in argument order.
   * Item, collection and timeline texts are read in these contexts only, so
   * that another site's texts of the same record (Explore's, say) never
   * overwrite the site's own.
   */
  async resolveContextIds(projectIds: string[]): Promise<string[]> {
    if (projectIds.length === 0) return []
    const rows = await this.query<{ id: string; context_id: string | null }>(
      `SELECT id, context_id FROM projects WHERE id IN (${projectIds.map(() => '?').join(', ')})`,
      projectIds
    )
    const contextById = new Map(rows.map(r => [r.id, r.context_id]))
    const missing = projectIds.filter(id => !contextById.has(id))
    if (missing.length > 0) throw new Error(`Projects not found: ${missing.join(', ')}`)
    const withoutContext = projectIds.filter(id => !contextById.get(id))
    if (withoutContext.length > 0) throw new Error(`Projects without a context: ${withoutContext.join(', ')}`)
    // Argument order, not DB order: the IN (...) query gives no ordering guarantee.
    return projectIds.map(id => contextById.get(id) as string)
  }
}
