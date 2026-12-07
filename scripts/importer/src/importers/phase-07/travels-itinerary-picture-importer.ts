/**
 * Travels Itinerary Picture Importer
 *
 * Imports pictures from mwnf3_travels.tr_itineraries_pictures as CollectionImages.
 *
 * Legacy schema:
 * - mwnf3_travels.tr_itineraries_pictures (lang, country, project_id, number, trail_id, image_number, path, thumb, caption, photographer, copyright, lastupdate, type)
 *   - PK: (lang, project_id, country, trail_id, number, image_number, type)
 *   - Types: sketch, or empty
 *
 * New schema:
 * - collection_images (collection_id, path, original_name, mime_type, size, alt_text, copyright, language_id, display_order)
 * - Per-language files (M4, pass 10): the 96 sketches have a file of their own
 *   per language (`sketches/de/1.jpg`, `sketches/en/1.jpg`), 431 files on 82
 *   itineraries; each file is an image with its `language_id`. A file every
 *   language row shares is one image with no language.
 * - The main picture (`tr_itineraries.path`) is copied only when it is neither
 *   a monument picture (cover_item_id, pass 8 D5) nor a location picture
 *   (cover_image_id, M4 C6) of the itinerary.
 *
 * Dependencies:
 * - TravelsItineraryImporter (must run first to create itinerary collections)
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult, CollectionImageData } from '../../core/types.js';
import { convertHtmlToMarkdown } from '../../utils/html-to-markdown.js';
import { pickImageCopyright } from '../../utils/image-copyright.js';
import { legacyKey } from '../../utils/legacy-key.js';
import { TagHelper } from '../../helpers/tag-helper.js';
import {
  LOCATION_PICTURES_SQL,
  MAIN_PICTURES_SQL,
  MONUMENT_PICTURES_SQL,
  isItineraryCover,
  isItineraryLocationCover,
  itineraryCovers,
  itineraryLocationCovers,
  itineraryMainPictures,
  type LocationPictureRow,
  type MainPictureRow,
  type MonumentPictureRow,
} from '../../utils/travels-itinerary-cover.js';
import { pictureVariants } from '../../utils/per-language-pictures.js';
import { withMappedLocationId, withMappedLocationNumber } from '../../utils/travels-key-fixes.js';
import path from 'path';

export { itineraryMainPictures, type MainPictureRow };

/**
 * Legacy itinerary picture structure
 */
interface LegacyItineraryPicture {
  lang: string;
  country: string;
  project_id: string;
  number: string; // itinerary number (e.g., 'i', 'ii', 'iii')
  trail_id: number;
  image_number: number;
  path: string;
  thumb: string | null;
  caption: string;
  photographer: string;
  copyright: string;
  lastupdate: string | null;
  type: string; // sketch, or empty
}

/**
 * Grouped picture (unique by non-lang keys)
 */
interface PictureGroup {
  project_id: string;
  country: string;
  trail_id: number;
  number: string;
  image_number: number;
  type: string;
  path: string;
  translations: LegacyItineraryPicture[];
}

export class TravelsItineraryPictureImporter extends BaseImporter {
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
   * The itinerary picture's legacy picture type (M16 B8, #2691) as an `image-type` tag on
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
    return 'TravelsItineraryPictureImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      // The itinerary's main picture comes first, so it takes display order 1.
      await this.importMainPictures(result);

      this.logInfo('Importing travel itinerary pictures...');

      // Query all itinerary pictures
      const pictures = await this.context.legacyDb.query<LegacyItineraryPicture>(
        `SELECT lang, country, project_id, number, trail_id, image_number, path, thumb, caption, photographer, copyright, lastupdate, type
        FROM mwnf3_travels.tr_itineraries_pictures
         ORDER BY project_id, country, trail_id, number, type, image_number, lang`
      );

