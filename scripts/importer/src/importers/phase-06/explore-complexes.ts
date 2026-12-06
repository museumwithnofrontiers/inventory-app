/**
 * Which Explore monuments are complexes (pass 10, M2; user, 2026-12-06).
 *
 * Legacy Explore groups records of other databases under one Explore monument
 * number (`exploremonument_vm`, `_tr`, `_sh` and the monument row's own
 * references). Such a group is one of two things:
 *
 * - **One monument recorded several times**: each source describes the same
 *   place once (Alandroal Castle: an Islamic Art monument and its Exhibition
 *   Trails record; Batha Museum: a Sharing History record and the same Travels
 *   museum on two itineraries). The records stay linked to each other in the
 *   Explore context (ExploreMonumentStructuresImporter).
 * - **A complex**: the records are distinct parts of one place (840 Haram
 *   al-Sharif: the Dome of the Rock, the Aqsa Mosque, the Golden Gate…; 1747
 *   Yıldız Palace: its kiosks). The complex's own Explore record becomes a
 *   monument item (its name, coordinates and period as legacy Explore has
 *   them), and its parts become that item's children (`items.parent_id`,
 *   `display_order`), whichever family they come from.
 *
 * The rule, from legacy's own keys:
 *
 * 1. A source never lists one place twice as separate entries at the same
 *    place of its own. So an Explore monument is a candidate complex when one
 *    source gives two or more of its records: two Virtual Museum monuments of
 *    one project, two Sharing History monuments of one project, or two
 *    Exhibition Trails stops of one trail, itinerary and location (different
 *    stop letters). The same place on two Travels itineraries (Batha Museum,
 *    II:1:a and III:1:a) is one monument recorded twice.
 * 2. A record that two candidates claim is ambiguous: legacy Explore lists a
 *    neighbouring Travels stop under some monuments of one location (841,
 *    847, 861 and 868 each list the next stop of Jerusalem's Haram location
 *    beside their own). A candidate is a complex only when rule 1 still holds
 *    without its ambiguous records.
 * 3. A complex's parts are all its records except those another complex also
 *    claims (an item has one parent). They are ordered by source (Virtual
 *    Museum, Exhibition Trails, Sharing History), then by their legacy key.
 *
 * On the legacy copy of 2026-12-07 this gives 11 complexes: 303, 331, 529,
 * 767, 774, 791, 840, 1081, 1264, 1425 and 1747 (53 parts).
 */

export type ComplexSource = 'vm' | 'travels' | 'sharing-history';

export interface ComplexCandidate {
  source: ComplexSource;
  itemBackwardCompatibility: string;
}

export interface ComplexEntry<C extends ComplexCandidate = ComplexCandidate> {
  monumentId: number;
  candidates: C[];
}

const SOURCE_ORDER: ComplexSource[] = ['vm', 'travels', 'sharing-history'];

/**
 * The place of its source a record is listed at: a Virtual Museum or Sharing
 * History project, or a Travels trail's itinerary location. Two records with
 * one place are two separate entries of that source.
 *
 * Keys: `mwnf3:monuments:{project}:{country}:{institution}:{number}`,
 * `mwnf3_travels:monument:{project}:{country}:{trail}:{itinerary}:{location}:{number}`,
 * `mwnf3_sharing_history:sh_monuments:{project}:{country}:{number}`.
 */
export function placeOf(candidate: ComplexCandidate): string {
  const parts = candidate.itemBackwardCompatibility.split(':');
  if (candidate.source === 'travels') return `travels:${parts.slice(2, -1).join(':')}`;
  return `${candidate.source}:${(parts[2] ?? '').toLowerCase()}`;
}

/** Whether one source gives two or more of these records at one place (rule 1). */
function hasSeparateEntries(candidates: ComplexCandidate[]): boolean {
  const byPlace = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const place = placeOf(candidate);
    const records = byPlace.get(place) ?? new Set<string>();
    records.add(candidate.itemBackwardCompatibility);
    byPlace.set(place, records);
  }
  return [...byPlace.values()].some((records) => records.size > 1);
}

/** Legacy keys compared part by part, numbers as numbers. */
export function compareLegacyKeys(a: string, b: string): number {
  const left = a.split(':');
  const right = b.split(':');
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i] ?? '';
    const y = right[i] ?? '';
    if (x === y) continue;
    const nx = /^\d+$/.test(x) ? Number(x) : NaN;
    const ny = /^\d+$/.test(y) ? Number(y) : NaN;
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) return nx - ny;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Parts in their order: by source, then by legacy key (rule 3). */
export function orderParts<C extends ComplexCandidate>(parts: C[]): C[] {
  return [...parts].sort(
    (a, b) =>
      SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) ||
      compareLegacyKeys(a.itemBackwardCompatibility, b.itemBackwardCompatibility)
  );
}

export interface ExploreComplexes<C extends ComplexCandidate = ComplexCandidate> {
  /** Each complex's parts, in order, by Explore monument id. */
  complexes: Map<number, C[]>;
  /** Records two complexes claim, left without a parent: by legacy key, the complexes. */
  contested: Map<string, number[]>;
}

/** The complexes among the Explore monuments' records (rules 1–3 above). */
export function findExploreComplexes<C extends ComplexCandidate>(
  entries: Iterable<ComplexEntry<C>>
): ExploreComplexes<C> {
  const candidates = [...entries].filter((entry) => hasSeparateEntries(entry.candidates));

  const claims = (pool: ComplexEntry<C>[]): Map<string, number[]> => {
    const byRecord = new Map<string, number[]>();
    for (const entry of pool) {
      for (const key of new Set(entry.candidates.map((c) => c.itemBackwardCompatibility))) {
        byRecord.set(key, [...(byRecord.get(key) ?? []), entry.monumentId]);
      }
    }
    return byRecord;
  };

  const candidateClaims = claims(candidates);
  const accepted = candidates.filter((entry) =>
    hasSeparateEntries(
      entry.candidates.filter(
        (c) => (candidateClaims.get(c.itemBackwardCompatibility) ?? []).length === 1
      )
    )
  );

  const acceptedClaims = claims(accepted);
  const complexes = new Map<number, C[]>();
  const contested = new Map<string, number[]>();
  for (const entry of [...accepted].sort((a, b) => a.monumentId - b.monumentId)) {
    const seen = new Set<string>();
    const parts: C[] = [];
    for (const candidate of entry.candidates) {
      const key = candidate.itemBackwardCompatibility;
      if (seen.has(key)) continue;
      seen.add(key);
      const owners = acceptedClaims.get(key) ?? [];
      if (owners.length > 1) {
        contested.set(key, owners);
        continue;
      }
      parts.push(candidate);
    }
    complexes.set(entry.monumentId, orderParts(parts));
  }
  return { complexes, contested };
}
