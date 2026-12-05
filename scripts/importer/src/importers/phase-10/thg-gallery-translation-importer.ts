/**
 * THG Gallery Translation Importer (Exhibition-specific extras)
 *
 * Imports exhibition_i18n entries as CollectionTranslation records.
 * Only runs for galleries classified and validated as exhibitions.
 *
 * Site configuration (M16 E4b, decision 6): the texts carry no `extra`.
 * `siteConfiguration()` builds, for the `site-config` command and the
 * exhibition's instance file:
 * - `translation_extra.thg_gallery`: the exhibition's settings, the same on
 *   every text, `featured` and `live_date` included (M17 A2, #2743);
 * - `translations.<language>.exhibition_i18n`: { "enabled": "Y", "exh_img_caption": "...", ... }.
 *
 * Legacy schema:
 * - mwnf3_thematic_gallery.exhibition_i18n (gallery_id, language_id, title, subtitle, heading,
 *                                            about, enabled, exh_img_caption, popup_logo_show,
 *                                            popup_logo)
 * - mwnf3_thematic_gallery.thg_gallery (extra fields)
 *
 * New schema:
 * - collection_translations (id, collection_id, language_id, context_id, title,
 *                             subtitle ← subtitle, quote ← heading, introduction ← about,
 *                             cover_caption ← exh_img_caption, backward_compatibility);
 *   `description` stays empty, nothing is joined (MERGE.md).
 *
 * Note: Base gallery/exhibition titles come from thg_gallery_lang (ThgGalleryLangImporter).
 *       This importer handles only exhibition-specific enrichment from exhibition_i18n.
 *
 * has_timeline and has_country_timeline are MySQL bit(1) columns and are stored
 * as JSON booleans — see bitToBoolean. This importer runs BEFORE
 * ThgGalleryLangImporter, which merges into an existing translation row with
 * existing-wins semantics: whatever shape is written here is the shape that
 * survives, so the normalisation has to happen on both paths.
 *
 * `thg_gallery.status` (live/hidden) is not imported: it is the old sites'
 * runtime state, not curatorial data. A gallery with no website is hidden.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import {
  loadGalleryAddresses,
  localiseLegacyLinks,
  type GalleryAddress,
} from '../../utils/legacy-links.js';
import { bitToBoolean } from '../../utils/legacy-values.js';
import { LANGUAGE_CODE_MAP } from '../../utils/code-mappings.js';
import type { SiteConfigBuilder, SiteConfigEntry } from '../../site-config/types.js';

/**
 * Legacy exhibition_i18n structure
 */
interface LegacyExhibitionI18n {
  gallery_id: number;
  language_id: string; // 2-letter code
  title: string | null;
  subtitle: string | null;
  heading: string | null;
  about: string | null;
  enabled: 'Y' | 'N';
  exh_img_caption: string | null;
  popup_logo_show: string | null;
  popup_logo: string | null;
}

/**
 * Extra gallery fields from thg_gallery that don't map to collection columns.
 */
interface LegacyThgGalleryExtra {
  gallery_id: number;
  link: string | null;
  image: string | null;
  banner_image: string | null;
  banner_item: number | null;
  new_expire_date: string | null;
  landing_url: string | null;
  portal_image: string | null;
  /** A legacy DATE: the driver reads it as a Date at midnight UTC. */
  live_date: Date | string | null;
  homepage_image: string | null;
  homepage_item: number | null;
  /** MySQL bit(1) — mysql2 hands these back as Buffers, see bitToBoolean. */
  has_timeline: unknown;
  has_country_timeline: unknown;
  /** legacy enum('A','H'): A = among the featured galleries */
  featured: string | null;
  mwnf3_project_id: number | null;
}

/** thg_gallery columns that are MySQL bit(1) and must be stored as booleans. */
const GALLERY_BIT_FIELDS = ['has_timeline', 'has_country_timeline'] as const;

