import type { ExportResult } from '../core/types.js'
import { BaseExporter, parseJson } from './base-exporter.js'
import { isServableDocument, toDocument, toImage, type DocumentRow, type ImageRow } from './publication-exporter.js'

interface EditionRow {
  id: string
  publication_id: string
  language_id: string
  format: string
  edition: number | null
  publish_year: number | null
  isbn: string | null
  publisher: string | null
  page_count: number | null
  image_count: number | null
  plan_count: number | null
  dimensions: string | null
  binding: string | null
  display_order: number | null
  backward_compatibility: string | null
  extra: unknown
}

/** An edition's own texts (M6, pass 10): `publication_edition_translations`. */
export interface EditionTextRow {
  publication_edition_id: string
  language_id: string
  title: string
  subtitle: string | null
  description: string | null
  introduction: string | null
  author_credit: string | null
  photography_credit: string | null
  coordination_credit: string | null
  note: string | null
}

/** The fields of an edition's own texts, as the site view reads them. */
export const EDITION_TEXT_FIELDS = [
  'title',
  'subtitle',
  'description',
  'introduction',
  'author_credit',
  'photography_credit',
  'coordination_credit',
  'note',
] as const

/**
 * An edition's own texts, in its own language, every field as written (null
 * where it has none), or null for an edition whose texts are its
 * publication's.
 */
export function editionTexts(rows: EditionTextRow[], editionId: string, languageId: string): Record<string, string | null> | null {
  const row = rows.find(r => r.publication_edition_id === editionId && r.language_id === languageId)
  if (!row) return null
  return Object.fromEntries(EDITION_TEXT_FIELDS.map(field => [field, row[field] ?? null]))
}

/** The edition counts legacy wrote as more than a number, kept whole in `extra`. */
export const COUNT_TEXT_KEYS = ['count_pages', 'count_images', 'count_plans'] as const

/**
 * A count legacy wrote as more than a number ("868 + a DVD with 55,000
 * supplementary digital images", 3 versions), as written: the edition's
 * `extra.count_*`, a one-off pending a decision. The site view prints it in
 * place of the count column's number and drops it. Null where it has none.
 */
export function countsAsWritten(extra: unknown): Record<string, string> | null {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return null
  const out: Record<string, string> = {}
  for (const key of COUNT_TEXT_KEYS) {
    const value = (extra as Record<string, unknown>)[key]
    if (typeof value === 'string' && value !== '') out[key] = value
  }
  return Object.keys(out).length > 0 ? out : null
}

/**
 * editions.json: per publication, each version legacy shows (one language ×
 * publisher × format × edition): its format, edition, year, ISBN,
 * publisher, counts, dimensions and binding as printed, its cover rendition,
 * its sample and credits PDFs, and its own texts (its translation in its
 * language, M6) where they are not the publication's. The site view folds
 * them into its `display` and drops `texts`. A version legacy hides (`visible` false) is left out.
 */
