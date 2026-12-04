import type { ExportResult } from '../core/types.js'
import { bannerRefToBackwardCompatibility } from '../core/banner-reference.js'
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

    const [bannerItemId, homepageItemId] = await Promise.all([
      this.resolveItemReference(chrome.banner_item),
      this.resolveItemReference(chrome.homepage_item),
    ])

    const output = {
      id: this.gallery.id,
      backward_compatibility: this.gallery.backwardCompatibility,
      kind: 'gallery',
      // The legacy slug is load-bearing identity, kept verbatim (underscores and
      // all) even though the package/folder name is its kebab-cased short form.
      slug: this.gallery.slug,
      legacy_host: this.gallery.host,
      mwnf3_project_id: this.gallery.mwnf3ProjectId,
      project_id: this.gallery.projectId,
      // The site's own slug and home page, from its instance file (pass 1):
      // what a page links to instead of the legacy host.
      site: this.context.siteKey,
      url: siteHomeUrl(this.context.siteKey),
      // The UI languages the gallery actually shipped in (thg_gallery_lang).
      languages: Object.keys(names).sort(),
      names,
      banner_item_id: bannerItemId,
      homepage_item_id: homepageItemId,
      // Gallery chrome images live on the legacy media server and were never
      // imported, so the package carries the legacy path only — the viewer
      // supplies the host, exactly as the legacy client did through
      // VUE_APP_IMAGES_URL.
      image_path: chrome.image ?? null,
      banner_image_path: chrome.banner_image ?? null,
      homepage_image_path: chrome.homepage_image ?? null,
      has_timeline: bitToBoolean(chrome.has_timeline),
      has_country_timeline: bitToBoolean(chrome.has_country_timeline),
      featured: isFeatured(chrome.featured),
      hidden: isHidden(this.gallery.id, this.context.siteCollectionIds),
      live_date: chrome.live_date ?? null,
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
   * `thg_gallery.banner_item` / `homepage_item` name an item by its legacy
   * composite key. Unlike the cross-site links of decision Q3 this one resolves
   * locally — the referenced item is in the same inventory database — so the
   * package ships the resolved UUID and the viewer needs no lookup table.
   */
  private async resolveItemReference(reference: string | undefined): Promise<string | null> {
    const backwardCompatibility = bannerRefToBackwardCompatibility(reference)
    if (!backwardCompatibility) {
      if (reference) {
        this.logger.warning(`Unparseable gallery item reference, dropped: ${reference}`)
      }
      return null
    }

    const rows = await this.db.query<{ id: string; shipped: number | boolean | null }>(
      `SELECT id, ${itemShipped('items')} AS shipped FROM items WHERE backward_compatibility = ?`,
      [backwardCompatibility]
    )

    // A draft item (or one under a draft) ships nowhere: no banner or homepage item (M17 B3).
    if (rows[0] && (rows[0].shipped === false || Number(rows[0].shipped) === 0)) {
      this.logger.warning(`Gallery item reference is a draft, dropped: ${backwardCompatibility}`)
      return null
    }

    if (!rows[0]) {
      this.logger.warning(`Gallery item reference does not resolve: ${backwardCompatibility}`)
      return null
    }
    return rows[0].id
  }

  /**
   * The sibling-gallery strip (`/thg/galleries/featured` — legacy picks four at
   * random per request). The exporter ships the whole live roster and lets the
   * viewer choose, so the strip stays random without a server.
   *
   * Per decision Q3 each entry is a REFERENCE, not a link: the exporter records
   * identity plus whatever metadata the import carried (slug, legacy host) and
   * never constructs a target URL. Resolution is a later, separate mechanism.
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
          // Imported metadata, NOT a resolved link (decision Q3).
          legacy_host: (anchor['host'] as string | undefined) ?? null,
          names: namesById.get(sibling.id) ?? {},
          image_path: (chrome['image'] as string | undefined) ?? null,
          featured: isFeatured(chrome['featured'] as string | undefined),
          hidden: isHidden(sibling.id, this.context.siteCollectionIds),
          live_date: (chrome['live_date'] as string | undefined) ?? null,
        }
      })
      .filter(sibling => !sibling.hidden)
  }
}

/**
 * `featured`: A = highlighted in the portal's "featured galleries" strip,
 * H = not highlighted. Default 'H'. It shares the enum('A','H') with legacy's
 * `status`, which is a different flag (see isHidden) and is not imported. Both
 * meanings are spelled out in the column comments of
 * `.legacy-database/ddl/creation/mwnf3_thematic_gallery_thg_gallery.sql`.
 *
 * dxa-api gets `featured` WRONG: `WithTHGTemporaryTables.php` copies the
 * `hidden` projection — `CASE WHEN featured = 'A' THEN 0 ELSE 1 END` — without
 * flipping the polarity, so its JSON reports the inverse of the truth in both
 * directions: a hand-picked gallery (featured='A') answers `featured: false`,
 * and a non-featured one (featured='H') answers `featured: true`.
 * The defect is invisible on the legacy sites: `/thg/galleries/featured` picks
 * random non-exhibition galleries and ignores the flag, the `bf` query filter
 * compares the derived integer against 'A' (which MySQL casts to 0, inverting
 * it a second time), and dxa-client never reads the field. So this exporter
 * ships the documented meaning rather than propagating the bug.
 */
export function isFeatured(flag: string | undefined | null): boolean {
  return flag === 'A'
}

/**
 * A gallery or exhibition is hidden when it has no website: no instance file
 * names its collection. Legacy's live/hidden `status` was the old sites'
 * runtime state, not curatorial data, and is not imported.
 */
export function isHidden(collectionId: string, siteCollectionIds: ReadonlySet<string>): boolean {
  return !siteCollectionIds.has(collectionId)
}

/**
 * `has_timeline` / `has_country_timeline` are MySQL bit(1) columns. The importer
 * normalizes them to JSON booleans, but rows written before that fix still hold
 * the raw mysql2 Buffer shape (`{"type":"Buffer","data":[1]}`), so both forms
 * are accepted here rather than silently reading a truthy object as `true`.
 */
export function bitToBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') return value === '1' || value.toLowerCase() === 'true'
  if (value && typeof value === 'object') {
    const data = (value as { data?: unknown }).data
    if (Array.isArray(data)) return data[0] === 1
  }
  return false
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
