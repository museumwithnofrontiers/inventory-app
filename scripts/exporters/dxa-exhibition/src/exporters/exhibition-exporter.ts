import type { ExportResult } from '../core/types.js'
import { bannerRefToBackwardCompatibility } from '../core/banner-reference.js'
import { BaseExporter } from './base-exporter.js'
import { restoreSiteTranslations, withSiteCollectionExtra } from '../../../shared/site-configuration.mjs'
import { itemShipped, loadDraftCollectionIds } from '../../../shared/drafts.mjs'
import { EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE, siteHomeUrl } from '../core/site-urls.js'

interface TranslationRow {
  collection_id: string
  language_id: string
  title: string | null
  description: string | null
}

interface PartnerStripRow {
  partner_id: string
  level: string | null
  visible: number | boolean | null
}

interface SiblingRow {
  id: string
  backward_compatibility: string
  type: string
  extra: unknown
}

interface SiblingChromeRow {
  collection_id: string
  extra: unknown
}

/**
 * `exhibition.json` — the site anchor, richer than a gallery's.
 *
 * Legacy kept this in four places at once: the per-deployment scope-pinning
 * environment variable, the `thg_gallery` row, `thg_gallery_url`, and the
 * curated per-language `exhibition_i18n` row. A data package is a pre-scoped
 * API instance, so all of it collapses into one file.
 *
 * Two fields deserve their own note because they are easy to conflate:
 *
 * - **`languages`** is the site's UI language roster (`thg_gallery_lang`), and
 *   **`languages_enabled`** is the subset legacy actually publishes
 *   (`exhibition_i18n.enabled = 'Y'`). The two can differ — a roster language
 *   the exhibition never enabled proves the difference is load bearing rather
 *   than cosmetic: the live instance for it answers `exhibitionTitle: null`,
 *   an empty item count and no events, i.e. it is a shell. Per decision Q2 the
 *   websites ship as per-language builds, so this is the field that decides
 *   which builds exist. The package still carries the curated texts for a
 *   roster language even when it is not enabled, so that build becomes
 *   possible the day someone flips `enabled`.
 *
 * - **`featured`** is the legacy portal-strip flag (isFeatured); `hidden` is
 *   whether the site exists at all (isHidden). They are independent.
 *
 * An instance's `languagesEnabled` override (see `core/instance.ts`) is
 * authoritative over `exhibition_i18n.enabled` when set: legacy may enable no
 * language for an exhibition whose content is under development, and the
 * instance can then say what the site offers instead of shipping an empty,
 * buildless roster.
 */
export class ExhibitionExporter extends BaseExporter {
  getName(): string {
    return 'Exhibition'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting exhibition.json...')

    const langCodeMap = await this.buildLangCodeMap()
    const chrome = this.exhibition.chrome

    const languagesOverride = this.context.languagesEnabled
    if (languagesOverride) {
      const knownCodes = new Set(langCodeMap.values())
      for (const code of languagesOverride) {
        if (!knownCodes.has(code)) {
          throw new Error(
            `Instance override 'languages_enabled' names an unknown language code '${code}'`
          )
        }
      }
    }

    const translations = await this.db.query<TranslationRow>(
      `SELECT collection_id, language_id, title, description
       FROM collection_translations
       WHERE collection_id = ?
       ORDER BY language_id`,
      [this.exhibition.id]
    )

    const titles: Record<string, string> = {}
    const subtitles: Record<string, string> = {}
    const headlines: Record<string, string> = {}
    const abouts: Record<string, string> = {}
    const languagesEnabled: string[] = []
    let missingSplitFields = 0

    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      if (row.title) titles[code] = row.title

      const i18n = this.exhibition.i18n.get(row.language_id)
      if (!languagesOverride && i18n?.enabled === 'Y') languagesEnabled.push(code)

      // The three curated texts, as separate fields when the import preserved
      // them and as a single blob when it did not — see the fallback note below.
      if (i18n?.subtitle || i18n?.heading || i18n?.about) {
        if (i18n.subtitle) subtitles[code] = i18n.subtitle
        if (i18n.heading) headlines[code] = i18n.heading
        if (i18n.about) abouts[code] = i18n.about
      } else if (row.description) {
        // Fallback for a database imported before museumwithnofrontiers/inventory-app#1546:
        // ThgGalleryTranslationImporter joined subtitle + heading + about into
        // `description` with blank lines between them, and that join is not
        // reversible — `about` contains blank lines of its own. Rather than
        // guess a split, the whole blob ships as `abouts` (the field whose
        // legacy counterpart is a free-text body) and the run logs how many
        // languages are degraded, so a package built on a stale database is
        // visibly rather than silently incomplete.
        abouts[code] = row.description
        missingSplitFields += 1
      }
    }

    if (missingSplitFields > 0) {
      this.logger.warning(
        `exhibition.json: ${missingSplitFields} language(s) carry no split ` +
          `subtitle/heading/about — this database predates the exhibition_i18n ` +
          `text fix. Run the importer's 'exhibition-i18n-text-backfill' step ` +
          `(or a fresh import) and re-export to populate them.`
      )
    }

