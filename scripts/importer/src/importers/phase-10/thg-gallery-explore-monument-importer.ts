/**
 * THG Gallery Explore Monument Importer
 *
 * Imports thg_gallery_explore_monuments entries, linking Explore monuments to THG gallery collections.
 *
 * Legacy schema:
 * - mwnf3_thematic_gallery.thg_gallery_explore_monuments (gallery_id, item_id)
 *   - item_id references explore.items.id (numeric ID in legacy Explore database)
 *
 * New schema:
 * - collection_item pivot (collection_id, item_id) via attachItemsToCollection
 *
 * Item backward_compatibility format: mwnf3_explore:monument:{explore_item_id}
 *
 * Explore monuments are frequently references to a monument that already exists
 * elsewhere (Virtual Museum, Travels, Sharing History) rather than native records.
 * When a monument carries more than one such reference the resolver reports every
 * candidate, and this importer attaches each record legacy shows: every one but a
 * Travels record beside a Virtual Museum / Sharing History one (membershipTargets,
 * pass 10 I1). Explore's own locations and thematic cycles keep every record.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import {
  ExploreMonumentResolver,
  membershipTargets,
} from '../phase-06/explore-monument-resolver.js';

/**
 * Legacy thg_gallery_explore_monuments structure
 */
interface LegacyThgGalleryExploreMonument {
  gallery_id: number;
  item_id: number; // explore.items.id
}

export class ThgGalleryExploreMonumentImporter extends BaseImporter {
  private monumentResolver!: ExploreMonumentResolver;

  getName(): string {
    return 'ThgGalleryExploreMonumentImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Importing THG gallery -> Explore monument associations...');
      this.monumentResolver = new ExploreMonumentResolver({
        legacyDb: this.context.legacyDb,
        tracker: this.context.tracker,
        getEntityUuid: (backwardCompatibility, entityType) =>
          this.getEntityUuidAsync(backwardCompatibility, entityType),
      });

      // Query thg_gallery_explore_monuments entries from legacy database
      let galleryMonuments: LegacyThgGalleryExploreMonument[];
      try {
        galleryMonuments = await this.context.legacyDb.query<LegacyThgGalleryExploreMonument>(
          `SELECT gallery_id, item_id
           FROM mwnf3_thematic_gallery.thg_gallery_explore_monuments
           ORDER BY gallery_id, item_id`
        );
      } catch (queryError) {
        const message = queryError instanceof Error ? queryError.message : String(queryError);
        if (message.includes("doesn't exist") || message.includes('Unknown column')) {
          this.logInfo(
            `⚠️ Skipping: Legacy thg_gallery_explore_monuments table not available (${message})`
          );
          result.warnings = result.warnings || [];
          result.warnings.push(
            `Legacy thg_gallery_explore_monuments table not available: ${message}`
          );
          return result;
        }
        throw queryError;
      }

      this.logInfo(
        `Found ${galleryMonuments.length} gallery-Explore monument associations to process`
      );

      // Group items by collection for efficient batch attachment
      const collectionItems: Map<string, string[]> = new Map();
      let skippedNoItem = 0;
      let skippedNoCollection = 0;

      for (const legacy of galleryMonuments) {
        try {
          // Build backward_compatibility for the Explore monument
          // Format matches Phase 6 Explore monument importer: mwnf3_explore:monument:{item_id}
          const monumentResolution = await this.monumentResolver.resolve(legacy.item_id);

          // An Explore monument that carries several cross-references — typically
          // a monument duplicated between the Virtual Museum and Travels — resolves
          // to more than one source item. The gallery gets the records legacy
          // shows: the Virtual Museum / Sharing History one, not the Travels one
          // beside it (I1).
          const resolvedItems = membershipTargets(monumentResolution);

          if (resolvedItems.length === 0) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id}: ${monumentResolution.message ?? `Explore monument mwnf3_explore:monument:${legacy.item_id} did not resolve to an item`}`
            );
            skippedNoItem++;
            continue;
          }

          // Get the collection ID for this gallery (Phase 10 internal)
          const galleryBackwardCompat = `mwnf3_thematic_gallery:thg_gallery:${legacy.gallery_id}`;
          const collectionId = await this.getEntityUuidAsync(galleryBackwardCompat, 'collection');
          if (!collectionId) {
            result.warnings = result.warnings || [];
            result.warnings.push(
              `Gallery ${legacy.gallery_id}: Collection not found (${galleryBackwardCompat})`
            );
            skippedNoCollection++;
            continue;
          }

          // Add to collection batch
          if (!collectionItems.has(collectionId)) {
            collectionItems.set(collectionId, []);
          }
          const items = collectionItems.get(collectionId)!;
          for (const resolved of resolvedItems) {
            if (!items.includes(resolved.itemId)) {
              items.push(resolved.itemId);
            }

            // Collect sample
            this.collectSample(
              'thg_gallery_explore_monument',
              {
                ...legacy,
                resolved_item_backward_compat: resolved.itemBackwardCompatibility,
              } as unknown as Record<string, unknown>,
              'success'
            );
          }

          result.imported++;
          this.showProgress();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          result.errors.push(
            `Gallery ${legacy.gallery_id} Explore monument ${legacy.item_id}: ${message}`
          );
          this.logError(`Gallery ${legacy.gallery_id} Explore monument`, message);
          this.showError();
        }
      }

      // Log skipped statistics
      if (skippedNoItem > 0) {
        this.logInfo(`Skipped ${skippedNoItem} Explore monuments not found in tracker/database`);
      }
      if (skippedNoCollection > 0) {
        this.logInfo(`Skipped ${skippedNoCollection} Explore monuments with missing collection`);
      }

      // Batch attach items to collections
      if (!this.isDryRun && !this.isSampleOnlyMode) {
        this.logInfo(`Attaching Explore monuments to ${collectionItems.size} collections...`);
        for (const [collectionId, itemIds] of collectionItems) {
          try {
            await this.context.strategy.attachItemsToCollection(collectionId, itemIds);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            result.errors.push(`Failed to attach items to collection ${collectionId}: ${message}`);
            this.logError(`Collection ${collectionId}`, message);
          }
        }
      }

      this.showSummary(
        result.imported,
        result.skipped + skippedNoItem + skippedNoCollection,
        result.errors.length
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.success = false;
      result.errors.push(message);
      this.logError('ThgGalleryExploreMonumentImporter', message);
    }

    return result;
  }
}