export class ThgGalleryTranslationImporter extends BaseImporter implements SiteConfigBuilder {
  /** Each exhibition's settings and its texts' exhibition_i18n, for its instance file. */
  async siteConfiguration(): Promise<SiteConfigEntry[]> {
    await this.loadGalleryExtras();
    this.galleryAddresses = await loadGalleryAddresses(this.context.legacyDb);
    const rows = await this.context.legacyDb.query<LegacyExhibitionI18n>(
      `SELECT gallery_id, language_id, title, subtitle, heading, about, enabled,
              exh_img_caption, popup_logo_show, popup_logo
       FROM mwnf3_thematic_gallery.exhibition_i18n
       ORDER BY gallery_id, language_id`
    );
    const entries: SiteConfigEntry[] = [];
    for (const row of rows) {
      const legacy = this.localiseLinks(row);
      const languageId = LANGUAGE_CODE_MAP[legacy.language_id];
      if (!languageId) continue;
      const extra = this.buildExtra(legacy);
      if (!extra) continue;
      const { thg_gallery: gallery, ...perLanguage } = extra;
      entries.push({
        collection: `mwnf3_thematic_gallery:thg_gallery:${legacy.gallery_id}`,
        ...(gallery ? { translationExtra: { thg_gallery: gallery } } : {}),
        ...(Object.keys(perLanguage).length > 0 ? { translations: { [languageId]: perLanguage } } : {}),
      });
    }
    return entries;
  }

  /** gallery_id -> extra fields from thg_gallery */
  private galleryExtraMap: Map<number, LegacyThgGalleryExtra> = new Map();
  /** gallery_id -> the site's own address, for the links a curator wrote into its texts */
  private galleryAddresses: Map<number, GalleryAddress> = new Map();

  getName(): string {
    return 'ThgGalleryTranslationImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Importing gallery translations from exhibition_i18n...');

      // Load thg_gallery extra fields for preservation in translation.extra
      await this.loadGalleryExtras();
      this.galleryAddresses = await loadGalleryAddresses(this.context.legacyDb);

      // Query translations from legacy database including extra fields
      const translations = await this.context.legacyDb.query<LegacyExhibitionI18n>(
        `SELECT gallery_id, language_id, title, subtitle, heading, about, enabled,
                exh_img_caption, popup_logo_show, popup_logo
         FROM mwnf3_thematic_gallery.exhibition_i18n
         ORDER BY gallery_id, language_id`
      );

      this.logInfo(`Found ${translations.length} gallery translations to import`);

