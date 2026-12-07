/**
 * Explore Monument Importer
 *
 * Creates Item records for each monument from the Explore database.
 * Monuments are placed in their respective location collections.
 *
 * Legacy schema:
 * - mwnf3_explore.exploremonument (monumentId, locationId, title, geoCoordinates, zoom, special_monument, related_monument)
 *
 * New schema:
 * - items (id, internal_name, backward_compatibility, latitude, longitude, map_zoom, ...)
 * - collection_item (collection_id, item_id) - linking items to location collections
 *
 * Mapping:
 * - monumentId → backward_compatibility (mwnf3_explore:monument:{monumentId})
 * - exploremonumentext.name → internal_name (default language first, then first named translation)
 * - geoCoordinates → latitude, longitude
 * - zoom → map_zoom
 * - exploremonumentext.period_from / period_to → start_date / end_date, as
 *   written, natively created monuments only (M16 G2 #2697)
 * - locationId → collection link (via collection_item pivot): the record(s) it
 *   resolves to, a complex's own item alone; a stop of a whole becomes the
 *   whole's child (explore-complexes.ts)
 * - locations.countryId → country_id (natively created monuments only — the
 *   `referenced` and `resolvedCandidates` paths reuse an existing BAR/Travels/
 *   Sharing-History item whose country is authoritative, #1593)
 *
 * Dependencies:
 * - ExploreContextImporter
 * - ExploreLocationImporter (parent location collections must exist)
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import { EXPLORE_PROJECT_KEY } from './explore-project-importer.js';
import {
  transformExploreMonument,
  type ExploreLegacyMonument,
  type ExploreMonumentNameTranslation,
  type ExploreMonumentPeriodRow,
} from '../../domain/transformers/explore-monument-transformer.js';
import {
  ExploreMonumentResolver,
  type ExploreMonumentResolution,
} from './explore-monument-resolver.js';

export class ExploreMonumentImporter extends BaseImporter {
  private exploreProjectIdCache: string | null = null;

  /** The Explore project (ExploreProjectImporter), the project of every record this importer writes. */
  private async exploreProjectId(): Promise<string> {
    if (this.exploreProjectIdCache) return this.exploreProjectIdCache;
    const id = await this.getEntityUuidAsync(EXPLORE_PROJECT_KEY, 'project');
    if (!id) throw new Error(`Explore project not found (${EXPLORE_PROJECT_KEY}). Run ExploreProjectImporter first.`);
    this.exploreProjectIdCache = id;
    return id;
  }

  private exploreContextId: string | null = null;
  private locationCollectionCache: Map<number, string | null> = new Map();
  private monumentResolver!: ExploreMonumentResolver;

  getName(): string {
    return 'ExploreMonumentImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Looking up Explore context...');

      // Get the Explore context ID
      const exploreContextBackwardCompat = 'mwnf3_explore:context';
      this.exploreContextId = await this.getEntityUuidAsync(
        exploreContextBackwardCompat,
        'context'
      );

      if (!this.exploreContextId) {
        throw new Error(
          `Explore context not found (${exploreContextBackwardCompat}). Run ExploreContextImporter first.`
        );
      }

      this.logInfo(`Found Explore context: ${this.exploreContextId}`);
      this.logInfo('Importing Explore monuments...');
      const defaultLanguageId = await this.getDefaultLanguageIdAsync();
      this.monumentResolver = new ExploreMonumentResolver({
        legacyDb: this.context.legacyDb,
        tracker: this.context.tracker,
        getEntityUuid: (backwardCompatibility, entityType) =>
          this.getEntityUuidAsync(backwardCompatibility, entityType),
      });

      // Query monuments from legacy database
      // The country is joined in from the monument's location: legacy stores
      // none on the monument row and derives it at query time through exactly
      // this hop. LEFT JOIN — a monument with no location keeps a null
      // country rather than dropping out of the import (#1593).
      const monuments = await this.context.legacyDb.query<ExploreLegacyMonument>(
        `SELECT m.monumentId, m.locationId, m.title, m.geoCoordinates, m.zoom,
                m.special_monument, m.related_monument, l.countryId
         FROM mwnf3_explore.exploremonument m
         LEFT JOIN mwnf3_explore.locations l ON l.locationId = m.locationId
         ORDER BY m.locationId, m.monumentId`
      );

      const monumentTranslations = await this.context.legacyDb.query<
        ExploreMonumentNameTranslation & { monumentId: number }
      >(
        `SELECT monumentId, langId, name
         FROM mwnf3_explore.exploremonumentext
         WHERE name IS NOT NULL AND name != ''
         ORDER BY monumentId, langId`
      );

      const translationsByMonumentId = new Map<number, ExploreMonumentNameTranslation[]>();
      for (const translation of monumentTranslations) {
        const existingTranslations = translationsByMonumentId.get(translation.monumentId);
        if (existingTranslations) {
          existingTranslations.push({
            langId: translation.langId,
            name: translation.name,
          });
          continue;
        }

        translationsByMonumentId.set(translation.monumentId, [
          {
            langId: translation.langId,
            name: translation.name,
          },
        ]);
      }

      const periodsByMonumentId = await this.loadPeriods();

      this.logInfo(`Found ${monuments.length} monuments to import`);

      for (const legacy of monuments) {
        try {
          const backwardCompat = `mwnf3_explore:monument:${legacy.monumentId}`;
          const resolution = await this.monumentResolver.resolve(legacy.monumentId);
          if (resolution.mode === 'missing-target') {
            throw new Error(resolution.message ?? `Unable to resolve ${backwardCompat}`);
          }

          if (resolution.mode === 'native' && resolution.itemId) {
            // Already imported: it still has to be in its location.
            const existingLocation = legacy.locationId
              ? await this.getLocationCollectionId(legacy.locationId)
              : null;
            if (existingLocation && !this.isDryRun && !this.isSampleOnlyMode) {
              await this.writeLocationLink(existingLocation, resolution.itemId);
            }
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // Collect sample
          this.collectSample(
            'explore_monument',
            legacy as unknown as Record<string, unknown>,
            'success'
          );

          const collectionId = legacy.locationId
            ? await this.getLocationCollectionId(legacy.locationId)
            : null;

          // Its period years belong to the item created here: one that
          // resolves onto another record keeps that record's years (none does
          // today), reported.
          if (
            (resolution.mode === 'resolvedCandidates' || resolution.mode === 'referenced') &&
            !resolution.complex &&
            periodsByMonumentId.has(legacy.monumentId)
          ) {
            this.logWarning(
              `Explore monument ${backwardCompat} resolves onto another record; its period_from/period_to are not written there`
            );
          }

          // A monument that resolves onto another record takes that record's
          // name: legacy lists one with no name rows of its own (1682) under
          // its Sharing History record's pictures. Only a monument created
          // here needs a name of its own (below).
          if (resolution.mode === 'resolvedCandidates') {
            this.logInfo(
              resolution.message ??
                `Explore monument ${backwardCompat} resolves to multiple source items`
            );
            if (resolution.complex) {
              await this.importComplex(
                legacy,
                resolution.complex,
                collectionId,
                translationsByMonumentId.get(legacy.monumentId),
                defaultLanguageId,
                periodsByMonumentId.get(legacy.monumentId) ?? []
              );
            }
            // A complex's own key names its own item (importComplex), placed
            // alone: its parts are its children, not monuments of the location.
            for (const candidate of resolution.complex ? [] : (resolution.resolvedCandidates ?? [])) {
              this.context.tracker.set(backwardCompat, candidate.itemId, 'item');
              if (!this.isDryRun && !this.isSampleOnlyMode && collectionId) {
                await this.writeLocationLink(collectionId, candidate.itemId);
              }
            }
            result.imported++;
            this.showProgress();
            continue;
          }

          if (resolution.mode === 'referenced') {
            if (!resolution.itemId || !resolution.itemBackwardCompatibility) {
              throw new Error(`Referenced monument ${backwardCompat} did not resolve to a target item`);
            }

            this.context.tracker.set(backwardCompat, resolution.itemId, 'item');

            if (this.isDryRun || this.isSampleOnlyMode) {
              this.logInfo(
                `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would reuse source item ${resolution.itemBackwardCompatibility} for ${backwardCompat}`
              );
              this.registerEntity(resolution.itemId, backwardCompat, 'item');
            } else {
              if (collectionId) await this.writeLocationLink(collectionId, resolution.itemId);
              if (resolution.stop) await this.importStop(backwardCompat, resolution);
            }

            result.imported++;
            this.showProgress();
            continue;
          }

          const translations = translationsByMonumentId.get(legacy.monumentId);
          if (!translations) {
            throw new Error(
              `Explore monument ${backwardCompat} missing translation rows required for internal_name selection`
            );
          }

          const transformed = transformExploreMonument(
            legacy,
            translations,
            defaultLanguageId,
            periodsByMonumentId.get(legacy.monumentId) ?? []
          );
          for (const w of transformed.warnings) {
            this.logWarning(w);
          }

          if (this.isDryRun || this.isSampleOnlyMode) {
            this.logInfo(
              `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would create item: ${transformed.data.internal_name} (${backwardCompat})`
            );
            this.registerEntity('', backwardCompat, 'item');
            result.imported++;
            this.showProgress();
            continue;
          }

          // Write item using strategy
          const itemId = await this.context.strategy.writeItem({
            ...transformed.data,
            collection_id: null,
            partner_id: null,
            project_id: await this.exploreProjectId(),
          });

          this.registerEntity(itemId, backwardCompat, 'item');

          // Link item to location collection if available
          if (collectionId) {
            await this.writeLocationLink(collectionId, itemId);
          }

          result.imported++;
          this.showProgress();
        } catch (error) {
          result.success = false;
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(`Error importing monument ${legacy.monumentId}: ${errorMessage}`);
          this.logError('ExploreMonumentImporter', errorMessage, { monumentId: legacy.monumentId });
          this.showError();
        }
      }
    } catch (error) {
      result.success = false;
      const errorMessage = error instanceof Error ? error.message : String(error);
      result.errors.push(`Error in monument import: ${errorMessage}`);
      this.logError('ExploreMonumentImporter', errorMessage);
      this.showError();
    }

    return result;
  }

  /**
   * A complex (explore-complexes.ts, pass 10 M2): its own record becomes a
   * monument item, from legacy Explore's monument as written (name, position,
   * period, country by its location), placed in its location like a native
   * monument; its parts become that item's children, in order. A part that
   * already has a parent keeps it, reported. A rerun finds the item and
   * changes nothing.
   */
  private async importComplex(
    legacy: ExploreLegacyMonument,
    complex: NonNullable<ExploreMonumentResolution['complex']>,
    collectionId: string | null,
    translations: ExploreMonumentNameTranslation[] | undefined,
    defaultLanguageId: string,
    periods: ExploreMonumentPeriodRow[]
  ): Promise<void> {
    const backwardCompat = `mwnf3_explore:monument:${legacy.monumentId}`;
    this.logInfo(
      `Explore monument ${backwardCompat} is a complex of ${complex.parts.length} part(s): its own record becomes their parent`
    );
    if (this.isDryRun || this.isSampleOnlyMode) {
      this.registerEntity(complex.itemId ?? '', backwardCompat, 'item');
      return;
    }

    let itemId = complex.itemId;
    if (!itemId) {
      if (!translations) {
        throw new Error(
          `Explore complex ${backwardCompat} missing translation rows required for internal_name selection`
        );
      }
      const transformed = transformExploreMonument(legacy, translations, defaultLanguageId, periods);
      for (const w of transformed.warnings) this.logWarning(w);
      itemId = await this.context.strategy.writeItem({
        ...transformed.data,
        collection_id: null,
        partner_id: null,
        project_id: await this.exploreProjectId(),
      });
      this.registerEntity(itemId, backwardCompat, 'item');
    }
    if (collectionId) await this.writeLocationLink(collectionId, itemId);

    for (const [index, part] of complex.parts.entries()) {
      const changed = await this.context.strategy.setItemParentIfUnset(part.itemId, itemId, index + 1);
      if (changed === 0) {
        this.logWarning(
          `Explore complex ${backwardCompat}: part ${part.itemBackwardCompatibility} already has a parent, kept`
        );
      }
    }
  }

  /**
   * Places an item in its Explore location. The placement says only that:
   * legacy's monument numbers, positions and museums are the items' own
   * (ExploreMonumentStructuresImporter), and the records of one monument are
   * linked in the Explore context (pass 10 M2, G2).
   */
  private async writeLocationLink(collectionId: string, itemId: string): Promise<void> {
    await this.context.strategy.writeCollectionItem({
      collection_id: collectionId,
      item_id: itemId,
      display_order: null,
    });
  }

  /**
   * A stop of a whole (explore-complexes.ts rule 4): its record becomes a
   * child of the record the stops share, at its place among them. A record
   * that already has a parent keeps it, reported.
   */
  private async importStop(
    backwardCompat: string,
    resolution: ExploreMonumentResolution
  ): Promise<void> {
    const stop = resolution.stop;
    if (!stop || !resolution.itemId) return;
    if (!stop.wholeItemId) {
      this.logWarning(
        `Explore monument ${backwardCompat}: its whole ${stop.wholeBackwardCompatibility} is not imported, no parent set`
      );
      return;
    }
    const changed = await this.context.strategy.setItemParentIfUnset(
      resolution.itemId,
      stop.wholeItemId,
      stop.displayOrder
    );
    if (changed === 0) {
      this.logWarning(
        `Explore monument ${backwardCompat}: ${resolution.itemBackwardCompatibility} already has a parent, kept`
      );
    }
  }

  /**
   * The period years each Explore monument has on its text rows
   * (`exploremonumentext.period_from`, `period_to`; M16 G2 #2697), by monument.
   */
  private async loadPeriods(): Promise<Map<number, ExploreMonumentPeriodRow[]>> {
    const rows = await this.context.legacyDb.query<ExploreMonumentPeriodRow & { monumentId: number }>(
      `SELECT monumentId, langId, period_from, period_to
       FROM mwnf3_explore.exploremonumentext
       WHERE NULLIF(TRIM(period_from), '') IS NOT NULL OR NULLIF(TRIM(period_to), '') IS NOT NULL
       ORDER BY monumentId, langId`
    );
    const periods = new Map<number, ExploreMonumentPeriodRow[]>();
    for (const row of rows) {
      if (!row.period_from?.trim() && !row.period_to?.trim()) continue;
      periods.set(row.monumentId, [
        ...(periods.get(row.monumentId) ?? []),
        { langId: row.langId, period_from: row.period_from ?? null, period_to: row.period_to ?? null },
      ]);
    }
    return periods;
  }

  /**
   * Get location collection ID from cache or lookup
   */
  private async getLocationCollectionId(locationId: number): Promise<string | null> {
    if (this.locationCollectionCache.has(locationId)) {
      return this.locationCollectionCache.get(locationId) ?? null;
    }

    const backwardCompat = `mwnf3_explore:location:${locationId}`;
    const collectionId = await this.getEntityUuidAsync(backwardCompat, 'collection');

    this.locationCollectionCache.set(locationId, collectionId);

    return collectionId;
  }
}
