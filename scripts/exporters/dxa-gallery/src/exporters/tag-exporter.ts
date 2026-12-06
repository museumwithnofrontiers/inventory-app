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
 * The five tag categories that drive the collection-search facets: the
 * galleries' own labels (legacy thg:tags). Legacy inferred the facet from the
 * tag id prefix (`material_1a59` → material); the package keeps the category
 * as data so the viewer never parses ids.
 */
export const FACET_CATEGORIES = ['artist', 'dynasty', 'material', 'subject', 'type']

/**
 * `tags.json` — the gallery's facet vocabulary.
 *
 * The tags of the five facet categories, as the category says (no legacy key
 * is read). The same `item_tag` pivot also carries the mwnf3 `keyword` tags,
 * per-language free text shown on the item sheet, not facets. Since the pass 6
 * re-import (M4d) no material tag is made from a record's Material(s) line:
 * the item translations carry the record's own columns (`extra.keywords`,
 * `extra.materials`), which the sheet prints and the text search reads.
 *
 * An old search address's tag value (`material_1a59`) is turned into the tag
 * id by the site itself (`src/legacyPaths.js` `tags`, N6), so the package
 * carries no legacy tag id.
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
       ORDER BY t.category, t.description, t.id`,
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