export class EditionExporter extends BaseExporter {
  getName(): string {
    return 'Editions'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting editions.json...')
    const ids = this.scope.publicationIds
    if (ids.length === 0) {
      await this.writeJson('editions.json', [])
      return { file: 'editions.json', count: 0 }
    }
    const ph = this.placeholders(ids.length)
    const langCodeMap = await this.buildLangCodeMap()

    const [editions, texts, covers, documents] = await Promise.all([
      this.db.query<EditionRow>(
        `SELECT id, publication_id, language_id, format, edition, publish_year, isbn, publisher,
                page_count, image_count, plan_count, dimensions, binding, display_order,
                backward_compatibility, extra
         FROM publication_editions
         WHERE publication_id IN (${ph}) AND visible = 1`,
        ids
      ),
      this.db.query<EditionTextRow>(
        `SELECT t.publication_edition_id, t.language_id, t.title, t.subtitle, t.description, t.introduction,
                t.author_credit, t.photography_credit, t.coordination_credit, t.note
         FROM publication_edition_translations t
         JOIN publication_editions e ON e.id = t.publication_edition_id
         WHERE e.publication_id IN (${ph}) AND e.visible = 1
         ORDER BY t.publication_edition_id, t.language_id`,
        ids
      ),
      this.db.query<ImageRow>(
        `SELECT publication_id, publication_edition_id, kind, path, alt_text, photographer, display_order
         FROM publication_images
         WHERE publication_id IN (${ph}) AND kind = 'cover' AND publication_edition_id IS NOT NULL
         ORDER BY publication_edition_id, display_order, path`,
        ids
      ),
      this.db.query<DocumentRow>(
        `SELECT id, publication_id, publication_edition_id, language_id, kind, path
         FROM publication_documents
         -- A document whose file never synced keeps the size placeholder 1 (legacy
         -- names files that do not exist): /doc has nothing to serve for it.
         WHERE publication_id IN (${ph}) AND publication_edition_id IS NOT NULL AND size <> 1
         ORDER BY publication_edition_id, display_order, kind, id`,
        ids
      ),
    ])
    const shopLinks = await this.shopLinks(editions.map(e => e.id))

    const order = new Map(ids.map((id, index) => [id, index]))
    editions.sort(
      (a, b) =>
        order.get(a.publication_id)! - order.get(b.publication_id)! ||
        (a.display_order ?? Number.MAX_SAFE_INTEGER) - (b.display_order ?? Number.MAX_SAFE_INTEGER) ||
        (a.language_id < b.language_id ? -1 : a.language_id > b.language_id ? 1 : 0) ||
        (a.edition ?? 0) - (b.edition ?? 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    )

    const output = editions.map(e => {
      const cover = covers.find(c => c.publication_edition_id === e.id)
      return {
        id: e.id,
        publication_id: e.publication_id,
        backward_compatibility: e.backward_compatibility,
        language: langCodeMap.get(e.language_id) ?? null,
        format: e.format,
        edition: e.edition,
        publish_year: e.publish_year,
        isbn: e.isbn,
        publisher: e.publisher,
        page_count: e.page_count,
        image_count: e.image_count,
        plan_count: e.plan_count,
        dimensions: e.dimensions,
        binding: e.binding,
        display_order: e.display_order,
        cover: cover ? toImage(cover, path => this.imageUrl(path)) : null,
        documents: documents
          .filter(d => d.publication_edition_id === e.id && isServableDocument(d.path))
          .map(d => toDocument(d, langCodeMap, path => this.documentUrl(path))),
        texts: editionTexts(texts, e.id, e.language_id),
        counts_as_written: countsAsWritten(parseJson(e.extra)),
        shop_links: shopLinks.get(e.id) ?? [],
      }
    })

    await this.writeJson('editions.json', output)
    this.logger.success(`editions.json (${output.length} editions)`)
    return { file: 'editions.json', count: output.length }
  }

  /**
   * Each version's "Get It From" links (pass 10, S1, replacing D-P8): its
   * `shop` links, `{ title, url, order }` in their Display order. No
   * availability ships.
   */
  private async shopLinks(editionIds: string[]): Promise<Map<string, ShopLink[]>> {
    const byEdition = new Map<string, ShopLink[]>()
    if (editionIds.length === 0) return byEdition
    const rows = await this.db.query<ShopLinkRow>(
      `SELECT linkable_id, title, url, display_order
       FROM links
       WHERE linkable_type = 'publication_edition' AND type = 'shop'
         AND linkable_id IN (${this.placeholders(editionIds.length)})
       ORDER BY linkable_id, display_order, title, url`,
      editionIds
    )
    for (const row of rows) {
      byEdition.set(row.linkable_id, [
        ...(byEdition.get(row.linkable_id) ?? []),
        { title: row.title, url: row.url, order: row.display_order },
      ])
    }
    return byEdition
  }
}

interface ShopLinkRow {
  linkable_id: string
  title: string | null
  url: string
  display_order: number
}

/** A version's "Get It From" link (pass 10, S1). */
export interface ShopLink {
  title: string | null
  url: string
  order: number
}