    const [bannerItemId, homepageItemId] = await Promise.all([
      this.resolveItemReference(chrome.banner_item),
      this.resolveItemReference(chrome.homepage_item),
    ])

    // The sponsors' logos are not the package's: each website keeps the ones
    // it shows in its own assets (inventory-app#2463), and the inventory keeps
    // legacy's values in the collection's `extra.logos`.
    const partners = await this.exportPartnerStrip()

    // popup_logo / popup_logo_show are per-language HTML blocks, so they follow
    // the same per-language shape as the texts above rather than a single flag.
    const popupLogos: Record<string, string> = {}
    const popupLogoShow: Record<string, boolean> = {}
    const bannerCaptions: Record<string, string> = {}
    for (const [languageId, i18n] of this.exhibition.i18n) {
      const code = langCodeMap.get(languageId)
      if (!code) continue
      if (i18n.popup_logo) popupLogos[code] = i18n.popup_logo
      popupLogoShow[code] = i18n.popup_logo_show === 'Y'
      if (i18n.exh_img_caption) bannerCaptions[code] = i18n.exh_img_caption
    }

    const output = {
      id: this.exhibition.id,
      backward_compatibility: this.exhibition.backwardCompatibility,
      kind: 'exhibition',
      // The legacy slug is load-bearing identity, kept verbatim (underscores and
      // all) even though the package and folder name is its kebab-cased form.
      slug: this.exhibition.slug,
      legacy_host: this.exhibition.host,
      mwnf3_project_id: this.exhibition.mwnf3ProjectId,
      project_id: this.exhibition.projectId,
      // The site's own slug and home page, from its instance file (pass 6, as
      // the dxa-gallery packages' gallery.json): what a page links to instead
      // of the legacy host.
      site: this.siteKey,
      url: siteHomeUrl(this.siteKey),
      languages: Object.keys(titles).sort(),
      languages_enabled: languagesOverride ? [...languagesOverride].sort() : languagesEnabled.sort(),
      titles,
      subtitles,
      headlines,
      abouts,
      popup_logos: popupLogos,
      popup_logo_show: popupLogoShow,
      banner_captions: bannerCaptions,
      banner_item_id: bannerItemId,
      homepage_item_id: homepageItemId,
      // Site chrome images live on the legacy media server and were never
      // imported, so the package carries the legacy path only — the viewer
      // supplies the host, exactly as the legacy client did through
      // VUE_APP_IMAGES_URL.
      image_path: chrome.image ?? null,
      banner_image_path: chrome.banner_image ?? null,
      homepage_image_path: chrome.homepage_image ?? null,
      has_timeline: bitToBoolean(chrome.has_timeline),
      has_country_timeline: bitToBoolean(chrome.has_country_timeline),
      featured: isFeatured(chrome.featured),
      hidden: isHidden(this.exhibition.id, this.context.siteCollectionIds),
      live_date: chrome.live_date ?? null,
      partners,
      hidden_partner_ids: await this.resolveHiddenPartnerIds(),
      sibling_sites: await this.exportSiblings(langCodeMap),
      // The exhibition's own audio and video (legacy's theme 0), which legacy
      // listed on its About page.
      media: (await this.loadThemeMedia([this.exhibition.id], langCodeMap)).get(this.exhibition.id) ?? [],
    }

    await this.writeJson('exhibition.json', output)
    this.logger.success(
      `exhibition.json (${this.exhibition.slug ?? this.exhibition.backwardCompatibility}, ` +
        `${output.languages.length} languages / ${output.languages_enabled.length} enabled, ` +
        `${partners.length} strip partners, ` +
        `${output.sibling_sites.length} siblings)`
    )

