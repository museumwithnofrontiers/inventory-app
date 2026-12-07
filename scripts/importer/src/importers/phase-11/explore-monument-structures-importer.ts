/**
 * Explore Monument Structures Importer (Explore pass 6, D1)
 *
 * Writes what legacy knows of each Explore monument into the model's own
 * columns (the Explore placement table, `collection_item_explore_monuments`,
 * is gone: pass 10 M2, G2):
 *
 * - **Position**: an item with no coordinates of its own takes its Explore
 *   monument's (`exploremonument.geoCoordinates`, `zoom`), when every Explore
 *   monument it stands for gives the same place. Items standing for several
 *   monuments at different places (Explore monuments the importer folded into
 *   one record) keep none, reported: they are distinct monuments (D1 split).
 *   The zoom is written only when the monuments agree on it too.
 * - **Partner**: the monument's museum (`exploremonument_museums`) is the
 *   item's responsible partner (user, 2026-12-05). An item with no partner
 *   takes the first museum in legacy's order (ISL, BAR, DGA: the one legacy
 *   shows as its description). An item whose own source gave it a partner
 *   keeps it (#1593).
 * - **Museum building**: the museum's `monument_item_id` ("this museum's
 *   building is that monument", as DIA records it) is set to the item the
 *   monument resolves to, when the partner has none and the monument resolves
 *   to one item. A monument resolving to several items (Santarém, 225) is
 *   left for a curator (user, 2026-12-05), reported.
 * - **Records of one Explore monument**: the items one Explore monument
 *   resolves to (259 monument numbers) are linked: `item_item_links` in the
 *   Explore context, written both ways, so no record is the main one. Legacy
 *   Explore grouped these records under one monument number; the link states
 *   that and no more: one monument recorded several times (Santarém, two
 *   Travels records; Alandroal Castle, an ISL and a Travels record). An
 *   Explore item and its museum's building, where DIA set the building on
 *   another record, are linked the same way.
 * - **Complexes** (pass 10 M2; user, 2026-12-06): a monument whose records are
 *   distinct parts of one place (840 Haram al-Sharif, 1747 Yıldız Palace;
 *   explore-complexes.ts) has an item of its own, the parts' parent. Its key
 *   stands for that item alone (`ownRecordRows`): its position, museum and
 *   building are that item's, and its parts are not linked as one monument.
 *
 * It reads legacy's monuments (`exploremonument`: a monument with a location
 * the import has, as ExploreMonumentImporter places it) and their museums
 * (`exploremonument_museums`, in legacy's order: ISL, BAR, DGA), and the
 * records each resolves to (ExploreMonumentResolver; a complex is its own item,
 * a stop of a whole its own record). Every write is conditional on the
 * column being empty, so a rerun is a no-op and nothing set by an item's own
 * source, a curator or DIA is overwritten. Runs last. Run alone with
 * `--only explore-monument-structures`.
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import type { ExploreMonumentStructureRow } from '../../core/strategy.js';
import { parseGeoCoordinates } from '../../domain/transformers/explore-monument-transformer.js';
import { formatBackwardCompatibility } from '../../utils/backward-compatibility.js';
import {
  ExploreMonumentResolver,
  type ExploreMonumentResolution,
} from '../phase-06/explore-monument-resolver.js';

export interface ExploreStructureMonument {
  monumentId: number;
  geoCoordinates: string | null;
  zoom: number | null;
}

/**
 * The rows one Explore monument gives: one per record it stands for (a
 * complex's own item alone; every record of one monument recorded several
 * times), with legacy's position and museums.
 */
