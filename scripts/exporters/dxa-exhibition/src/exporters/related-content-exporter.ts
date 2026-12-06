import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { bibliographiesByLanguage } from '../../../shared/bibliography.mjs'

interface RelatedContentRow {
  id: string
  language_id: string | null
  title: string | null
  description: string | null
  authors: string | null
  category: number | null
  resource_type: string | null
  location: string | null
  country_code: string | null
  further_reading: string | null
  url: string | null
  display_order: number | null
  extra: unknown
  backward_compatibility: string | null
}

interface RelatedContentExtra {
  category_id?: number
  authors?: string
  type_resource?: string
  further_reading?: string
  entity_country?: string
  entity_location?: string
}

/**
 * `related_content.json` — the categorized reading list on `/related`.
 *
 * Pass 6 (decision D3): the entries are the exhibition collection's links
 * that carry a category (its audio and video, which ship as `media`, carry
 * none), read as they are — one entry per link. The importer writes each
 * legacy entry once (inventory-app#2924: the untranslated base row is skipped
 * when a translation carries the entry), so nothing here pairs, groups or
 * dedupes rows, and nothing reads a legacy key to choose or order them. A link
 * whose `language_id` is null is for every language (its texts keyed `und`,
 * `language: null`); otherwise it is that language's. Order: category, the
 * link's Display order, its title, then id.
 *
 * Three more things the shape has to respect:
 *
 * - **Not every entry has something to link to.** An entry can be a
 *   bibliography and nothing else — no link, no document, no title, no type.
 *   Those cannot be links (a link's `url` is required): they are the
 *   exhibition's bibliography, which the importer writes to its texts'
 *   `bibliography` column (M3, pass 10), and this exporter folds them back
 *   into the same array with `kind: "text"` and a per-language `texts` map
 *   (`bibliographyBlocks`). `kind` is what the page switches on.
 *
 * - **Documents and links are not the same field.** A document's `url` is a
 *   path on the legacy media server (never imported, so the viewer supplies
 *   the host, like the other chrome images), a link's an absolute address:
 *   `relatedContentKind` tells them apart by the url itself, and they ship as
 *   `document_path` and `url` respectively rather than as one ambiguous column.
 *
 * - **Category labels are UI strings, not data.** Legacy resolves `category_id`
 *   to "Further Reading" / "Related MWNF Content" / "Related Partner Content" /
 *   "Other Related Content" from a table that was never imported. Per the
 *   package's third design principle those belong in `scripts/site-i18n`, so
 *   the package ships the stable numeric id and the site names it.
 */
export class RelatedContentExporter extends BaseExporter {
  getName(): string {
    return 'Related content'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting related_content.json...')

    const rows = await this.db.query<RelatedContentRow>(
      `SELECT id, language_id, title, description, authors, category, resource_type, location, country_code,
              further_reading, url, display_order, extra,
              backward_compatibility
       FROM links
       WHERE linkable_type = 'collection' AND linkable_id = ?
         AND category IS NOT NULL
       ORDER BY display_order, title IS NULL, title, id`,
      [this.exhibition.id]
    )

    const langCodeMap = await this.buildLangCodeMap()
    const output: Record<string, unknown>[] = []

    for (const row of rows) {
      // A language outside the published roster: not this package's.
      const code = row.language_id ? (langCodeMap.get(row.language_id) ?? null) : null
      if (row.language_id && !code) continue
      const extra = parseJson<RelatedContentExtra>(row.extra) ?? {}
      const kind = relatedContentKind(row.url)
      const bucketKey = code ?? 'und'

      output.push(
        this.stripNulls({
          id: row.id,
          // Passthrough for the viewers that still read it; nothing is paired on it.
          legacy_id: relatedContentLegacyId(row.backward_compatibility),
          // null: the entry is for every language.
          language: code,
          // Link columns since M16 F3; `extra` for a database imported before it.
          category_id: row.category ?? extra.category_id ?? null,
          kind,
          display_order: row.display_order ?? 0,
          url: kind === 'link' ? row.url : null,
          // Legacy-hosted PDF: a path, not an absolute URL — same convention as
          // the chrome images in exhibition.json.
          document_path: kind === 'document' ? row.url : null,
          titles: row.title ? { [bucketKey]: row.title } : {},
          descriptions: row.description ? { [bucketKey]: row.description } : {},
          authors: row.authors ?? extra.authors ?? null,
          type_resource: row.resource_type ?? extra.type_resource ?? null,
          further_reading: row.further_reading ?? extra.further_reading ?? null,
          entity_country: row.country_code ?? extra.entity_country ?? null,
          entity_location: row.location ?? extra.entity_location ?? null,
        })
      )
    }

    output.push(...(await this.loadFurtherReadings(langCodeMap)))

    if (output.length === 0) {
      await this.writeJson('related_content.json', [])
      this.logger.warning('related_content.json (0 entries)')
      return { file: 'related_content.json', count: 0 }
    }

    output.sort(compareRelatedContent)

    await this.writeJson('related_content.json', output)
    this.logger.success(`related_content.json (${output.length} entries)`)

    return { file: 'related_content.json', count: output.length }
  }

