import { describe, expect, it } from 'vitest';

import {
  compareLegacyKeys,
  findExploreComplexes,
  findExploreStops,
  placeOf,
  type ComplexCandidate,
} from '../../src/importers/phase-06/explore-complexes.js';

const vm = (key: string): ComplexCandidate => ({
  source: 'vm',
  itemBackwardCompatibility: `mwnf3:monuments:${key}`,
});
const tr = (key: string): ComplexCandidate => ({
  source: 'travels',
  itemBackwardCompatibility: `mwnf3_travels:monument:${key}`,
});
const sh = (key: string): ComplexCandidate => ({
  source: 'sharing-history',
  itemBackwardCompatibility: `mwnf3_sharing_history:sh_monuments:${key}`,
});
const haram = (stop: string) => tr(`IAM:pa:1:I:1:${stop}`);
const isl = (n: number) => vm(`ISL:pa:Mon01:${n}`);
const keys = (parts: ComplexCandidate[] | undefined) =>
  (parts ?? []).map((p) => p.itemBackwardCompatibility.split(':').slice(2).join(':'));

describe('placeOf', () => {
  it("is a project for the Virtual Museum and Sharing History, a trail's itinerary location for Travels", () => {
    expect(placeOf(isl(4))).toBe('vm:isl');
    expect(placeOf(sh('AWE:tr:10'))).toBe('sharing-history:awe');
    expect(placeOf(haram('c'))).toBe('travels:IAM:pa:1:I:1');
  });
});

describe('compareLegacyKeys', () => {
  it('compares numbers as numbers', () => {
    expect(compareLegacyKeys('ISL:pa:Mon01:4', 'ISL:pa:Mon01:18')).toBeLessThan(0);
    expect(compareLegacyKeys('IAM:pa:1:I:1:b', 'IAM:pa:1:I:1:c')).toBeLessThan(0);
  });
});

