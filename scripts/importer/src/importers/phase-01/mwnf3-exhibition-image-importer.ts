/**
 * MWNF3 Exhibition Image Importer
 *
 * Imports the portal image an mwnf3 exhibition row names (`portal_image`, the
 * picture legacy's portals showed for the exhibition) as one image of the
 * exhibition collection, tagged `portal image` (image-type), as the Sharing
 * History exhibitions' portal images are (ShExhibitionImageImporter).
 *
 * Legacy schema (mwnf3):
 * - exhibitions (exhibition_id, portal_image)
 *
 * New schema:
 * - collection_images (collection_id, path, original_name, mime_type, size, display_order, extra)
 * - collection_image_tag, with `image-type` tags
 *
 * The files are copied later by image-sync (size 1 marks a row to sync).
 *
 * Dependencies:
 * - Mwnf3ExhibitionImporter (creates the exhibition collections, mwnf3:exhibitions:{id})
 */

import path from 'path';
import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import { TagHelper } from '../../helpers/tag-helper.js';

const IMAGE_TYPE_TAG_CATEGORY = 'image-type';
const PORTAL_IMAGE_TAG = 'portal image';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

interface Mwnf3ExhibitionImageRow {
  exhibition_id: number;
  portal_image: string | null;
}

/** The portal image an exhibition row names, trimmed; null when it names none. */
export function portalImagePath(row: Pick<Mwnf3ExhibitionImageRow, 'portal_image'>): string | null {
  return row.portal_image?.trim() || null;
}

export class Mwnf3ExhibitionImageImporter extends BaseImporter {
  private tagHelper: TagHelper | null = null;

  getName(): string {
    return 'Mwnf3ExhibitionImageImporter';
  }

  private getTagHelper(): TagHelper {
    this.tagHelper ??= new TagHelper(
      this.context.strategy,
      this.context.tracker,
      this.context.logger
    );
    return this.tagHelper;
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Importing mwnf3 exhibition portal images...');

      const rows = await this.context.legacyDb.query<Mwnf3ExhibitionImageRow>(
        `SELECT exhibition_id, portal_image
         FROM mwnf3.exhibitions
         ORDER BY exhibition_id`
      );
      const defaultLanguageId = await this.getDefaultLanguageIdAsync();
      let tagId: string | null | undefined;

      for (const row of rows) {
        const imagePath = portalImagePath(row);
        if (!imagePath) continue;

        const collectionBackwardCompat = `mwnf3:exhibitions:${row.exhibition_id}`;
        const collectionId = await this.getEntityUuidAsync(collectionBackwardCompat, 'collection');
        if (!collectionId) {
          result.warnings = result.warnings || [];
          result.warnings.push(
            `Exhibition ${row.exhibition_id}: Collection not found (${collectionBackwardCompat}), portal image skipped`
          );
          result.skipped++;
          this.showSkipped();
          continue;
        }

        try {
          // collection_images has no backward_compatibility column: identity is (owner, legacy path).
          if (await this.imageExistsAsync('collection_images', collectionId, imagePath)) {
            result.skipped++;
            this.showSkipped();
            continue;
          }

          if (this.isDryRun || this.isSampleOnlyMode) {
            this.logInfo(
              `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would import exhibition ${row.exhibition_id} portal image: ${imagePath}`
            );
            result.imported++;
            this.showProgress();
            continue;
          }

          const imageId = await this.context.strategy.writeCollectionImage({
            collection_id: collectionId,
            path: imagePath,
            original_name: path.basename(imagePath),
            mime_type: MIME_TYPES[path.extname(imagePath).toLowerCase()] ?? 'image/jpeg',
            size: 1,
            alt_text: null,
            display_order: 0,
            extra: null,
          });

          if (tagId === undefined) {
            tagId = await this.getTagHelper().findOrCreate(
              PORTAL_IMAGE_TAG,
              IMAGE_TYPE_TAG_CATEGORY,
              defaultLanguageId
            );
          }
          if (tagId) {
            await this.getTagHelper().attachToCollectionImage(imageId, [tagId]);
          } else {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `${IMAGE_TYPE_TAG_CATEGORY}:${PORTAL_IMAGE_TAG} tag could not be resolved`
            );
          }

          result.imported++;
          this.showProgress();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          result.errors.push(
            `Exhibition ${row.exhibition_id} portal image ${imagePath}: ${message}`
          );
          this.logError(`Exhibition ${row.exhibition_id} portal image ${imagePath}`, message);
          this.showError();
        }
      }

      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.success = false;
      result.errors.push(message);
      this.logError('Mwnf3ExhibitionImageImporter', message);
    }

    result.success = result.success && result.errors.length === 0;
    return result;
  }
}
