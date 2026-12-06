/**
 * Mistyped legacy keys in mwnf3_travels, each mapped to the key it stands for
 * (pass 8, D6; listed in MERGE.md, "Mapped legacy keys").
 *
 * This is not a general rule: each entry is one user decision about one key.
 *
 * - IAM:es:1:II, location `b` → `2` (user decision 2026-12-06). Legacy holds
 *   the Italian text of location 2 (Guadalajara) and of its monuments a, b, c
 *   under the location number `b`. Every other language is under `2`, and
 *   location 2 has no Italian row. The rows are taken as location 2's, so
 *   location `b` and its monuments `b:a`–`b:c` are not created; their Italian
 *   texts become those of location 2 and of monuments `2:a`–`2:c`.
 */

interface LocationKeyMapping {
  project_id: string;
  country: string;
  trail_id: string;
  itinerary_id: string;
  from: string;
  to: string;
}

export const TRAVELS_LOCATION_KEY_MAPPINGS: readonly LocationKeyMapping[] = [
  { project_id: 'IAM', country: 'es', trail_id: '1', itinerary_id: 'II', from: 'b', to: '2' },
];

interface ItineraryKey {
  project_id: string;
  country: string;
  trail_id: number | string;
  itinerary_id: string;
}

function mappedLocation(row: ItineraryKey, location: string | number): string | number {
  for (const m of TRAVELS_LOCATION_KEY_MAPPINGS) {
    if (
      row.project_id === m.project_id &&
      row.country === m.country &&
      String(row.trail_id) === m.trail_id &&
      row.itinerary_id === m.itinerary_id &&
      String(location) === m.from
    ) {
      return m.to;
    }
  }
  return location;
}

/** A tr_locations / tr_locations_pictures row with its location `number` mapped. */
export function withMappedLocationNumber<T extends ItineraryKey & { number: string | number }>(
  row: T
): T {
  const number = mappedLocation(row, row.number);
  return number === row.number ? row : { ...row, number: number as T['number'] };
}

/** A tr_monuments / tr_monuments_pictures row with its `location_id` mapped. */
export function withMappedLocationId<T extends ItineraryKey & { location_id: string | number }>(
  row: T
): T {
  const location = mappedLocation(row, row.location_id);
  return location === row.location_id ? row : { ...row, location_id: location as T['location_id'] };
}