export function monumentStructureRows(
  monument: ExploreStructureMonument,
  resolution: ExploreMonumentResolution,
  partnerIds: string[]
): ExploreMonumentStructureRow[] {
  const records: Array<{ itemId: string; key: string }> = resolution.complex
    ? resolution.complex.itemId
      ? [{ itemId: resolution.complex.itemId, key: resolution.nativeBackwardCompatibility }]
      : []
    : resolution.mode === 'resolvedCandidates'
      ? (resolution.resolvedCandidates ?? []).map((c) => ({
          itemId: c.itemId,
          key: c.itemBackwardCompatibility,
        }))
      : resolution.itemId && resolution.itemBackwardCompatibility
        ? [{ itemId: resolution.itemId, key: resolution.itemBackwardCompatibility }]
        : [];
  const [latitude, longitude] = parseGeoCoordinates(monument.geoCoordinates);
  const placed = latitude !== null && longitude !== null;
  return records.map((record) => ({
    item_id: record.itemId,
    item_key: record.key,
    monument_key: resolution.nativeBackwardCompatibility,
    latitude: placed ? latitude : null,
    longitude: placed ? longitude : null,
    map_zoom: placed ? (monument.zoom ?? null) : null,
    partner_ids: [...partnerIds],
  }));
}

export interface ExploreMonumentStructurePlan {
  positions: Array<{
    item_id: string;
    latitude: number;
    longitude: number;
    map_zoom: number | null;
  }>;
  /** Items whose Explore monuments give different places. */
  positionConflicts: string[];
  partners: Array<{ item_id: string; partner_id: string }>;
  buildings: Array<{ partner_id: string; item_id: string }>;
  /** Partners whose monument resolves to several items. */
  buildingsOpen: Array<{ partner_id: string; item_ids: string[] }>;
  /** Both-way pairs of the items one Explore monument resolves to, keyed by it. */
  sameMonument: Array<{ monument_key: string; source_id: string; target_id: string }>;
  /** Each museum's items, for the building links once the buildings are known. */
  partnerItems: Map<string, string[]>;
}

/** Every ordered pair of two different items of a list. */
const bothWays = (ids: string[]): Array<[string, string]> =>
  ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b] as [string, string]));

/**
 * The both-way links between each museum's Explore items and its building,
 * where the building is another item (`buildings`: partner → monument_item_id).
 */
export function buildingLinks(
  partnerItems: Map<string, string[]>,
  buildings: Map<string, string>
): Array<{ partner_id: string; source_id: string; target_id: string }> {
  const links: Array<{ partner_id: string; source_id: string; target_id: string }> = [];
  for (const [partnerId, itemIds] of partnerItems) {
    const building = buildings.get(partnerId);
    if (!building) continue;
    for (const itemId of itemIds.filter((id) => id !== building)) {
      links.push({ partner_id: partnerId, source_id: itemId, target_id: building });
      links.push({ partner_id: partnerId, source_id: building, target_id: itemId });
    }
  }
  return links;
}

/**
 * The rows that stand for their Explore monument. A monument with an item of
 * its own (its key on the item: a complex's own record, pass 10 M2) is that
 * item alone: its parts' rows say only where legacy listed them, so they give
 * the parts no position, museum or same-monument link of the complex's.
 */
export function ownRecordRows(rows: ExploreMonumentStructureRow[]): ExploreMonumentStructureRow[] {
  const owned = new Set(
    rows
      .filter((row) => row.monument_key !== null && row.item_key === row.monument_key)
      .map((row) => row.monument_key)
  );
  return rows.filter(
    (row) =>
      row.monument_key === null || !owned.has(row.monument_key) || row.item_key === row.monument_key
  );
}

/**
 * The writes, from the placements' Explore monument rows. Rows come in
 * placement order (position), each row's museums in legacy's order.
 */
