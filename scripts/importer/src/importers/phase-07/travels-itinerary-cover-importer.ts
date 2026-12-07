/**
 * Travels Itinerary Cover Importer (pass 8, D5; M4, C6)
 *
 * Sets each itinerary's cover from its legacy main picture: `cover_item_id`
 * when the main picture is one of its monument pictures, `cover_image_id` when
 * it is one of its locations' pictures.
 *
 * Legacy schema:
 * - mwnf3_travels.tr_itineraries.path: the itinerary's main picture, the one
 *   legacy's itinerary list shows; repeated on the language rows.
 * - mwnf3_travels.tr_monuments_pictures.path: the files of the itinerary's
 *   monument pictures. Most main pictures are one of them.
 * - mwnf3_travels.tr_locations_pictures.path: the files of the itinerary's
 *   location pictures. Five main pictures are one of them (IAM es X, pt X,
 *   tn IX, X, XI).
 *
 * New schema:
 * - collections.cover_item_id: the item the collection's cover shows, here the
 *   picture item TravelsMonumentPictureImporter made for that file.
 * - collections.cover_image_id: the collection image the collection's cover
 *   shows, here the location's image TravelsLocationPictureImporter made for
 *   that file (location pictures are collection images, not items).
 *
 * TravelsItineraryPictureImporter leaves these main pictures out of the
 * itinerary's images (utils/travels-itinerary-cover.ts), so the gallery shows
 * the picture once, under its monument or its location, as legacy does. A main
 * picture that is neither stays an image of the itinerary.
 *
 * Dependencies:
 * - TravelsItineraryImporter, TravelsMonumentPictureImporter,
 *   TravelsLocationPictureImporter
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import {
  LOCATION_PICTURES_SQL,
  MAIN_PICTURES_SQL,
  MONUMENT_PICTURES_SQL,
  itineraryCovers,
  itineraryLocationCovers,
  locationBackwardCompatibility,
  monumentPictureBackwardCompatibility,
  type LocationPictureRow,
  type MainPictureRow,
  type MonumentPictureRow,
} from '../../utils/travels-itinerary-cover.js';
import { withMappedLocationId, withMappedLocationNumber } from '../../utils/travels-key-fixes.js';

export class TravelsItineraryCoverImporter extends BaseImporter {
  getName(): string {
    return 'TravelsItineraryCoverImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      this.logInfo("Setting each itinerary's cover from its main picture...");
      const mains = await this.context.legacyDb.query<MainPictureRow>(MAIN_PICTURES_SQL);
      const covers = itineraryCovers(
        mains,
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
          this.skipCover(result, itineraryKey, !collectionId ? itineraryKey : pictureKey);
          continue;
        }
        if (!this.isDryRun && !this.isSampleOnlyMode) {
          await this.context.strategy.setCollectionCoverItem(collectionId, itemId);
        }
        result.imported++;
        this.showProgress();
      }

      const locationCovers = itineraryLocationCovers(
        mains,
        (await this.context.legacyDb.query<LocationPictureRow>(LOCATION_PICTURES_SQL)).map(
          withMappedLocationNumber
        ),
        covers
      );
      this.logInfo(`Found ${locationCovers.size} main pictures that are location pictures`);
      for (const [itineraryKey, cover] of locationCovers) {
        const collectionId = await this.getEntityUuidAsync(itineraryKey, 'collection');
        const locationKey = locationBackwardCompatibility(cover.picture);
        const locationId = await this.getEntityUuidAsync(locationKey, 'collection');
        const imageId = locationId
          ? await this.context.strategy.imageExists(
              'collection_images',
              locationId,
              cover.picture.path
            )
          : null;
        if (!collectionId || !imageId) {
          const missing = !collectionId
            ? itineraryKey
            : `${locationKey} picture ${cover.picture.path}`;
          this.skipCover(result, itineraryKey, missing);
          continue;
        }
        if (!this.isDryRun && !this.isSampleOnlyMode) {
          await this.context.strategy.setCollectionCoverImage(collectionId, imageId);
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

  private skipCover(result: ImportResult, itineraryKey: string, missing: string): void {
    this.logWarning(`${itineraryKey}: ${missing} not found, no cover`);
    result.warnings = [
      ...(result.warnings ?? []),
      `${itineraryKey}: ${missing} not found, no cover`,
    ];
    result.skipped++;
    this.showSkipped();
  }
}
