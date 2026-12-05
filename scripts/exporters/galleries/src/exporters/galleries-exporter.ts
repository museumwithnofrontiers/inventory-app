import type { ExportResult, GalleryAnchor } from '../core/types.js'
import { parseJson } from '../core/database.js'
import { BaseExporter } from './base-exporter.js'
import { withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { loadDraftCollectionIds } from '../../../shared/drafts.mjs'

/** The purpose that marks the root every gallery hangs under (importer phase 10). */
export const GALLERIES_ROOT_PURPOSE = 'galleries-root'

interface GalleryRow {
  id: string
  backward_compatibility: string
  extra: unknown
}

interface TranslationRow {
  collection_id: string
  language_id: string
  title: string | null
}

export interface HubGallery {
  id: string
  backward_compatibility: string
  slug: string | null
  legacy_host: string | null
  /** The gallery's website, ready to link (pass 1, I9); null when it has none. */
  url: string | null
  names: Record<string, string>
  languages: string[]
}

/**
 * `galleries.json` — every gallery the hub lists.
 *
 * The children of the galleries root, of type `gallery`, that have a website:
 * an instance file names their collection. Legacy's live/hidden `status` is
 * not imported. Exhibitions hang under their own root and legacy's hub never
 * listed them. Each entry carries the same fields as a gallery package's
 * `sibling_galleries`: its names from the collection's translations, its
 * address from its instance file. The gallery's tile picture, legacy's
 * "featured" flag and its "live" date are the hub website's own business
 * (pass 6, N1/N4): the website keeps its pictures by the gallery's id and
 * draws its featured galleries at random.
 *
 * `legacy_host` is a reference, never a built URL (decision Q3): the website
 * links a gallery the way the gallery sites link their siblings.
 */
export class GalleriesExporter extends BaseExporter {
  getName(): string {
    return 'Galleries'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting galleries.json...')

    const allGalleries = await this.db.query<GalleryRow>(
      `SELECT g.id, g.backward_compatibility, g.extra
       FROM collections g
       JOIN collections root ON root.id = g.parent_id
       WHERE root.purpose = ?
         AND g.type = 'gallery'
       ORDER BY g.id`,
      [GALLERIES_ROOT_PURPOSE]
    )
    // A draft gallery (or one under a draft) ships nowhere (M17 B3).
    const drafts = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))
    const galleries = allGalleries.filter(g => !drafts.has(g.id))

    if (galleries.length === 0) {
      throw new Error(
        `No gallery under the '${GALLERIES_ROOT_PURPOSE}' root — check that the importer's phase 10 ran against this database.`
      )
    }

    const ids = galleries.map(g => g.id)
    const translations = await this.db.query<TranslationRow>(
      // Row order is unspecified; sorted so each gallery's `names` key order is
      // byte-identical across two exports.
      `SELECT collection_id, language_id, title
       FROM collection_translations
       WHERE collection_id IN (${this.placeholders(ids.length)})
       ORDER BY collection_id, language_id`,
      ids
    )

    const langCodeMap = await this.buildLangCodeMap()
    const namesById = new Map<string, Record<string, string>>()
    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (code && row.title) {
        const names = namesById.get(row.collection_id) ?? {}
        names[code] = row.title
        namesById.set(row.collection_id, names)
      }
    }

    const output = listedGalleries(
      galleries.map(gallery => {
        const anchor = parseJson<{ thg_gallery?: GalleryAnchor }>(withSiteCollectionExtra(gallery.extra, gallery.id))?.thg_gallery ?? {}
        const names = namesById.get(gallery.id) ?? {}
        return {
          gallery: {
            id: gallery.id,
            backward_compatibility: gallery.backward_compatibility,
            slug: anchor.slug ?? null,
            legacy_host: anchor.host ?? null,
            url: this.context.siteUrlByCollection.get(gallery.id) ?? null,
            names,
            languages: Object.keys(names).sort(),
          },
          hidden: isHidden(gallery.id, this.context.siteCollectionIds),
        }
      })
    )

    await this.writeJson('galleries.json', output)
    this.logger.success(
      `galleries.json (${output.length} galleries of ${galleries.length} under the root)`
    )

    return { file: 'galleries.json', count: output.length }
  }
}

/**
 * The galleries the hub shows, in the order it shows them: hidden ones
 * dropped, then English name A to Z.
 *
 * Legacy ordered by `thg_gallery.sort_order`, which the importer does not
 * carry. That order was itself English-name A–Z order (checked against the
 * live list on 2026-09-28), so sorting by name reproduces it. A gallery
 * without an English name sorts after the named ones; ties go by collection
 * UUID (pass 1, I7: no legacy key).
 */
export function listedGalleries(
  candidates: { gallery: HubGallery; hidden: boolean }[]
): HubGallery[] {
  return candidates
    .filter(candidate => !candidate.hidden)
    .map(candidate => candidate.gallery)
    .sort((a, b) => {
      const nameA = a.names['en']
      const nameB = b.names['en']
      if (nameA && nameB) {
        const byName = nameA.localeCompare(nameB, 'en', { sensitivity: 'base' })
        if (byName !== 0) return byName
      } else if (nameA || nameB) {
        return nameA ? -1 : 1
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
}

/**
 * A gallery is hidden when it has no website: no instance file names its
 * collection. Legacy's live/hidden `status` was the old sites' runtime state,
 * not curatorial data, and is not imported.
 */
export function isHidden(collectionId: string, siteCollectionIds: ReadonlySet<string>): boolean {
  return !siteCollectionIds.has(collectionId)
}
