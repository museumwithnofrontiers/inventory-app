/**
 * Travels Itinerary Cover Importer (pass 8, D5)
 *
 * Sets each itinerary's `cover_item_id` to the monument picture its legacy
 * main picture is.
 *
 * Legacy schema:
 * - mwnf3_travels.tr_itineraries.path: the itinerary's main picture, the one
 *   legacy's itinerary list shows; repeated on the language rows.
 * - mwnf3_travels.tr_monuments_pictures.path: the files of the itinerary's
 *   monument pictures. Most main pictures are one of them.
 *
 * New schema:
 * - collections.cover_item_id: the item the collection's cover shows, here the
 *   picture item TravelsMonumentPictureImporter made for that file.
 *
 * TravelsItineraryPictureImporter leaves these main pictures out of the
 * itinerary's images (utils/travels-itinerary-cover.ts), so the gallery shows
 * the picture once, under its monument, as legacy does. A main picture that is
 * no monument picture of its itinerary stays an image of the itinerary.
 *
 * Dependencies:
 * - TravelsItineraryImporter, TravelsMonumentPictureImporter
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import {
  MAIN_PICTURES_SQL,
  MONUMENT_PICTURES_SQL,
  itineraryCovers,
  monumentPictureBackwardCompatibility,
  type MainPictureRow,
  type MonumentPictureRow,
} from '../../utils/travels-itinerary-cover.js';
import { withMappedLocationId } from '../../utils/travels-key-fixes.js';

export class TravelsItineraryCoverImporter extends BaseImporter {
  getName(): string {
    return 'TravelsItineraryCoverImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      this.logInfo("Setting each itinerary's cover item from its main picture...");
      const covers = itineraryCovers(
        await this.context.legacyDb.query<MainPictureRow>(MAIN_PICTURES_SQL),
        (await this.context.legacyDb.query<MonumentPictureRow>(MONUMENT_PICTURES_SQL)).map(
          withMappedLocationId
        )
      );
      this.logInfo(`Found ${covers.size} main pictures that are monument pictures`);
      for (const [itineraryKey, cover] of covers) {
        const collectionId = await this.getEntityUuidAsync(itineraryKey, 'collection');
        const pictureKey = monumentPictureBackwardCompatibility(cover.picture);
        const itemId = await this.getEntityUuidAsync(pictureKey, 'item');
        if (!collectionId || !itemId) {
          const missing = !collectionId ? itineraryKey : pictureKey;
          this.logWarning(`${itineraryKey}: ${missing} not found, no cover`);
          result.warnings = [
            ...(result.warnings ?? []),
            `${itineraryKey}: ${missing} not found, no cover`,
          ];
          result.skipped++;
          this.showSkipped();
          continue;
        }
        if (!this.isDryRun && !this.isSampleOnlyMode) {
          await this.context.strategy.setCollectionCoverItem(collectionId, itemId);
        }
        result.imported++;
        this.showProgress();
      }
      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.success = false;
      result.errors.push(message);
      this.logError('TravelsItineraryCoverImporter', message);
    }
    return result;
  }
}
