import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { itemShipped, loadDraftCollectionIds } from '../../../shared/drafts.mjs'
import { EXHIBITIONS_ROOT_PURPOSE, GALLERIES_ROOT_PURPOSE, siteHomeUrl } from '../core/site-urls.js'

interface TranslationRow {
  collection_id: string
  language_id: string
  title: string | null
  subtitle: string | null
  quote: string | null
  introduction: string | null
  cover_caption: string | null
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
}

/**
 * `exhibition.json` — the site anchor, richer than a gallery's.
 *
 * Legacy kept this in four places at once: the per-deployment scope-pinning
 * environment variable, the `thg_gallery` row, `thg_gallery_url`, and the
 * curated per-language `exhibition_i18n` row. A data package is a pre-scoped
 * API instance, so all of it collapses into one file.
 *
 * The site's own settings are its instance file's named fields (pass 8,
 * E2a; `core/instance.ts`): `languages_enabled` (the languages the site
 * publishes, which decides the builds; legacy's per-language `enabled` flag
 * is not read), `hidden_partner_ids`, `has_timeline`,
 * `has_country_timeline`, the banner and home page pictures and the welcome
 * pop-up. `languages` is every language the exhibition has a title in. The
 * legacy settings nothing reads (the legacy slug, host and project code,
 * `featured`, `live_date`, the site's own tile picture) no longer ship.
 */
export class ExhibitionExporter extends BaseExporter {
  getName(): string {
    return 'Exhibition'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting exhibition.json...')

    const langCodeMap = await this.buildLangCodeMap()
    const site = this.context.site

    const languagesEnabled = this.context.languagesEnabled
    const knownCodes = new Set(langCodeMap.values())
    for (const code of languagesEnabled) {
      if (!knownCodes.has(code)) {
        throw new Error(`Instance file 'languages_enabled' names an unknown language code '${code}'`)
      }
    }

    const translations = await this.db.query<TranslationRow>(
      `SELECT collection_id, language_id, title, subtitle, quote, introduction, cover_caption
       FROM collection_translations
       WHERE collection_id = ?
       ORDER BY language_id`,
      [this.exhibition.id]
    )

    const titles: Record<string, string> = {}
    const subtitles: Record<string, string> = {}
    const headlines: Record<string, string> = {}
    const abouts: Record<string, string> = {}
    const bannerCaptions: Record<string, string> = {}

    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      if (row.title) titles[code] = row.title

      // The collection's own texts (pass 6, after the re-import, #2917): the
      // subtitle, the home page headline (`quote`, legacy exhibition_i18n
      // heading), the introduction (legacy `about`, empty in every legacy
      // row) and the banner picture's caption (`cover_caption`, legacy
      // exh_img_caption).
      if (row.subtitle) subtitles[code] = row.subtitle
      if (row.quote) headlines[code] = row.quote
      if (row.introduction) abouts[code] = row.introduction
      if (row.cover_caption) bannerCaptions[code] = row.cover_caption
    }

    // The banner's item is the exhibition's cover item; the home page's, the
    // one the instance file names (`homepage_item_id`), else the same. The
    // legacy item references kept in the site configuration are not read.
    const bannerItemId = await this.shippedItemId(this.exhibition.coverItemId, 'cover item')
    const homepageItemId = this.context.homepageItemId
      ? await this.shippedItemId(this.context.homepageItemId, 'home page item')
      : bannerItemId

    // The sponsors' logos are not the package's: each website keeps the ones
    // it shows in its own assets (inventory-app#2463), and the inventory keeps
    // legacy's values in the collection's `extra.logos`.
    const partners = await this.exportPartnerStrip()

    // The welcome pop-up, per language: its text and whether it opens (the
    // instance file's `popup`).
    const popupLogos: Record<string, string> = {}
    const popupLogoShow: Record<string, boolean> = {}
    for (const code of Object.keys(site.popup).sort()) {
      const entry = site.popup[code]!
      if (entry.text) popupLogos[code] = entry.text
      popupLogoShow[code] = entry.show
    }