      if (pictures.length === 0) {
        this.logInfo('No itinerary pictures found');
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
          this.logError(`Itinerary Picture ${backwardCompat}`, message);
          this.showError();
        }
      }

      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(`Failed to query itinerary pictures: ${message}`);
      result.success = false;
    }

    result.success = result.errors.length === 0;
    return result;
  }

  private groupPictures(pictures: LegacyItineraryPicture[]): PictureGroup[] {
    const groups = new Map<string, PictureGroup>();

    for (const pic of pictures) {
      const key = legacyKey(
        pic.project_id,
        pic.country,
        pic.trail_id,
        pic.number,
        pic.type,
        pic.image_number
      );

      if (!groups.has(key)) {
        groups.set(key, {
          project_id: pic.project_id,
          country: pic.country,
          trail_id: pic.trail_id,
          number: pic.number,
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
    return `mwnf3_travels:itinerary_picture:${group.project_id}:${group.country}:${group.trail_id}:${group.number}:${group.type || '_'}:${group.image_number}`;
  }

  /**
   * One CollectionImage per file of the picture (M4): a sketch with a file of
   * its own per language becomes one image per language, each with its
   * `language_id`; a file every language row shares stays one image with no
   * language. Returns, per image, whether it was imported (false: it was
   * already there).
   */
  private async importPicture(group: PictureGroup, _result: ImportResult): Promise<boolean[]> {
    const backwardCompat = this.getBackwardCompatibility(group);

    // Find parent itinerary collection
    const itineraryBackwardCompat = `mwnf3_travels:itinerary:${group.project_id}:${group.country}:${group.trail_id}:${group.number}`;
    const collectionId = await this.getEntityUuidAsync(itineraryBackwardCompat, 'collection');
    if (!collectionId) {
      throw new Error(`Parent itinerary collection not found: ${itineraryBackwardCompat}`);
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
        'itinerary_picture',
        variant.rows[0] as unknown as Record<string, unknown>,
        'success'
      );

      if (this.isDryRun || this.isSampleOnlyMode) {
        this.logInfo(
          `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would import itinerary picture: ${variantKey}`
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
      const displayOrderKey = `itinerary_picture_order:${collectionId}`;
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

  /**
   * The itinerary's main picture, `tr_itineraries.path`: one per itinerary,
   * repeated on its language rows, and never listed in tr_itineraries_pictures.
   * When its file is one of the itinerary's monument pictures, it is not
   * copied: TravelsItineraryCoverImporter makes that picture the itinerary's
   * cover item (pass 8, D5). When it is one of its locations' pictures, it is
   * not copied either: the cover importer makes the location's image the
   * itinerary's cover image (M4, C6). Otherwise it becomes the itinerary's first
   * CollectionImage; image-sync then takes the file through the upload
   * pipeline like every other legacy picture.
   */
  private async importMainPictures(result: ImportResult): Promise<void> {
    this.logInfo('Importing travel itinerary main pictures...');
    const rows = await this.context.legacyDb.query<MainPictureRow>(MAIN_PICTURES_SQL);
    const covers = itineraryCovers(
      rows,
      (await this.context.legacyDb.query<MonumentPictureRow>(MONUMENT_PICTURES_SQL)).map(
        withMappedLocationId
      )
    );
    const locationCovers = itineraryLocationCovers(
      rows,
      (await this.context.legacyDb.query<LocationPictureRow>(LOCATION_PICTURES_SQL)).map(
        withMappedLocationNumber
      ),
      covers
    );

    for (const main of itineraryMainPictures(rows)) {
      if (isItineraryCover(main, covers)) continue;
      // A location picture: the itinerary references the location's image (M4, C6)
      if (isItineraryLocationCover(main, locationCovers)) continue;
      const itineraryBackwardCompat = `mwnf3_travels:itinerary:${main.project_id}:${main.country}:${main.trail_id}:${main.number}`;
      try {
        const collectionId = await this.getEntityUuidAsync(itineraryBackwardCompat, 'collection');
        if (!collectionId) {
          throw new Error(`Parent itinerary collection not found: ${itineraryBackwardCompat}`);
        }
        if (await this.imageExistsAsync('collection_images', collectionId, main.path)) {
          result.skipped++;
          this.showSkipped();
          continue;
        }
        if (this.isDryRun || this.isSampleOnlyMode) {
          this.logInfo(
            `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would import itinerary main picture: ${itineraryBackwardCompat}`
          );
          result.imported++;
          this.showProgress();
          continue;
        }

        const displayOrderKey = `itinerary_picture_order:${collectionId}`;
        const currentOrder = this.context.tracker.getMetadata(displayOrderKey);
        const displayOrder = currentOrder ? parseInt(currentOrder, 10) + 1 : 1;
        this.context.tracker.setMetadata(displayOrderKey, String(displayOrder));

        await this.context.strategy.writeCollectionImage({
          collection_id: collectionId,
          path: main.path,
          original_name: path.basename(main.path),
          mime_type: this.getMimeType(main.path),
          size: 1, // Placeholder: image-sync fetches the file
          alt_text: null,
          copyright: null,
          display_order: displayOrder,
        });
        this.registerEntity(`${itineraryBackwardCompat}:main`, main.path.toLowerCase(), 'image');
        result.imported++;
        this.showProgress();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        result.errors.push(`${itineraryBackwardCompat} main picture: ${message}`);
        this.logError(`Itinerary main picture ${itineraryBackwardCompat}`, message);
        this.showError();
      }
    }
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
