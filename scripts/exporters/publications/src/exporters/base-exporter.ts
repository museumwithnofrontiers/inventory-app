import { writeFile } from 'fs/promises'
import { mkdirSync, createWriteStream } from 'fs'
import { resolve, dirname } from 'path'
import { createGzip } from 'zlib'
import { pipeline } from 'stream/promises'
import { Readable } from 'stream'
import type { ExportContext, ExportResult } from '../core/types.js'
import { publishedLanguageCodes } from '../../../shared/iso-codes.mjs'

export abstract class BaseExporter {
  protected context: ExportContext
  private _langCodeMap: Map<string, string> | null = null

  constructor(context: ExportContext) {
    this.context = context
  }

  abstract getName(): string
  abstract export(): Promise<ExportResult>

  protected get db() {
    return this.context.db
  }

  protected get projectIds() {
    return this.context.projectIds
  }

  protected get scope() {
    return this.context.scope
  }

  protected get baseUrl() {
    return this.context.baseUrl
  }

  protected get logger() {
    return this.context.logger
  }

  /**
   * Returns a map from language id (3-char ISO, e.g. 'eng') to the 2-char
   * ISO 639-1 code used as the key in exported JSON (e.g. 'en', 'sv'), for
   * the languages in `PUBLISHED_LANGUAGES` (shared/iso-codes.mjs).
   * Result is cached within the exporter instance.
   */
  protected async buildLangCodeMap(): Promise<Map<string, string>> {
    if (this._langCodeMap) return this._langCodeMap

    const rows = await this.db.query<{ id: string }>(`SELECT id FROM languages`)
    const codes = publishedLanguageCodes()
    this._langCodeMap = new Map(
      rows.filter(r => codes.has(r.id)).map(r => [r.id, codes.get(r.id) as string])
    )
    return this._langCodeMap
  }

  /** Writes compact JSON + a .gz companion. Creates parent directories as needed. */
  protected async writeJson(filename: string, data: unknown): Promise<void> {
    const filePath = resolve(this.context.outputDir, filename)
    mkdirSync(dirname(filePath), { recursive: true })
    // Pass 12: links already on the new sites, so the site rewrites none.
    const rewrite = this.context.newSiteLinks
    // Rewritten on the plain JSON values, so a Date stays its ISO string.
    const json = JSON.stringify(rewrite ? rewrite(JSON.parse(JSON.stringify(data))) : data)
    await writeFile(filePath, json, 'utf-8')
    await pipeline(
      Readable.from([Buffer.from(json, 'utf-8')]),
      createGzip(),
      createWriteStream(filePath + '.gz')
    )
  }

  /**
   * Writes one translation file per language under translations/{entityName}.{lang}.json.
   * byLang maps lang code → { [entityId]: stripped translation fields }.
   */
  protected async writeTranslationFiles(
    entityName: string,
    byLang: Map<string, Record<string, unknown>>
  ): Promise<void> {
    for (const [lang, data] of byLang) {
      await this.writeJson(`translations/${entityName}.${lang}.json`, data)
    }
  }

  /** Returns a shallow copy of obj with null-valued keys removed. */
  protected stripNulls(obj: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null))
  }

  protected placeholders(count: number): string {
    return Array.from({ length: count }, () => '?').join(', ')
  }

  /** Build the public picture URL for a bare filename stored in the DB (e.g. "uuid.jpg"). */
  protected imageUrl(path: string): string {
    return `${this.baseUrl}/pub/${path}`
  }

  /**
   * Build the public document URL for a publication document's stored name
   * (`<uuid>.pdf`): `/doc` serves only publication documents (ADR 004).
   */
  protected documentUrl(path: string): string {
    return `${this.baseUrl}/doc/${path}`
  }

  protected get sites() {
    return this.context.sites
  }
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
export function parseJson(raw: unknown): unknown | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw
  try {
    return JSON.parse(raw as string) as unknown
  } catch {
    return null
  }
}
