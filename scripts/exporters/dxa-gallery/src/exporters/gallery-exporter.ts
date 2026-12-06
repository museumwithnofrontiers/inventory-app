import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { restoreSiteTranslations, withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { itemShipped, loadDraftCollectionIds } from '../../../shared/drafts.mjs'
import { GALLERIES_ROOT_PURPOSE, siteHomeUrl } from '../core/site-urls.js'

interface GalleryTranslationRow {
  collection_id: string
  language_id: string
  title: string | null
}

interface SiblingRow {
  id: string
  backward_compatibility: string
  extra: unknown
}

interface SiblingChromeRow {
  collection_id: string
  extra: unknown
}

/**
 * `gallery.json` — the site anchor.
 *
 * Legacy kept this in three places at once: a per-deployment `.env`
 * constraint, the `thg_gallery` row, and `thg_gallery_url`. A data package is
 * a pre-scoped API instance, so all of it collapses into one file.
 */
export class GalleryExporter extends BaseExporter {
  getName(): string {
    return 'Gallery'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting gallery.json...')

    const langCodeMap = await this.buildLangCodeMap()
    const chrome = this.gallery.chrome

    const translations = await this.db.query<GalleryTranslationRow>(
      `SELECT collection_id, language_id, title
       FROM collection_translations
       WHERE collection_id = ?
       ORDER BY language_id`,
      [this.gallery.id]
    )

    const names: Record<string, string> = {}
    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (code && row.title) names[code] = row.title
    }

    const bannerItemId = await this.coverItemId()

    const output = {
      id: this.gallery.id,
      backward_compatibility: this.gallery.backwardCompatibility,
      kind: 'gallery',
      // The legacy slug is load-bearing identity, kept verbatim (underscores and
      // all) even though the package/folder name is its kebab-cased short form.
      slug: this.gallery.slug,
      project_id: this.gallery.projectId,
      // The site's own slug and home page, from its instance file (pass 1):
      // what a page links to instead of the legacy host.
      site: this.context.siteKey,
      url: siteHomeUrl(this.context.siteKey),
      // The UI languages the gallery actually shipped in (thg_gallery_lang).
      languages: Object.keys(names).sort(),
      names,
      banner_item_id: bannerItemId,
      // Legacy's home-page item: no gallery had one (exhibitions only).
      homepage_item_id: null,
      // Gallery chrome images live on the legacy media server and were never
      // imported, so the package carries the legacy path only — the viewer
      // supplies the host, exactly as the legacy client did through
      // VUE_APP_IMAGES_URL.
      image_path: chrome.image ?? null,
      banner_image_path: chrome.banner_image ?? null,
      homepage_image_path: chrome.homepage_image ?? null,
      hidden: isHidden(this.gallery.id, this.context.siteCollectionIds),
      sibling_galleries: await this.exportSiblings(langCodeMap),
    }

    await this.writeJson('gallery.json', output)
    this.logger.success(
      `gallery.json (${this.gallery.slug ?? this.gallery.backwardCompatibility}, ` +
        `${output.languages.length} languages, ${output.sibling_galleries.length} siblings)`
    )

    return { file: 'gallery.json', count: 1 }
  }

  /**
   * The item the gallery's banner shows: the collection's cover item, which
   * the importer set from legacy's `thg_gallery.banner_item` (pass 6, D1). A
   * draft item (or one under a draft) ships nowhere, so it is no banner item
   * (M17 B3).
   */
  private async coverItemId(): Promise<string | null> {
    const rows = await this.db.query<{ id: string; shipped: number | boolean | null }>(
      `SELECT i.id, ${itemShipped('i')} AS shipped
       FROM collections c JOIN items i ON i.id = c.cover_item_id
       WHERE c.id = ?`,
      [this.gallery.id]
    )
    if (!rows[0]) return null
    if (rows[0].shipped === false || Number(rows[0].shipped) === 0) {
      this.logger.warning(`Gallery cover item is a draft, dropped: ${rows[0].id}`)
      return null
    }
    return rows[0].id
  }

  /**
   * The sibling-gallery strip (`/thg/galleries/featured` — legacy picks four at
   * random per request). The exporter ships the whole live roster and lets the
   * viewer choose, so the strip stays random without a server.
   *
   * Each entry carries the sibling's own site and home page (pass 1), so the
   * viewer links it without reading any legacy host (pass 8).
   */
  private async exportSiblings(langCodeMap: Map<string, string>): Promise<unknown[]> {
    // The other galleries under the galleries root, as the hub lists them, in
    // the root's Display order, then by id (pass 1: no legacy key).
    const allSiblings = await this.db.query<SiblingRow>(
      `SELECT g.id, g.backward_compatibility, g.extra
       FROM collections g
       JOIN collections root ON root.id = g.parent_id
       WHERE root.purpose = ?
         AND g.type = 'gallery'
         AND g.id <> ?
       ORDER BY g.display_order IS NULL, g.display_order, g.id`,
      [GALLERIES_ROOT_PURPOSE, this.gallery.id]
    )

    // A draft gallery (or one under a draft) ships nowhere: no sibling (M17 B3).
    const drafts = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))
    const siblings = allSiblings.filter(s => !drafts.has(s.id))
    if (siblings.length === 0) return []

    const siblingIds = siblings.map(s => s.id)
    const placeholders = this.placeholders(siblingIds.length)

    const [titles, chromeRows] = await Promise.all([
      this.db.query<GalleryTranslationRow>(
        // Row order is unspecified; sorted so each sibling's `names` key order
        // is byte-identical across two exports of one database.
        `SELECT collection_id, language_id, title
         FROM collection_translations
         WHERE collection_id IN (${placeholders})
         ORDER BY collection_id, language_id`,
        siblingIds
      ),
      this.db.query<SiblingChromeRow>(
        // Row order is unspecified; sorted so the "first row wins" pick below is deterministic.
        `SELECT collection_id, extra
         FROM collection_translations
         WHERE collection_id IN (${placeholders})
         ORDER BY collection_id, language_id`,
        siblingIds
      )
        .then(restoreSiteTranslations),
    ])

    const namesById = new Map<string, Record<string, string>>()
    for (const row of titles) {
      const code = langCodeMap.get(row.language_id)
      if (!code || !row.title) continue
      if (!namesById.has(row.collection_id)) namesById.set(row.collection_id, {})
      namesById.get(row.collection_id)![code] = row.title
    }

    const chromeById = new Map<string, Record<string, unknown>>()
    for (const row of chromeRows) {
      if (chromeById.has(row.collection_id)) continue
      const parsed = parseJson<{ thg_gallery?: Record<string, unknown> }>(row.extra)
      if (parsed?.thg_gallery) chromeById.set(row.collection_id, parsed.thg_gallery)
    }

    return siblings
      .map(sibling => {
        const anchor =
          parseJson<{ thg_gallery?: Record<string, unknown> }>(withSiteCollectionExtra(sibling.extra, sibling.id))?.thg_gallery ?? {}
        const chrome = chromeById.get(sibling.id) ?? {}
        const site = this.context.homeSites.bySiteCollection.get(sibling.id) ?? null
        return {
          id: sibling.id,
          backward_compatibility: sibling.backward_compatibility,
          slug: (anchor['slug'] as string | undefined) ?? null,
          // The sibling's own site and home page, ready to link (pass 1).
          site,
          url: siteHomeUrl(site),
          names: namesById.get(sibling.id) ?? {},
          image_path: (chrome['image'] as string | undefined) ?? null,
          hidden: isHidden(sibling.id, this.context.siteCollectionIds),
        }
      })
      .filter(sibling => !sibling.hidden)
  }
}

/**
 * A gallery or exhibition is hidden when it has no website: no instance file
 * names its collection. Legacy's live/hidden `status` was the old sites'
 * runtime state, not curatorial data, and is not imported.
 */
export function isHidden(collectionId: string, siteCollectionIds: ReadonlySet<string>): boolean {
  return !siteCollectionIds.has(collectionId)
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