    return { file: 'exhibition.json', count: 1 }
  }

  /**
   * `exhibition_partner` → `collection_partner`, the partner strip legacy
   * renders on every page. `level` is the legacy category — an exhibition's
   * strip can include a `material_provider` (legacy's "Other contributor", an
   * institution) alongside its museum partners, not just museums (#2796).
   */
  private async exportPartnerStrip(): Promise<unknown[]> {
    const rows = await this.db.query<PartnerStripRow>(
      `SELECT partner_id, level, visible
       FROM collection_partner
       WHERE collection_id = ?
       ORDER BY level, partner_id`,
      [this.exhibition.id]
    )

    return rows.map((row, index) => ({
      partner_id: row.partner_id,
      category: row.level,
      visible: row.visible === 1 || row.visible === true,
      display_order: index + 1,
    }))
  }

  /**
   * Gap E6 — `exhibition_hidden_mwnf3_museums`, kept in the instance file's
   * `thg_gallery.hidden_partners`. Such a partner is excluded from every
   * list and profile page while its items still render, so the package flags
   * them rather than dropping them. Empty on most exhibitions, and the field
   * ships anyway so a viewer written against this package handles the case
   * without a shape change.
   *
   * Each entry names its partner by `partner_id` (pass 6): the legacy key
   * beside it is not read. Returned in the curated order, each id once, only
   * for partners that exist.
   */
  private async resolveHiddenPartnerIds(): Promise<string[]> {
    const ids = hiddenPartnerIds((this.exhibition.anchor as { hidden_partners?: unknown }).hidden_partners)
    if (ids.length === 0) return []

    const rows = await this.db.query<{ id: string }>(
      `SELECT id FROM partners WHERE id IN (${this.placeholders(ids.length)})`,
      ids
    )
    const known = new Set(rows.map(row => row.id))
    if (known.size !== ids.length) {
      this.logger.warning(`exhibition.json: ${ids.length - known.size} hidden partner(s) do not exist`)
    }
    return ids.filter(id => known.has(id))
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
        this.logger.warning(`Unparseable item reference, dropped: ${reference}`)
      }
      return null
    }

    const rows = await this.db.query<{ id: string; shipped: number | boolean | null }>(
      `SELECT id, ${itemShipped('items')} AS shipped FROM items WHERE backward_compatibility = ?`,
      [backwardCompatibility]
    )

    // A draft item (or one under a draft) ships nowhere: no banner or homepage item (M17 B3).
    if (rows[0] && (rows[0].shipped === false || Number(rows[0].shipped) === 0)) {
      this.logger.warning(`Item reference is a draft, dropped: ${backwardCompatibility}`)
      return null
    }

    if (!rows[0]) {
      this.logger.warning(`Item reference does not resolve: ${backwardCompatibility}`)
      return null
    }
    return rows[0].id
  }

  /**
   * The sibling strip — the other DXA sites, galleries and exhibitions alike.
   *
   * The galleries under the galleries root, as the hub lists them, then the
   * exhibitions under the thematic exhibitions root (the exhibitions root
   * sharing the galleries root's context), each in its root's Display order,
   * then by id (pass 6, as the dxa-gallery exporter's siblings: no legacy
   * key). Only those with a site of their own ship (`hidden` below).
   *
   * Each entry carries its site's slug and home page (`site`, `url`, from
   * the instance files); `slug` and `legacy_host` still ship beside them as
   * the old fields.
   */
  private async exportSiblings(langCodeMap: Map<string, string>): Promise<unknown[]> {
    const allSiblings = await this.db.query<SiblingRow>(
      `SELECT c.id, c.backward_compatibility, c.type, c.extra
       FROM collections c
       JOIN collections root ON root.id = c.parent_id
       JOIN collections galleries ON galleries.purpose = ?
       WHERE ((root.purpose = ? AND c.type = 'gallery')
              OR (root.purpose = ? AND root.context_id = galleries.context_id AND c.type = 'exhibition'))
         AND c.id <> ?
       ORDER BY root.purpose = ? DESC, c.display_order IS NULL, c.display_order, c.id`,
      [GALLERIES_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE, EXHIBITIONS_ROOT_PURPOSE, this.exhibition.id, GALLERIES_ROOT_PURPOSE]
    )

    // A draft gallery or exhibition (or one under a draft) ships nowhere: no sibling (M17 B3).
    const drafts = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))
    const siblings = allSiblings.filter(s => !drafts.has(s.id))
    if (siblings.length === 0) return []

    const siblingIds = siblings.map(s => s.id)
    const placeholders = this.placeholders(siblingIds.length)

    const [titles, chromeRows] = await Promise.all([
      this.db.query<TranslationRow>(
        // Row order is unspecified; sorted so each sibling's `names` key order
        // is byte-identical across two exports of one database.
        `SELECT collection_id, language_id, title, description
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
          kind: sibling.type,
          slug: (anchor['slug'] as string | undefined) ?? null,
          // The sibling's own site and home page, ready to link (pass 6).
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
 * The partner ids of `thg_gallery.hidden_partners` entries, in order, each
 * once. An entry is `{ partner_id, backward_compatibility }`; only
 * `partner_id` is read.
 */
export function hiddenPartnerIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const ids: string[] = []
  for (const entry of raw) {
    const id = (entry as { partner_id?: unknown } | null)?.partner_id
    if (typeof id === 'string' && id !== '' && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/**
 * `featured`: A = highlighted in the portal's "featured galleries" strip,
 * H = not highlighted. Default 'H'. It shares the enum('A','H') with legacy's
 * `status`, which is a different flag (see isHidden) and is not imported.
 *
 * Both meanings are spelled out in the column comments of
 * `.legacy-database/ddl/creation/mwnf3_thematic_gallery_thg_gallery.sql`.
 *
 * dxa-api gets `featured` WRONG: `WithTHGTemporaryTables.php` copies the
 * `hidden` projection — `CASE WHEN featured = 'A' THEN 0 ELSE 1 END` — without
 * flipping the polarity, so its JSON reports the inverse of the record on
 * every DXA site, in whichever direction that site's own record happens to
 * point. The defect never surfaces on the legacy sites (the featured endpoint
 * ignores the flag and dxa-client never reads it), so packages ship the
 * documented meaning rather than the bug — this is the one field where a
 * live-API parity check is expected to disagree.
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
