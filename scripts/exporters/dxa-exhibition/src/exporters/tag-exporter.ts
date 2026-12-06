import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

interface TagRow {
  id: string
  internal_name: string
  category: string
  description: string | null
  backward_compatibility: string | null
}

/**
 * The five tag categories that drive the collection-search facets (the THG
 * vocabulary). The package keeps the category as data so the viewer never
 * parses ids.
 */
export const FACET_CATEGORIES = ['artist', 'dynasty', 'material', 'subject', 'type']

/**
 * `tags.json` — the exhibition's facet vocabulary: the tags of the five facet
 * categories its items carry, chosen by category (pass 6, after the re-import:
 * the mwnf3 material tags are gone, #2934, and no legacy key is read). The
 * mwnf3 keywords are another category; the sheet prints the record's own
 * columns for them.
 *
 * A facet value is the tag's id. A legacy facet value in an old link
 * (`material_1a59`) is the site's to map, in its own fixed list
 * (`legacyPaths.tags`), as the galleries do (N6).
 *
 * The tags are English-only (accepted gap G5): legacy renders the same English
 * label in every UI language.
 */
export class TagExporter extends BaseExporter {
  getName(): string {
    return 'Tags'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting tags.json...')

    if (this.memberItemIds.length === 0) {
      await this.writeJson('tags.json', [])
      this.logger.warning('tags.json (0 — exhibition has no member items)')
      return { file: 'tags.json', count: 0 }
    }

    const itemPh = this.placeholders(this.memberItemIds.length)
    const categoryPh = this.placeholders(FACET_CATEGORIES.length)

    const tags = await this.db.query<TagRow>(
      `SELECT DISTINCT t.id, t.internal_name, t.category, t.description,
              t.backward_compatibility
       FROM item_tag it
       JOIN tags t ON t.id = it.tag_id
       WHERE it.item_id IN (${itemPh})
         AND t.category IN (${categoryPh})
       ORDER BY t.category, t.description, t.id`,
      [...this.memberItemIds, ...FACET_CATEGORIES]
    )

    const output = tags.map(tag => ({
      id: tag.id,
      // Shipped for comparison with legacy only; nothing reads it.
      backward_compatibility: tag.backward_compatibility,
      category: tag.category,
      label: tag.description ?? tag.internal_name,
    }))

    await this.writeJson('tags.json', output)

    const perCategory = FACET_CATEGORIES.map(
      category => `${category} ${output.filter(t => t.category === category).length}`
    ).join(', ')
    this.logger.success(`tags.json (${output.length} tags — ${perCategory})`)

    return { file: 'tags.json', count: output.length }
  }
}

/** Whether a tag is a facet tag: one of the five facet categories. */
export function isFacetTag(tag: { category: string | null }): boolean {
  return tag.category !== null && FACET_CATEGORIES.includes(tag.category)
}
