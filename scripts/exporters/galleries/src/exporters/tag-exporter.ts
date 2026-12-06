import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

interface TagRow {
  id: string
  internal_name: string
  category: string
  description: string | null
  backward_compatibility: string
}

/**
 * The five tag categories that drive the collection-search facets. Legacy
 * inferred the facet from the THG tag id prefix (`material_1a59` → material);
 * the package keeps the category as data so the viewer never parses ids.
 */
export const FACET_CATEGORIES = ['artist', 'dynasty', 'material', 'subject', 'type']

/**
 * `tags.json` — the gallery's facet vocabulary.
 *
 * The tags of the five facet categories that the members carry, chosen by
 * category alone (pass 6, A7). Since the re-import of M4d the objects carry
 * no mwnf3 material tag, so these are the THG tags; the mwnf3 subject tags
 * tag no object. The mwnf3 keyword tags are per-language free text, not
 * facets: the sheet prints the record's own columns (keywords, materials).
 *
 * A facet is keyed by the tag's `id` (pass 6, N6: viewer-core 2.32.0); the
 * legacy THG tag id is no longer shipped. Legacy's hub addresses carry no tag.
 *
 * THG tags are English-only (accepted gap G5): legacy renders the same English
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
      this.logger.warning('tags.json (0 — gallery has no member items)')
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
       ORDER BY t.category, t.description`,
      [...this.memberItemIds, ...FACET_CATEGORIES]
    )

    const output = tags.map(tag => ({
      id: tag.id,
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
