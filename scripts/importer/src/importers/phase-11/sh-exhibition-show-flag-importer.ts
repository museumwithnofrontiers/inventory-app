/**
 * Sharing History Exhibition Show-Flag Importer
 *
 * Sets `collections.draft` from the legacy `sh_exhibitions.show` publication
 * flag (`n`, hidden, is a draft) on every SH exhibition collection, as
 * Mwnf3ExhibitionTranslationImporter does for mwnf3 exhibitions (M17 A1,
 * #2742). The Sharing History exporter ships a draft exhibition's titles and
 * placements as unpublished (`published: false`): legacy exhibition 2
 * "Political Context" is hidden while its timeline stays public.
 *
 * The rest of legacy's list metadata (`project_id`, `new_status`) is not
 * kept: no legacy client reads `new_status` (only office4 writes it), and a
 * site's list is its own configuration (pass 6, S3).
 *
 * Standalone (`--only sh-exhibition-show-flag`) and idempotent.
 *
 * Dependencies:
 * - ShExhibitionImporter (exhibition collections must exist)
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';

const SH_SCHEMA = 'mwnf3_sharing_history';

interface ShLegacyExhibitionFlagRow {
  exhibition_id: number;
  project_id: string;
  show: string | null;
  new_status: string | null;
}

export class ShExhibitionShowFlagImporter extends BaseImporter {
  getName(): string {
    return 'ShExhibitionShowFlagImporter';
  }

  private async exhibitions(): Promise<ShLegacyExhibitionFlagRow[]> {
    return this.context.legacyDb.query<ShLegacyExhibitionFlagRow>(
      `SELECT exhibition_id, project_id, \`show\`, new_status
       FROM ${SH_SCHEMA}.sh_exhibitions
       ORDER BY project_id, exhibition_id`
    );
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Setting the SH exhibitions draft from their legacy show flag...');
      const exhibitions = await this.exhibitions();
      this.logInfo(`Found ${exhibitions.length} SH exhibitions`);

      for (const legacy of exhibitions) {
        const collectionBackwardCompat = `${SH_SCHEMA}:sh_exhibitions:${legacy.exhibition_id}`;
        try {
          const collectionId = await this.getEntityUuidAsync(collectionBackwardCompat, 'collection');
          if (!collectionId) {
            this.logWarning(
              `SH exhibition collection not found (${collectionBackwardCompat}), skipping — run ShExhibitionImporter first`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }
          if (legacy.show !== 'y' && legacy.show !== 'n') {
            result.skipped++;
            this.showSkipped();
            continue;
          }
          if (!this.isDryRun && !this.isSampleOnlyMode) {
            await this.context.strategy.setCollectionFlags(collectionId, { draft: legacy.show === 'n' });
          }
          result.imported++;
          this.showProgress();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          result.errors.push(`SH exhibition ${legacy.exhibition_id}: ${message}`);
          this.logError(`SH exhibition ${legacy.exhibition_id}`, message);
          this.showError();
        }
      }

      this.showSummary(result.imported, result.skipped, result.errors.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(`Failed to set the SH exhibitions draft: ${message}`);
      this.logError('ShExhibitionShowFlagImporter', message);
      this.showError();
    }

    result.success = result.errors.length === 0;
    return result;
  }

}
