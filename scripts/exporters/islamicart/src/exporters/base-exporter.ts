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
    // Only the site's own languages (its instance file): a text in another
    // language is one the site can't show, so it doesn't ship.
    const siteLanguages = new Set(this.context.site.languages)
    this._langCodeMap = new Map(
      rows.filter(r => codes.has(r.id) && siteLanguages.has(r.id)).map(r => [r.id, codes.get(r.id) as string])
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
}
