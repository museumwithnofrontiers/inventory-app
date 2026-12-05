/**
 * THG Gallery Cover Item Importer (pass 6, D1)
 *
 * Sets each gallery's and exhibition's `cover_item_id` to its banner item.
 *
 * Legacy schema:
 * - mwnf3_thematic_gallery.thg_gallery.banner_item: the object or monument the
 *   banner picture shows, as a composite key `{db}#{type}#{a;b;c[;d]}`, e.g.
 *   `mwnf#obj#EPM;at;Mus22;51` or `sh#obj#AWE;uk;107`. The legacy client's
 *   banner (`BannerComponent.vue`) captions the banner picture "Detail from"
 *   that record, with its partner and place.
 *
 * New schema:
 * - collections.cover_item_id: the item the collection's cover shows.
 *
 * The key is turned into the item's backward_compatibility (the importer's own
 * key for objects and monuments) and resolved once, here. A banner item that
 * doesn't resolve is reported and the collection keeps no cover. The banner
 * picture file itself (`banner_image`) is site chrome, not inventory data.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';

interface LegacyGalleryBanner {
  gallery_id: number;
  banner_item: string | null;
}

/**
 * The backward_compatibility of the item a legacy banner key names, or null
 * for a key of another shape. mwnf3 keys carry the holding partner; Sharing
 * History keys do not, and are lowercase (formatShBackwardCompatibility).
 */
export function bannerItemBackwardCompatibility(reference: string | null): string | null {
  if (!reference) return null;
  const parts = reference.split('#');
  if (parts.length !== 3) return null;
  const [database, kind, rawKey] = parts as [string, string, string];
  const key = rawKey.split(';').map((segment) => segment.trim());
  if (key.some((segment) => segment === '')) return null;
  if (database === 'mwnf' && key.length === 4) {
    const table = kind === 'obj' ? 'objects' : kind === 'mon' ? 'monuments' : null;
    return table ? `mwnf3:${table}:${key.join(':')}` : null;
  }
  if (database === 'sh' && key.length === 3) {
    const table = kind === 'obj' ? 'sh_objects' : kind === 'mon' ? 'sh_monuments' : null;
    return table ? `mwnf3_sharing_history:${table}:${key.join(':').toLowerCase()}` : null;
  }
  return null;
}

export class ThgGalleryCoverItemImporter extends BaseImporter {
  getName(): string {
    return 'ThgGalleryCoverItemImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      this.logInfo("Setting each gallery's cover item from its banner item...");
      const rows = await this.context.legacyDb.query<LegacyGalleryBanner>(
        `SELECT gallery_id, banner_item
         FROM mwnf3_thematic_gallery.thg_gallery
         WHERE banner_item IS NOT NULL AND banner_item <> ''
         ORDER BY gallery_id`
      );
      for (const row of rows) {
        const collectionKey = `mwnf3_thematic_gallery:thg_gallery:${row.gallery_id}`;
        const collectionId = await this.getEntityUuidAsync(collectionKey, 'collection');
        if (!collectionId) {
          result.skipped++;
          this.showSkipped();
          continue;
        }
        const itemKey = bannerItemBackwardCompatibility(row.banner_item);
        const itemId = itemKey ? await this.getEntityUuidAsync(itemKey, 'item') : null;
        if (!itemId) {
          this.logWarning(
            `Gallery ${row.gallery_id}: banner item ${row.banner_item} does not resolve to an item, no cover`
          );
          result.warnings = [
            ...(result.warnings ?? []),
            `Gallery ${row.gallery_id}: banner item ${row.banner_item} not found`,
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
      this.logError('ThgGalleryCoverItemImporter', message);
    }
    return result;
  }
}