    const output = {
      id: this.exhibition.id,
      backward_compatibility: this.exhibition.backwardCompatibility,
      kind: 'exhibition',
      project_id: this.exhibition.projectId,
      // The site's own slug and home page, from its instance file (pass 6, as
      // the dxa-gallery packages' gallery.json): what a page links to instead
      // of the legacy host.
      site: this.siteKey,
      url: siteHomeUrl(this.siteKey),
      languages: Object.keys(titles).sort(),
      languages_enabled: [...languagesEnabled].sort(),
      titles,
      subtitles,
      headlines,
      abouts,
      popup_logos: popupLogos,
      popup_logo_show: popupLogoShow,
      banner_captions: bannerCaptions,
      banner_item_id: bannerItemId,
      homepage_item_id: homepageItemId,
      // The site's chrome pictures, by their legacy media path: each website
      // keeps the files in its own assets (theme/assets/chrome/<path>).
      banner_image_path: site.bannerImagePath,
      homepage_image_path: site.homepageImagePath,
      has_timeline: site.hasTimeline,
      has_country_timeline: site.hasCountryTimeline,
      hidden: isHidden(this.exhibition.id, this.context.siteCollectionIds),
      partners,
      hidden_partner_ids: await this.resolveHiddenPartnerIds(),
      sibling_sites: await this.exportSiblings(langCodeMap),
      // The exhibition's own audio and video (legacy's theme 0), which legacy
      // listed on its About page.
      media: (await this.loadThemeMedia([this.exhibition.id], langCodeMap)).get(this.exhibition.id) ?? [],
    }

    await this.writeJson('exhibition.json', output)
    this.logger.success(
      `exhibition.json (${this.context.siteKey}, ` +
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
   * Gap E6 — `exhibition_hidden_mwnf3_museums`, the instance file's
   * `hidden_partner_ids` (pass 8, E2a). Such a partner is excluded from every
   * list and profile page while its items still render, so the package flags
   * them rather than dropping them. Empty on most exhibitions, and the field
   * ships anyway so a viewer written against this package handles the case
   * without a shape change.
   *
   * Returned in the curated order, each id once, only for partners that exist.
   */
  private async resolveHiddenPartnerIds(): Promise<string[]> {
    const ids = [...new Set(this.context.site.hiddenPartnerIds)]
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
   * An item the exhibition names by id (its cover item, the home page's), when
   * it exists and ships: a draft item (or one under a draft) ships nowhere, so
   * the page names no item (M17 B3).
   */
  private async shippedItemId(id: string | null | undefined, role: string): Promise<string | null> {
    if (!id) return null
    const rows = await this.db.query<{ id: string; shipped: number | boolean | null }>(
      `SELECT id, ${itemShipped('items')} AS shipped FROM items WHERE id = ?`,
      [id]
    )
    if (!rows[0]) {
      this.logger.warning(`exhibition.json: the ${role} does not exist: ${id}`)
      return null
    }
    if (rows[0].shipped === false || Number(rows[0].shipped) === 0) {
      this.logger.warning(`exhibition.json: the ${role} is a draft, dropped: ${id}`)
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
   * the instance files) and its names. The legacy settings (slug, host, tile
   * picture, featured, live date) no longer ship (pass 8, E2a): the
   * exhibition sites draw no sibling strip.
   */
  private async exportSiblings(langCodeMap: Map<string, string>): Promise<unknown[]> {
    const allSiblings = await this.db.query<SiblingRow>(
      `SELECT c.id, c.backward_compatibility, c.type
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

    const titles = await this.db.query<TranslationRow>(
      // Row order is unspecified; sorted so each sibling's `names` key order
      // is byte-identical across two exports of one database.
      `SELECT collection_id, language_id, title, description
       FROM collection_translations
       WHERE collection_id IN (${placeholders})
       ORDER BY collection_id, language_id`,
      siblingIds
    )

    const namesById = new Map<string, Record<string, string>>()
    for (const row of titles) {
      const code = langCodeMap.get(row.language_id)
      if (!code || !row.title) continue
      if (!namesById.has(row.collection_id)) namesById.set(row.collection_id, {})
      namesById.get(row.collection_id)![code] = row.title
    }

    return siblings
      .map(sibling => {
        const site = this.context.homeSites.bySiteCollection.get(sibling.id) ?? null
        return {
          id: sibling.id,
          backward_compatibility: sibling.backward_compatibility,
          kind: sibling.type,
          // The sibling's own site and home page, ready to link (pass 6).
          site,
          url: siteHomeUrl(site),
          names: namesById.get(sibling.id) ?? {},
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
