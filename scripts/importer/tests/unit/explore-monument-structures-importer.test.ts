import { describe, expect, it } from 'vitest';

import {
  buildingLinks,
  monumentStructureRows,
  planExploreMonumentStructures,
} from '../../src/importers/phase-11/explore-monument-structures-importer.js';
import type { ExploreMonumentStructureRow } from '../../src/core/strategy.js';

const row = (over: Partial<ExploreMonumentStructureRow>): ExploreMonumentStructureRow => ({
  item_id: 'item',
  monument_key: null,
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
    expect(plan.buildingsOpen).toEqual([
      { partner_id: 'santarem', item_ids: ['santarem-gpa', 'santarem-iam'] },
    ]);
  });

  it('links the records of one Explore monument both ways', () => {
    const plan = planExploreMonumentStructures([
      row({ item_id: 'gpa', monument_key: 'mwnf3_explore:monument:225' }),
      row({ item_id: 'iam', monument_key: 'mwnf3_explore:monument:225' }),
      row({ item_id: 'gpa', monument_key: 'mwnf3_explore:monument:225' }),
      row({ item_id: 'alone', monument_key: 'mwnf3_explore:monument:1' }),
    ]);
    expect(plan.sameMonument).toEqual([
      { monument_key: 'mwnf3_explore:monument:225', source_id: 'gpa', target_id: 'iam' },
      { monument_key: 'mwnf3_explore:monument:225', source_id: 'iam', target_id: 'gpa' },
    ]);
  });

  it("gives a complex's position, museum and building to its own item, and links no parts (pass 10 M2)", () => {
    const bardo = 'mwnf3_explore:monument:1081';
    const at = { latitude: 36.809386, longitude: 10.134508, map_zoom: 16, partner_ids: ['bardo-museum'] };
    const plan = planExploreMonumentStructures([
      row({ item_id: 'own', item_key: bardo, monument_key: bardo, ...at }),
      row({ item_id: 'palace', item_key: 'sh:tn:1', monument_key: bardo, ...at }),
      row({ item_id: 'school', item_key: 'sh:tn:19', monument_key: bardo, ...at }),
      row({ item_id: 'museum', item_key: 'tr:tn:II:5:a', monument_key: bardo, ...at }),
      // A part also standing for a monument of its own keeps that monument's.
      row({ item_id: 'school', item_key: 'sh:tn:19', monument_key: 'mwnf3_explore:monument:9', latitude: 1, longitude: 2 }),
    ]);
    expect(plan.positions).toEqual([
      { item_id: 'own', latitude: 36.809386, longitude: 10.134508, map_zoom: 16 },
      { item_id: 'school', latitude: 1, longitude: 2, map_zoom: null },
    ]);
    expect(plan.partners).toEqual([{ item_id: 'own', partner_id: 'bardo-museum' }]);
    expect(plan.buildings).toEqual([{ partner_id: 'bardo-museum', item_id: 'own' }]);
    expect(plan.sameMonument).toEqual([]);
  });

  it("links a museum's Explore items with its building where it is another item", () => {
    const links = buildingLinks(
      new Map([
        ['dia-museum', ['explore-item']],
        ['same', ['building']],
        ['none', ['x']],
      ]),
      new Map([
        ['dia-museum', 'dia-building'],
        ['same', 'building'],
      ])
    );
    expect(links).toEqual([
      { partner_id: 'dia-museum', source_id: 'explore-item', target_id: 'dia-building' },
      { partner_id: 'dia-museum', source_id: 'dia-building', target_id: 'explore-item' },
    ]);
  });
});

describe('monumentStructureRows (pass 10 M2)', () => {
  const monument = { monumentId: 840, geoCoordinates: '31.77, 35.23', zoom: 16 };
  const base = {
    monumentId: 840,
    nativeBackwardCompatibility: 'mwnf3_explore:monument:840',
    message: null,
  };

  it("gives a complex's position and museums to its own item alone", () => {
    expect(
      monumentStructureRows(
        monument,
        {
          ...base,
          mode: 'resolvedCandidates',
          itemBackwardCompatibility: null,
          itemId: null,
          source: 'mixed',
          resolvedCandidates: [{ source: 'vm', itemBackwardCompatibility: 'mwnf3:monuments:ISL:pa:Mon01:4', itemId: 'dome' }],
          complex: { itemId: 'haram', parts: [] },
        },
        ['museum']
      )
    ).toEqual([
      {
        item_id: 'haram',
        item_key: 'mwnf3_explore:monument:840',
        monument_key: 'mwnf3_explore:monument:840',
        latitude: 31.77,
        longitude: 35.23,
        map_zoom: 16,
        partner_ids: ['museum'],
      },
    ]);
  });

  it('gives every record of one monument recorded several times a row, and a referenced one its record', () => {
    const rows = monumentStructureRows(
      { ...monument, geoCoordinates: null },
      {
        ...base,
        mode: 'resolvedCandidates',
        itemBackwardCompatibility: null,
        itemId: null,
        source: 'mixed',
        resolvedCandidates: [
          { source: 'vm', itemBackwardCompatibility: 'vm-key', itemId: 'vm' },
          { source: 'travels', itemBackwardCompatibility: 'tr-key', itemId: 'tr' },
        ],
      },
      []
    );
    expect(rows.map((r) => [r.item_id, r.item_key, r.latitude, r.map_zoom])).toEqual([
      ['vm', 'vm-key', null, null],
      ['tr', 'tr-key', null, null],
    ]);
    expect(
      monumentStructureRows(
        monument,
        { ...base, mode: 'referenced', itemBackwardCompatibility: 'tr-key', itemId: 'tr', source: 'travels' },
        []
      ).map((r) => r.item_id)
    ).toEqual(['tr']);
  });
});