describe('findExploreComplexes', () => {
  it('finds a complex where one source lists several of its records', () => {
    const { complexes } = findExploreComplexes([
      // 1747 Yıldız Palace: seven Sharing History kiosks.
      { monumentId: 1747, candidates: [sh('AWE:tr:11'), sh('AWE:tr:10'), sh('AWE:tr:16')] },
      // 303 Citadel: the citadel and its towers in Islamic Art, and a Travels record.
      {
        monumentId: 303,
        candidates: [vm('ISL:eg:Mon01:9'), tr('IAM:eg:1:I:1:b'), vm('ISL:eg:Mon01:8')],
      },
    ]);
    expect([...complexes.keys()]).toEqual([303, 1747]);
    // Parts by source, then by number.
    expect(keys(complexes.get(303))).toEqual([
      'ISL:eg:Mon01:8',
      'ISL:eg:Mon01:9',
      'IAM:eg:1:I:1:b',
    ]);
    expect(keys(complexes.get(1747))).toEqual(['AWE:tr:10', 'AWE:tr:11', 'AWE:tr:16']);
  });

  it('keeps one monument recorded several times as such', () => {
    const { complexes } = findExploreComplexes([
      // Alandroal Castle: an Islamic Art monument and its Travels record.
      { monumentId: 1, candidates: [vm('ISL:pt:Mon01:1'), tr('IAM:pt:1:I:1:a')] },
      // 1225 Batha Museum: Sharing History, and one Travels museum on two itineraries.
      {
        monumentId: 1225,
        candidates: [sh('AWE:ma:17'), tr('IAM:ma:1:II:1:a'), tr('IAM:ma:1:III:1:a')],
      },
      // 225 Santarém: two Travels trails.
      { monumentId: 225, candidates: [tr('GPA:pt:1:II:1:b'), tr('IAM:pt:1:I:5:a')] },
    ]);
    expect(complexes.size).toBe(0);
  });

  it("finds Jerash's stops at one Travels location a complex", () => {
    const { complexes } = findExploreComplexes([
      {
        monumentId: 791,
        candidates: [
          sh('AWE:jo:1'),
          ...['a', 'b', 'c', 'd', 'e', 'f'].map((s) => tr(`IAM:jo:1:IV:2:${s}`)),
          vm('ISL:jo:Mon01:14'),
        ],
      },
      // 812 Jerash Archaeological Museum: the museum stop alone.
      { monumentId: 812, candidates: [tr('IAM:jo:1:IV:2:f')] },
    ]);
    expect([...complexes.keys()]).toEqual([791]);
    expect(complexes.get(791)).toHaveLength(8);
  });

  it("leaves the monuments that list a neighbouring stop of the Haram's location as they are", () => {
    const { complexes, contested } = findExploreComplexes([
      {
        monumentId: 840,
        candidates: [
          ...['b', 'c', 'd', 'e', 'f', 'g', 'h'].map(haram),
          ...[1, 2, 3, 4, 18, 32].map(isl),
        ],
      },
      { monumentId: 841, candidates: [haram('a'), haram('b'), isl(2)] },
      { monumentId: 847, candidates: [haram('i'), haram('j'), isl(8)] },
      { monumentId: 861, candidates: [haram('h'), haram('i')] },
      { monumentId: 867, candidates: [haram('b'), isl(3)] },
      { monumentId: 868, candidates: [haram('j'), haram('k'), isl(29)] },
      { monumentId: 869, candidates: [haram('c'), isl(4)] },
    ]);
    expect([...complexes.keys()]).toEqual([840]);
    expect(keys(complexes.get(840))).toEqual([
      'ISL:pa:Mon01:1',
      'ISL:pa:Mon01:2',
      'ISL:pa:Mon01:3',
      'ISL:pa:Mon01:4',
      'ISL:pa:Mon01:18',
      'ISL:pa:Mon01:32',
      ...['b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) => `IAM:pa:1:I:1:${s}`),
    ]);
    expect(contested.size).toBe(0);
  });

  it('gives a record two complexes claim to neither, reported', () => {
    const { complexes, contested } = findExploreComplexes([
      {
        monumentId: 10,
        candidates: [vm('ISL:xx:Mon01:1'), vm('ISL:xx:Mon01:2'), vm('ISL:xx:Mon01:9')],
      },
      {
        monumentId: 20,
        candidates: [vm('ISL:xx:Mon01:3'), vm('ISL:xx:Mon01:4'), vm('ISL:xx:Mon01:9')],
      },
    ]);
    expect(keys(complexes.get(10))).toEqual(['ISL:xx:Mon01:1', 'ISL:xx:Mon01:2']);
    expect(keys(complexes.get(20))).toEqual(['ISL:xx:Mon01:3', 'ISL:xx:Mon01:4']);
    expect(contested).toEqual(new Map([['mwnf3:monuments:ISL:xx:Mon01:9', [10, 20]]]));
  });
});

describe('findExploreStops (rule 4)', () => {
  const fahs = vm('ISL:dz:Mon01:34');
  const stop = (letter: string) => tr(`IAM:dz:1:III:2:${letter}`);
  const stopsOf = (entries: Array<{ monumentId: number; candidates: ComplexCandidate[] }>) =>
    findExploreStops(entries, findExploreComplexes(entries));

  it('makes the record several monuments share beside one stop each the parent of those stops', () => {
    const stops = stopsOf([
      { monumentId: 361, candidates: [fahs] },
      { monumentId: 1434, candidates: [fahs, stop('b')] },
      { monumentId: 1433, candidates: [fahs, stop('a')] },
    ]);
    expect([...stops.keys()].sort()).toEqual([1433, 1434]);
    expect(stops.get(1433)).toEqual({ whole: fahs, own: stop('a'), displayOrder: 1 });
    expect(stops.get(1434)).toEqual({ whole: fahs, own: stop('b'), displayOrder: 2 });
  });

  it('finds no whole when the own records are at different places, or listed twice', () => {
    expect(
      stopsOf([
        { monumentId: 1, candidates: [fahs, stop('a')] },
        { monumentId: 2, candidates: [fahs, tr('IAM:dz:1:IV:3:a')] },
      ]).size
    ).toBe(0);
    expect(
      stopsOf([
        { monumentId: 1, candidates: [fahs, stop('a')] },
        { monumentId: 2, candidates: [fahs, stop('b')] },
        { monumentId: 3, candidates: [stop('b')] },
      ]).size
    ).toBe(0);
  });

  it('finds no whole when a monument lists more than one record beside it, nor in a complex', () => {
    expect(
      stopsOf([
        { monumentId: 1, candidates: [fahs, stop('a')] },
        { monumentId: 2, candidates: [fahs, stop('b'), sh('AWE:dz:3')] },
      ]).size
    ).toBe(0);
    // 840's records are a complex: a monument sharing one of them is no stop.
    expect(
      stopsOf([
        { monumentId: 840, candidates: [isl(3), isl(4)] },
        { monumentId: 1, candidates: [isl(4), haram('a')] },
        { monumentId: 2, candidates: [isl(4), haram('b')] },
      ]).size
    ).toBe(0);
  });
});