  /**
   * The "Further Reading" blocks — related-content entries that carry a
   * bibliography and nothing else. They have no link because that table
   * needs a URL: they are the exhibition's bibliography (M3, pass 10), in its
   * texts' `bibliography` column; an entry the importer could not file there
   * stays on the collection's `extra.further_readings`.
   *
   * They ship in the same array as the linked entries, with `kind: "text"` and
   * no `url`/`document_path`, so the page renders one ordered list.
   */
  private async loadFurtherReadings(langCodeMap: Map<string, string>): Promise<Record<string, unknown>[]> {
    // M3 (pass 10): the exhibition's bibliography, in each language's text.
    const texts = await this.db.query<{ language_id: string; bibliography: string | null }>(
      `SELECT language_id, bibliography FROM collection_translations
       WHERE collection_id = ? AND bibliography IS NOT NULL
       ORDER BY language_id, context_id`,
      [this.exhibition.id]
    )
    const fromTexts = bibliographyBlocks(bibliographiesByLanguage(texts), langCodeMap)

    // What the importer left on the collection (an entry of another category,
    // or blocks it couldn't file by language).
    const rows = await this.db.query<{ extra: unknown }>(
      `SELECT extra FROM collections WHERE id = ?`,
      [this.exhibition.id]
    )
    const extra = parseJson<{ further_readings?: LegacyFurtherReading[] }>(rows[0]?.extra)
    const entries = Array.isArray(extra?.further_readings) ? extra.further_readings : []

    return [
      ...fromTexts,
      ...entries.map(entry => furtherReadingEntry(entry, langCodeMap)).filter((e): e is Record<string, unknown> => e !== null),
    ]
  }
}

/** `collections.extra.further_readings[]`, as the importer writes it. */
export interface LegacyFurtherReading {
  legacy_id: number
  category_id: number | null
  display_order: number
  texts: Record<string, string>
}

/**
 * One `collections.extra.further_readings` entry in package shape.
 *
 * The `texts` map is rekeyed from the inventory language id the importer writes
 * ('eng') to the ISO-639-1 code the rest of the package uses ('en'), the same
 * translation every other per-language map in this exporter gets. An entry
 * whose languages all fail that lookup carries nothing renderable and is
 * dropped rather than shipped as an empty block.
 */
export function furtherReadingEntry(
  entry: LegacyFurtherReading,
  langCodeMap: Map<string, string>
): Record<string, unknown> | null {
  const texts: Record<string, string> = {}
  for (const [languageId, text] of Object.entries(entry?.texts ?? {})) {
    const code = langCodeMap.get(languageId)
    if (code && text) texts[code] = text
  }
  if (Object.keys(texts).length === 0) return null

  return {
    legacy_id: String(entry.legacy_id),
    category_id: entry.category_id ?? null,
    kind: 'text',
    display_order: entry.display_order ?? 0,
    // The whole entry is this text, keyed by language code — there is no title,
    // no author and nothing to link to.
    texts,
  }
}

/** The related-content category legacy names "Further Reading". */
export const FURTHER_READING_CATEGORY = 1

/**
 * The exhibition's bibliography as Further Reading blocks (M3, pass 10): its
 * texts' `bibliography` columns, by language, each split into its entries
 * (`shared/bibliography.mjs`). Block n is the n-th entry of each language, in
 * the language order MySQL gives a JSON object, keyed by language code, with
 * Display order n; a language outside the roster is left out, and a block
 * with no text left is dropped. The blocks carry no `legacy_id`: the column
 * holds the texts only.
 */
export function bibliographyBlocks(
  bibliographies: Record<string, string[]>,
  langCodeMap: Map<string, string>
): Record<string, unknown>[] {
  const count = Math.max(0, ...Object.values(bibliographies).map(entries => entries.length))
  const blocks: Record<string, unknown>[] = []
  for (let index = 0; index < count; index++) {
    const texts: Record<string, string> = {}
    for (const [languageId, entries] of Object.entries(bibliographies)) {
      const code = langCodeMap.get(languageId)
      const text = entries[index]
      if (code && text) texts[code] = text
    }
    if (Object.keys(texts).length === 0) continue
    blocks.push({ category_id: FURTHER_READING_CATEGORY, kind: 'text', display_order: index + 1, texts })
  }
  return blocks
}

/**
 * Category, Display order, then the entry's first title, then its id — never a
 * legacy key. Further-reading blocks (no id) fall back to their texts.
 */
export function compareRelatedContent(a: Record<string, unknown>, b: Record<string, unknown>): number {
  const category = (e: Record<string, unknown>) => (e['category_id'] as number | null | undefined) ?? 0
  const order = (e: Record<string, unknown>) => (e['display_order'] as number | undefined) ?? 0
  const label = (e: Record<string, unknown>) => {
    const texts = (e['titles'] ?? e['texts'] ?? {}) as Record<string, string>
    const keys = Object.keys(texts).sort()
    return keys.length > 0 ? texts[keys[0]!]! : ''
  }
  const id = (e: Record<string, unknown>) => String(e['id'] ?? '')
  const text = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0)
  return category(a) - category(b) || order(a) - order(b) || text(label(a), label(b)) || text(id(a), id(b))
}

/**
 * `legacy_id`, passed through for the viewers that still read it: the legacy
 * `exhibition_related_content.related_content_id` in the link's key. Output
 * only — no entry is chosen, paired or ordered on it.
 */
export function relatedContentLegacyId(backwardCompatibility: string | null): string | null {
  if (!backwardCompatibility) return null
  const segments = backwardCompatibility.split(':')
  if (segments[1] !== 'exhibition_related_content' && segments[1] !== 'exhibition_related_content_i18n') {
    return null
  }
  return segments[2] ?? null
}

/**
 * `link` or `document`, from the url: an absolute address is a link, a path
 * (on the legacy media server) a document.
 */
export function relatedContentKind(url: string | null): 'link' | 'document' | null {
  if (!url) return null
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? 'link' : 'document'
}

function parseJson<T>(raw: unknown): T | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw as T
  try {
    return JSON.parse(raw as string) as T
  } catch {
    return null
  }
}