export function planExploreMonumentStructures(
  allRows: ExploreMonumentStructureRow[]
): ExploreMonumentStructurePlan {
  const rows = ownRecordRows(allRows);
  const places = new Map<
    string,
    Map<string, { latitude: number; longitude: number; zooms: Set<number | null> }>
  >();
  const firstPartner = new Map<string, string>();
  const partnerItems = new Map<string, string[]>();
  const monumentItems = new Map<string, string[]>();

  for (const row of rows) {
    if (row.monument_key) {
      const items = monumentItems.get(row.monument_key) ?? [];
      if (!items.includes(row.item_id)) items.push(row.item_id);
      monumentItems.set(row.monument_key, items);
    }
    if (row.latitude !== null && row.longitude !== null) {
      const byPlace = places.get(row.item_id) ?? new Map();
      const key = `${row.latitude},${row.longitude}`;
      const place = byPlace.get(key) ?? {
        latitude: row.latitude,
        longitude: row.longitude,
        zooms: new Set(),
      };
      place.zooms.add(row.map_zoom);
      byPlace.set(key, place);
      places.set(row.item_id, byPlace);
    }
    for (const partnerId of row.partner_ids) {
      if (!firstPartner.has(row.item_id)) firstPartner.set(row.item_id, partnerId);
      const items = partnerItems.get(partnerId) ?? [];
      if (!items.includes(row.item_id)) items.push(row.item_id);
      partnerItems.set(partnerId, items);
    }
  }

  const plan: ExploreMonumentStructurePlan = {
    positions: [],
    positionConflicts: [],
    partners: [],
    buildings: [],
    buildingsOpen: [],
    sameMonument: [],
    partnerItems,
  };
  for (const [monumentKey, itemIds] of monumentItems) {
    for (const [source, target] of bothWays(itemIds)) {
      plan.sameMonument.push({ monument_key: monumentKey, source_id: source, target_id: target });
    }
  }
  for (const [itemId, byPlace] of places) {
    if (byPlace.size > 1) {
      plan.positionConflicts.push(itemId);
      continue;
    }
    const [place] = [...byPlace.values()];
    const zooms = [...place!.zooms];
    plan.positions.push({
      item_id: itemId,
      latitude: place!.latitude,
      longitude: place!.longitude,
      map_zoom: zooms.length === 1 ? (zooms[0] ?? null) : null,
    });
  }
  for (const [itemId, partnerId] of firstPartner)
    plan.partners.push({ item_id: itemId, partner_id: partnerId });
  for (const [partnerId, itemIds] of partnerItems) {
    if (itemIds.length === 1) plan.buildings.push({ partner_id: partnerId, item_id: itemIds[0]! });
    else plan.buildingsOpen.push({ partner_id: partnerId, item_ids: itemIds });
  }
  return plan;
}

export class ExploreMonumentStructuresImporter extends BaseImporter {
  getName(): string {
    return 'ExploreMonumentStructuresImporter';
  }

