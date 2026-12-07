/**
 * Travels Trail Picture Importer
 *
 * Imports pictures from mwnf3_travels.tr_trails_pictures as CollectionImages.
 *
 * Legacy schema:
 * - mwnf3_travels.tr_trails_pictures (lang, country, project_id, trail_id, image_number, path, thumb, caption, photographer, copyright, lastupdate, type)
 *   - PK: (project_id, country, trail_id, image_number, type, lang)
 *   - Types: cover, map, title, or empty
 *
 * New schema:
 * - collection_images (collection_id, path, original_name, mime_type, size, alt_text, copyright, display_order)
 * - The picture type (cover, map, title) as an `image-type` tag on the image (M16 B8)
 * - Per-language files (M4, pass 10): a cover or map has a file of its own per
 *   language (`covers/de/1.jpg`, `covers/en/1.jpg`) on 9 trails; each file is an
 *   image with its `language_id`. A file every language row shares (the title
 *   pictures) is one image with no language.
 *
 * Dependencies:
 * - TravelsTrailImporter (must run first to create trail collections)
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult, CollectionImageData } from '../../core/types.js';
import { convertHtmlToMarkdown } from '../../utils/html-to-markdown.js';
import { pickImageCopyright } from '../../utils/image-copyright.js';
import { legacyKey } from '../../utils/legacy-key.js';
import { pictureVariants } from '../../utils/per-language-pictures.js';
import { TagHelper } from '../../helpers/tag-helper.js';
import path from 'path';

/**
 * Legacy trail picture structure
 */
interface LegacyTrailPicture {
  lang: string;
  country: string;
  project_id: string;
  trail_id: number;
  image_number: number;
  path: string;
  thumb: string | null;
  caption: string;
  photographer: string;
  copyright: string;
  lastupdate: string | null;
  type: string; // cover, map, title, or empty
}

/**
 * Grouped picture (unique by non-lang keys)
 */
interface PictureGroup {
  project_id: string;
  country: string;
  trail_id: number;
  image_number: number;
  type: string;
  path: string;
  translations: LegacyTrailPicture[];
}

export class TravelsTrailPictureImporter extends BaseImporter {
  private tagHelper: TagHelper | null = null;

  private getTagHelper(): TagHelper {
    this.tagHelper ??= new TagHelper(
      this.context.strategy,
      this.context.tracker,
      this.context.logger
    );
    return this.tagHelper;
  }

  /**
   * The trail picture's legacy picture type (M16 B8, #2691) as an `image-type` tag on
   * its collection image, as written: the same category the monument pictures
   * (plan, security) and the Sharing History images (map) use. No type, no tag.
   */
  private async tagImageType(imageId: string, type: string): Promise<void> {
    const value = type.trim();
    if (value === '') return;
    const language = this.context.tracker.getMetadata('default_language_id') ?? 'eng';
    const tagId = await this.getTagHelper().findOrCreate(value, 'image-type', language);
    if (tagId) await this.getTagHelper().attachToCollectionImage(imageId, [tagId]);
  }

  getName(): string {
    return 'TravelsTrailPictureImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Importing travel trail pictures...');

      // Query all trail pictures
      const pictures = await this.context.legacyDb.query<LegacyTrailPicture>(
        `SELECT lang, country, project_id, trail_id, image_number, path, thumb, caption, photographer, copyright, lastupdate, type
        FROM mwnf3_travels.tr_trails_pictures
         ORDER BY project_id, country, trail_id, type, image_number, lang`
      );

      if (pictures.length === 0) {
        this.logInfo('No trail pictures found');
        return result;
      }

      // Group pictures by non-lang keys
      const groups = this.groupPictures(pictures);
      this.logInfo(`Found ${groups.length} unique pictures (${pictures.length} language rows)`);

      for (const group of groups) {
        try {
          // One image per language file (M4): a picture can count several
          for (const imported of await this.importPicture(group, result)) {
            if (imported) {
              result.imported++;
              this.showProgress();
            } else {
              result.skipped++;
              this.showSkipped();
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const backwardCompat = this.getBackwardCompatibility(group);
          result.errors.push(`${backwardCompat}: ${message}`);
          this.logError(`Trail Picture ${backwardCompat}`, message);
          this.showError();
        }
      }

      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(`Failed to query trail pictures: ${message}`);
      result.success = false;
    }

    result.success = result.errors.length === 0;
    return result;
  }

  private groupPictures(pictures: LegacyTrailPicture[]): PictureGroup[] {
    const groups = new Map<string, PictureGroup>();

    for (const pic of pictures) {
      const key = legacyKey(pic.project_id, pic.country, pic.trail_id, pic.type, pic.image_number);

      if (!groups.has(key)) {
        groups.set(key, {
          project_id: pic.project_id,
          country: pic.country,
          trail_id: pic.trail_id,
          image_number: pic.image_number,
          type: pic.type,
          path: pic.path,
          translations: [],
        });
      }

      groups.get(key)!.translations.push(pic);
    }

    return Array.from(groups.values());
  }