      for (const row of translations) {
        // A link a curator wrote into these texts points at the legacy site by
        // its absolute address; the website that replaces it reaches the same
        // page as a hash route. Rewritten here, before the HTML becomes
        // Markdown, so the package's links work as they are.
        const legacy = this.localiseLinks(row);
        try {
          // Get the language ID by its legacy 2-char code (backward_compatibility)
          // Returns the ISO-3 code (e.g., 'en' → 'eng')
          const languageId = await this.getLanguageIdByLegacyCodeAsync(legacy.language_id);
          if (!languageId) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id}: Language '${legacy.language_id}' not found`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }

          const galleryBackwardCompat = `mwnf3_thematic_gallery:thg_gallery:${legacy.gallery_id}`;
          const backwardCompat = `mwnf3_thematic_gallery:exhibition_i18n:${legacy.gallery_id}:${legacy.language_id}`;

          // Check if already exists (use async for database fallback)
          if (await this.entityExistsAsync(backwardCompat, 'collection_translation')) {
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // Get the collection ID (use async for database fallback)
          const collectionId = await this.getEntityUuidAsync(galleryBackwardCompat, 'collection');
          if (!collectionId) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id}: Collection not found. Run ThgGalleryImporter first.`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // Get the context ID (same as the gallery's context, use async for database fallback)
          const contextId = await this.getEntityUuidAsync(galleryBackwardCompat, 'context');
          if (!contextId) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id}: Context not found. Run ThgGalleryContextImporter first.`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // No title, no text of its own: ThgGalleryLangImporter, which runs
          // next, writes the row from thg_gallery_lang. Nothing is invented.
          if (!legacy.title) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id} (${legacy.language_id}): exhibition_i18n has no title, left to thg_gallery_lang`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }
          const title = legacy.title;

          // Each legacy text goes to its own column, as written (Legacy Import:
          // no field merged into another). The same columns collection-site
          // reads for an exhibition: subtitle under the title, the banner
          // headline as the quote, the About body as the introduction, the
          // banner picture's caption as the cover caption. The description
          // stays empty: legacy has no such text for an exhibition.
          const texts = {
            subtitle: legacy.subtitle || null,
            quote: legacy.heading || null,
            introduction: legacy.about || null,
            cover_caption: legacy.exh_img_caption || null,
          };

          // Collect sample
          this.collectSample(
            'thg_gallery_translation',
            legacy as unknown as Record<string, unknown>,
            'success',
            undefined,
            languageId
          );

          if (this.isDryRun || this.isSampleOnlyMode) {
            this.logInfo(
              `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would create collection translation: ${title} (${backwardCompat})`
            );
            result.imported++;
            this.showProgress();
            continue;
          }

          // Write collection translation using strategy
          await this.context.strategy.writeCollectionTranslation({
            collection_id: collectionId,
            language_id: languageId,
            context_id: contextId,
            title: title,
            ...texts,
            description: null,
            // The exhibition's settings are site configuration (M16 E4b).
            extra: null,
            backward_compatibility: backwardCompat,
          });

          result.imported++;
          this.showProgress();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          result.errors.push(`Gallery ${legacy.gallery_id} (${legacy.language_id}): ${message}`);
          this.logError(`Gallery ${legacy.gallery_id} (${legacy.language_id})`, message);
          this.showError();
        }
      }

      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.success = false;
      result.errors.push(message);
      this.logError('ThgGalleryTranslationImporter', message);
    }

    return result;
  }

  private localiseLinks(row: LegacyExhibitionI18n): LegacyExhibitionI18n {
    const address = this.galleryAddresses.get(row.gallery_id);
    if (!address) return row;
    const localise = (text: string | null) => (text ? localiseLegacyLinks(text, address) : text);
    return {
      ...row,
      subtitle: localise(row.subtitle),
      heading: localise(row.heading),
      about: localise(row.about),
      exh_img_caption: localise(row.exh_img_caption),
      popup_logo: localise(row.popup_logo),
    };
  }

  /**
   * Load thg_gallery extra fields (those without direct collection columns) into galleryExtraMap.
   */
  private async loadGalleryExtras(): Promise<void> {
    try {
      const rows = await this.context.legacyDb.query<LegacyThgGalleryExtra>(
        `SELECT gallery_id, link, image, banner_image, banner_item, new_expire_date,
                landing_url, portal_image, live_date, homepage_image, homepage_item,
                has_timeline, has_country_timeline, featured, mwnf3_project_id
         FROM mwnf3_thematic_gallery.thg_gallery`
      );
      for (const row of rows) {
        this.galleryExtraMap.set(row.gallery_id, row);
      }
      this.logInfo(`Loaded ${this.galleryExtraMap.size} thg_gallery extra records`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logWarning(`Failed to load thg_gallery extras: ${msg}`);
    }
  }

  /**
   * Build the extra JSON object for a collection translation row.
   * Includes thg_gallery fields (non-empty) and exhibition_i18n optional fields.
   */
  private buildExtra(i18n: LegacyExhibitionI18n): Record<string, unknown> | null {
    const obj: Record<string, unknown> = {};

    // thg_gallery extra fields
    const galleryRow = this.galleryExtraMap.get(i18n.gallery_id);
    if (galleryRow) {
      const galleryExtra: Record<string, unknown> = {};
      const galleryFields: Array<keyof LegacyThgGalleryExtra> = [
        'link', 'image', 'banner_image', 'banner_item', 'new_expire_date',
        'landing_url', 'portal_image', 'homepage_image', 'homepage_item',
        'has_timeline', 'has_country_timeline', 'mwnf3_project_id', 'featured', 'live_date',
      ];
      for (const field of galleryFields) {
        const isBitField = (GALLERY_BIT_FIELDS as readonly string[]).includes(field);
        const val = isBitField ? bitToBoolean(galleryRow[field]) : galleryRow[field];
        if (val !== null && val !== undefined && val !== '') {
          galleryExtra[field] = val;
        }
      }
      if (Object.keys(galleryExtra).length > 0) {
        obj.thg_gallery = galleryExtra;
      }
    }

    // exhibition_i18n optional fields
    const exhibitionExtra: Record<string, unknown> = {};
    if (i18n.enabled) exhibitionExtra.enabled = i18n.enabled;
    // subtitle / heading / about / exh_img_caption are written to their own
    // columns above (subtitle, quote, introduction, cover_caption). They stay
    // here too until the dxa-exhibition exporter reads the columns and the
    // instance files drop them (inventory-app#1546; pass 6, D1).
    if (i18n.subtitle) exhibitionExtra.subtitle = i18n.subtitle;
    if (i18n.heading) exhibitionExtra.heading = i18n.heading;
    if (i18n.about) exhibitionExtra.about = i18n.about;
    if (i18n.exh_img_caption) exhibitionExtra.exh_img_caption = i18n.exh_img_caption;
    if (i18n.popup_logo_show) exhibitionExtra.popup_logo_show = i18n.popup_logo_show;
    if (i18n.popup_logo) exhibitionExtra.popup_logo = i18n.popup_logo;
    if (Object.keys(exhibitionExtra).length > 0) {
      obj.exhibition_i18n = exhibitionExtra;
    }

    return Object.keys(obj).length > 0 ? obj : null;
  }
}
