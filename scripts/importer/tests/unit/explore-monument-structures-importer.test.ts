import { describe, expect, it } from 'vitest';

import { planExploreMonumentStructures } from '../../src/importers/phase-11/explore-monument-structures-importer.js';
import type { ExploreMonumentStructureRow } from '../../src/core/strategy.js';

const row = (over: Partial<ExploreMonumentStructureRow>): ExploreMonumentStructureRow => ({
  item_id: 'item',
  latitude: null,
  longitude: null,
  map_zoom: null,
  partner_ids: [],
  ...over,
});

describe('planExploreMonumentStructures', () => {
  it("takes an item's one place, with its zoom when the monuments agree on it", () => {
    const plan = planExploreMonumentStructures([
      row({ item_id: 'a', latitude: 40.1, longitude: -3.2, map_zoom: 15 }),
      row({ item_id: 'a', latitude: 40.1, longitude: -3.2, map_zoom: 15 }),
      row({ item_id: 'b', latitude: 1, longitude: 2, map_zoom: 15 }),
      row({ item_id: 'b', latitude: 1, longitude: 2, map_zoom: 17 }),
    ]);
    expect(plan.positions).toEqual([
      { item_id: 'a', latitude: 40.1, longitude: -3.2, map_zoom: 15 },
      { item_id: 'b', latitude: 1, longitude: 2, map_zoom: null },
    ]);
    expect(plan.positionConflicts).toEqual([]);
  });

  it('writes no place for an item standing for monuments at different places', () => {
    const plan = planExploreMonumentStructures([
      row({ item_id: 'merged', latitude: 1, longitude: 2 }),
      row({ item_id: 'merged', latitude: 3, longitude: 4 }),
      row({ item_id: 'none' }),
    ]);
    expect(plan.positions).toEqual([]);
    expect(plan.positionConflicts).toEqual(['merged']);
  });

  it("gives an item its first museum in legacy's order, and each museum its one item as building", () => {
    const plan = planExploreMonumentStructures([
      row({ item_id: 'gulbenkian', partner_ids: ['isl-mus01a', 'bar-mus13'] }),
      row({ item_id: 'topkapi', partner_ids: ['topkapi-museum'] }),
    ]);
    expect(plan.partners).toEqual([
      { item_id: 'gulbenkian', partner_id: 'isl-mus01a' },
      { item_id: 'topkapi', partner_id: 'topkapi-museum' },
    ]);
    expect(plan.buildings).toEqual([
      { partner_id: 'isl-mus01a', item_id: 'gulbenkian' },
      { partner_id: 'bar-mus13', item_id: 'gulbenkian' },
      { partner_id: 'topkapi-museum', item_id: 'topkapi' },
    ]);
    expect(plan.buildingsOpen).toEqual([]);
  });

  it('leaves the building of a museum whose monument is several items to a curator', () => {
    const plan = planExploreMonumentStructures([
      row({ item_id: 'santarem-gpa', partner_ids: ['santarem'] }),
      row({ item_id: 'santarem-iam', partner_ids: ['santarem'] }),
    ]);
    expect(plan.partners).toHaveLength(2);
    expect(plan.buildings).toEqual([]);
    expect(plan.buildingsOpen).toEqual([{ partner_id: 'santarem', item_ids: ['santarem-gpa', 'santarem-iam'] }]);
  });
});