  private getBackwardCompatibility(group: PictureGroup): string {
    return `mwnf3_travels:trail_picture:${group.project_id}:${group.country}:${group.trail_id}:${group.type || '_'}:${group.image_number}`;
  }

  /**
   * One CollectionImage per file of the picture (M4): a cover or map with a
   * file of its own per language becomes one image per language, each with
   * its `language_id`; a file every language row shares stays one image with
   * no language. Returns, per image, whether it was imported (false: it was
   * already there).
   */
  private async importPicture(group: PictureGroup, _result: ImportResult): Promise<boolean[]> {
    const backwardCompat = this.getBackwardCompatibility(group);

    // Find parent trail collection
    const trailBackwardCompat = `mwnf3_travels:trail:${group.project_id}:${group.country}:${group.trail_id}`;
    const collectionId = await this.getEntityUuidAsync(trailBackwardCompat, 'collection');
    if (!collectionId) {
      throw new Error(`Parent trail collection not found: ${trailBackwardCompat}`);
    }

    const outcomes: boolean[] = [];
    for (const variant of pictureVariants(group.translations)) {
      const variantKey = variant.lang ? `${backwardCompat}:${variant.lang}` : backwardCompat;
      if (variant.sharedBy.length > 0) {
        this.logWarning(
          `${variantKey}: ${variant.sharedBy.join(', ')} share this file, which keeps the language ${variant.lang}`
        );
      }

      // Check if already imported. collection_images has no
      // backward_compatibility column — identity is (owner, legacy path).
      const imageKey = variant.path.toLowerCase();
      if (await this.imageExistsAsync('collection_images', collectionId, variant.path)) {
        outcomes.push(false);
        continue;
      }

      // Collect sample
      this.collectSample(
        'trail_picture',
        variant.rows[0] as unknown as Record<string, unknown>,
        'success'
      );

      if (this.isDryRun || this.isSampleOnlyMode) {
        this.logInfo(
          `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would import trail picture: ${variantKey}`
        );
        this.registerEntity(`sample-${variantKey}`, imageKey, 'image');
        outcomes.push(true);
        continue;
      }

      const languageId = variant.lang
        ? await this.getLanguageIdByLegacyCodeAsync(variant.lang)
        : null;
      if (variant.lang && !languageId) {
        this.logWarning(`${variantKey}: language ${variant.lang} not found, the image has none`);
      }

      // Calculate display_order for this collection
      const displayOrderKey = `trail_picture_order:${collectionId}`;
      const currentOrder = this.context.tracker.getMetadata(displayOrderKey);
      const displayOrder = currentOrder ? parseInt(currentOrder, 10) + 1 : 1;
      this.context.tracker.setMetadata(displayOrderKey, String(displayOrder));

      // Get best caption (of this file's own rows)
      const bestCaption = this.pickBestCaption(
        variant.rows.map((t) => ({ lang: t.lang, caption: t.caption })),
        this.context.tracker.getMetadata('default_language_id')
      );
      const captionText = bestCaption ? convertHtmlToMarkdown(bestCaption) : null;

      // The legacy rows carry the copyright per language; the image keeps one,
      // burn-ready (English, else the first filled)
      const copyright = pickImageCopyright(
        variant.rows.map((t) => ({ lang: t.lang, copyright: t.copyright }))
      );

      // Create CollectionImage
      const imageData: CollectionImageData = {
        collection_id: collectionId,
        path: variant.path,
        original_name: path.basename(variant.path),
        mime_type: this.getMimeType(variant.path),
        size: 1, // Placeholder size
        alt_text: captionText,
        copyright,
        language_id: languageId,
        display_order: displayOrder,
      };

      const imageId = await this.context.strategy.writeCollectionImage(imageData);
      await this.tagImageType(imageId, group.type);

      // Register in tracker
      this.registerEntity(variantKey, imageKey, 'image');
      outcomes.push(true);
    }
    return outcomes;
  }

  private pickBestCaption(
    translations: Array<{ lang: string; caption: string | null | undefined }>,
    defaultLangId: string | null
  ): string | null {
    if (translations.length === 0) return null;
    const defaultLang = defaultLangId ? defaultLangId.slice(0, 2).toLowerCase() : 'en';
    const found =
      translations.find((t) => t.lang === defaultLang && t.caption) ??
      translations.find((t) => t.caption);
    return found?.caption ?? null;
  }

  private getMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
    };
    return mimeTypes[ext] || 'image/jpeg';
  }
}