  /** Every placed Explore monument's rows, in legacy's order (monumentStructureRows). */
  private async legacyRows(): Promise<ExploreMonumentStructureRow[]> {
    const resolver = new ExploreMonumentResolver({
      legacyDb: this.context.legacyDb,
      tracker: this.context.tracker,
      getEntityUuid: (key, type) => this.getEntityUuidAsync(key, type),
    });
    const monuments = await this.context.legacyDb.query<
      ExploreStructureMonument & { locationId: number }
    >(
      `SELECT monumentId, locationId, geoCoordinates, zoom
       FROM mwnf3_explore.exploremonument
       WHERE locationId IS NOT NULL
       ORDER BY locationId, monumentId`
    );
    const museums = await this.context.legacyDb.query<{
      monumentId: number;
      museum_id: string;
      country: string;
    }>(
      `SELECT monumentId, museum_id, country
       FROM mwnf3_explore.exploremonument_museums
       ORDER BY monumentId, FIELD(project_id, 'ISL', 'BAR', 'DGA'), museum_id, country`
    );
    const partnersByMonument = new Map<number, string[]>();
    for (const museum of museums) {
      const key = formatBackwardCompatibility({
        schema: 'mwnf3',
        table: 'museums',
        pkValues: [museum.museum_id, museum.country],
      });
      const partnerId = await this.getEntityUuidAsync(key, 'partner');
      if (!partnerId) {
        this.logWarning(`Explore monument ${museum.monumentId}: museum ${key} is not imported as a partner`);
        continue;
      }
      const ids = partnersByMonument.get(museum.monumentId) ?? [];
      if (!ids.includes(partnerId)) ids.push(partnerId);
      partnersByMonument.set(museum.monumentId, ids);
    }
    const rows: ExploreMonumentStructureRow[] = [];
    for (const monument of monuments) {
      if (!(await this.getEntityUuidAsync(`mwnf3_explore:location:${monument.locationId}`, 'collection'))) {
        continue;
      }
      const resolution = await resolver.resolve(monument.monumentId);
      rows.push(
        ...monumentStructureRows(monument, resolution, partnersByMonument.get(monument.monumentId) ?? [])
      );
    }
    return rows;
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();
    try {
      this.logInfo(
        "Writing the Explore monuments' positions, museums and museum buildings to the model's columns..."
      );
      const rows = await this.legacyRows();
      const plan = planExploreMonumentStructures(rows);
      this.logInfo(
        `${rows.length} Explore monument row(s): ${plan.positions.length} position(s), ${plan.partners.length} partner(s), ${plan.buildings.length} museum building(s) to write where empty`
      );
      for (const itemId of plan.positionConflicts) {
        this.logWarning(
          `Item ${itemId} stands for Explore monuments at different places: no position written`
        );
      }
      for (const open of plan.buildingsOpen) {
        this.logWarning(
          `Partner ${open.partner_id}: its Explore monument resolves to ${open.item_ids.length} items (${open.item_ids.join(', ')}); a building it already has stays, else a curator picks one`
        );
      }
      if (this.isDryRun || this.isSampleOnlyMode) {
        result.skipped += plan.positions.length + plan.partners.length + plan.buildings.length;
        return result;
      }

      const count = async (writes: Array<() => Promise<number>>): Promise<number> => {
        let written = 0;
        for (const write of writes) {
          const changed = await write();
          written += changed;
          if (changed > 0) {
            result.imported++;
            this.showProgress();
          } else {
            result.skipped++;
            this.showSkipped();
          }
        }
        return written;
      };
      const positions = await count(
        plan.positions.map(
          (p) => () =>
            this.context.strategy.setItemPositionIfUnset(
              p.item_id,
              p.latitude,
              p.longitude,
              p.map_zoom
            )
        )
      );
      const partners = await count(
        plan.partners.map(
          (p) => () => this.context.strategy.setItemPartnerIdIfUnset(p.item_id, p.partner_id)
        )
      );
      const buildings = await count(
        plan.buildings.map(
          (b) => () =>
            this.context.strategy.setPartnerMonumentItemIdIfUnset(b.partner_id, b.item_id)
        )
      );
      this.logInfo(
        `Written: ${positions} position(s), ${partners} partner(s), ${buildings} museum building(s)`
      );

      // Links between the records of one Explore monument, once the museums' buildings are known.
      const contextId = await this.getEntityUuidAsync('mwnf3_explore:context', 'context');
      if (!contextId) throw new Error('Explore context not found (mwnf3_explore:context)');
      const current = await this.context.strategy.findPartnerMonumentItemIds([
        ...plan.partnerItems.keys(),
      ]);
      const links = [
        ...plan.sameMonument.map((l) => ({
          ...l,
          key: `${l.monument_key.replace('mwnf3_explore:monument:', 'mwnf3_explore:monument_items:')}:${l.source_id}:${l.target_id}`,
        })),
        ...buildingLinks(plan.partnerItems, current).map((l) => ({
          ...l,
          key: `mwnf3_explore:museum_building:${l.source_id}:${l.target_id}`,
        })),
      ];
      const linked = await count(
        links.map(
          (l) => () =>
            this.context.strategy.writeItemItemLinkIfAbsent({
              source_id: l.source_id,
              target_id: l.target_id,
              context_id: contextId,
              backward_compatibility: l.key,
            })
        )
      );
      this.logInfo(`Records of one Explore monument: ${linked} link(s) written of ${links.length}`);
    } catch (error) {
      result.success = false;
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(`Error in Explore monument structures: ${message}`);
      this.logError('ExploreMonumentStructuresImporter', message);
      this.showError();
    }
    return result;
  }
}
