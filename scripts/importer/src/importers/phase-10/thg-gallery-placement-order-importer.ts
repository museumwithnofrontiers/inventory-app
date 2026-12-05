/**
 * THG Gallery Placement Order Importer (pass 6, ORD)
 *
 * Gives every placement of a thematic gallery its Display order: legacy's own
 * order of the gallery's records.
 *
 * Legacy listed a gallery through dxa-api (`mwnf3/Objects.blade.php` and its
 * siblings): `ORDER BY startDate, countryName, partnerName`, and among records
 * of one date, country and partner, MySQL's own order — the records table's
 * primary key (`mwnf3.objects`: project_id, country, museum_id, number;
 * `mwnf3.monuments`: project_id, country, institution_id, number;
 * `mwnf3_sharing_history.sh_objects` / `sh_monuments`: project_id, country,
 * number). That key is what the item's backward_compatibility carries, segment
 * by segment, so the rank is taken from it here, once, at import: the
 * inventory keeps the order as the placement's display_order, and no exporter
 * or site reads the legacy key for it.
 *
 * The rank runs over every object and monument placed in the gallery, whichever
 * importer placed it (link tables, native project). Records of two sources never
 * share a date, country and partner in a gallery, so the order between sources
 * changes nothing on the site; it is by key too, for a stable result.
 *
 * Runs after the gallery placement importers. Re-running it recomputes the
 * order, including over an order an editor set: it is a development tool.
 *
 * Scope: collections of type 'gallery' under the galleries root. Exhibitions
 * order their items through their themes.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import { compareGeneralCi } from '../../utils/legacy-collation.js';

const GALLERIES_ROOT = 'mwnf3_thematic_gallery:galleries_root';

/**
 * Two legacy keys in MySQL's primary-key order: segment by segment, a number
 * as a number (`number` is an INT column), text compared as `utf8mb3_general_ci` does (by
 * capital letters). A record without a key comes last.
 */
export function legacyRecordOrder(a: string | null, b: string | null): number {
  if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1);
  const left = a.split(':');
  const right = b.split(':');
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i] ?? '';
    const y = right[i] ?? '';
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y) && Number(x) !== Number(y)) return Number(x) - Number(y);
    const byText = compareGeneralCi(x, y);
    if (byText !== 0) return byText;
  }
  return 0;
}

export class ThgGalleryPlacementOrderImporter extends BaseImporter {
  getName(): string {
    return 'ThgGalleryPlacementOrderImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      this.logInfo("Ordering each gallery's placements in legacy's record order...");
      const rootId = await this.getEntityUuidAsync(GALLERIES_ROOT, 'collection');
      if (!rootId) {
        result.warnings = [
          ...(result.warnings ?? []),
          `Galleries root not found (${GALLERIES_ROOT})`,
        ];
        return result;
      }
      const galleryIds = await this.context.strategy.findChildCollectionIds(rootId, 'gallery');
      for (const galleryId of galleryIds) {
        const placements = await this.context.strategy.findCollectionItemKeys(galleryId);
        const ranked = [...placements].sort(
          (a, b) =>
            legacyRecordOrder(a.backward_compatibility, b.backward_compatibility) ||
            (a.item_id < b.item_id ? -1 : a.item_id > b.item_id ? 1 : 0)
        );
        if (!this.isDryRun && !this.isSampleOnlyMode) {
          let order = 1;
          for (const placement of ranked) {
            await this.context.strategy.setCollectionItemDisplayOrder(
              galleryId,
              placement.item_id,
              order++
            );
          }
        }
        result.imported += ranked.length;
        this.showProgress();
      }
      this.logInfo(`Ordered ${result.imported} placements in ${galleryIds.length} galleries`);
      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.success = false;
      result.errors.push(message);
      this.logError('ThgGalleryPlacementOrderImporter', message);
    }
    return result;
  }
}
