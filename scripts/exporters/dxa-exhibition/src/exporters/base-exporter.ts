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

  protected get exhibition() {
    return this.context.exhibition
  }

  /** The curated theme tree, flat. Nesting is resolved from `parentId`. */
  protected get themes() {
    return this.context.themes
  }

  /** The exhibition's item universe. Every exporter scopes its output to this. */
  protected get memberItemIds() {
    return this.context.memberItemIds
  }

  protected get baseUrl() {
    return this.context.baseUrl
  }

  protected get logger() {
    return this.context.logger
  }

  /** The instance's site slug — `manifest.site.key`. */
  protected get siteKey() {
    return this.context.siteKey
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
    // Pass 10 (V5x): links already on the new sites, so the site rewrites none.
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

  /** Returns a shallow copy of obj with null-valued and empty-array keys removed. */
  protected stripNulls(obj: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(obj).filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0))
    )
  }

  protected placeholders(count: number): string {
    return Array.from({ length: count }, () => '?').join(', ')
  }

  /** Build the public picture URL for a bare filename stored in the DB (e.g. "uuid.jpg"). */
  protected imageUrl(path: string): string {
    return `${this.baseUrl}/pub/${path}`
  }

  /**
   * The audio and video of an exhibition (legacy's theme 0) or of a theme:
   * the collection's links of type `audio` or `video` (M16 F3) that carry no
   * reading-list category (those are related content), in their Display
   * order, then by id (pass 6: chosen by type, never by a legacy key).
   * Per collection, in item media's shape.
   */
  protected async loadThemeMedia(
    collectionIds: string[],
    langCodeMap: Map<string, string>
  ): Promise<Map<string, unknown[]>> {
    const out = new Map<string, unknown[]>()
    if (collectionIds.length === 0) return out
    const rows = await this.db.query<{
      collection_id: string
      language_id: string | null
      type: string
      title: string | null
      description: string | null
      url: string
    }>(
      `SELECT linkable_id AS collection_id, language_id, type, title, description, url
       FROM links
       WHERE linkable_type = 'collection'
         AND linkable_id IN (${this.placeholders(collectionIds.length)})
         AND type IN ('audio', 'video')
         AND category IS NULL
       ORDER BY linkable_id, display_order IS NULL, display_order, id`,
      collectionIds
    )
    for (const row of rows) {
      const entry = {
        type: row.type,
        title: row.title,
        description: row.description,
        url: row.url,
        language: row.language_id ? (langCodeMap.get(row.language_id) ?? null) : null,
      }
      const bucket = out.get(row.collection_id)
      if (bucket) bucket.push(entry)
      else out.set(row.collection_id, [entry])
    }
    return out
  }
}
