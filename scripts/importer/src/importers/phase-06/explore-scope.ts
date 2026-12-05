/**
 * The pages an Explore site record is shown on.
 *
 * Legacy scopes each of its site records (a featured partnership, a travel
 * book, a useful website…) with one comma-separated list of ids per level:
 * `cycle`, `country`, `regionId`, `locationId`, `monumentId`, `itineraryId`.
 * The live API shows a record on a page when the page's id is in the list for
 * the page's level. The scope keeps those lists by model id: each legacy id
 * names the Explore collection `mwnf3_explore:{thematiccycle|country|region|
 * location|itinerary}:{id}`, written as that collection's id (deterministic,
 * see collectionUuid), so the exporter resolves nothing (pass 6, G4/G5). A
 * monument id stays legacy, the one location memberships keep in
 * `explore_monument_ids`, until the Explore monuments are items of their own
 * (D1). An id naming no collection still gets its id; the exporter keeps only
 * the collections it ships, as it did with the legacy ids.
 */

import { collectionUuid } from '../../site-config/collect.js';

/** Collection ids per level; `monuments` legacy Explore monument ids. */
export interface ExploreScope {
  themes?: string[];
  countries?: string[];
  territories?: string[];
  locations?: string[];
  monuments?: number[];
  itineraries?: string[];
}

/** One level's list, as legacy stores it. */
export interface ExploreScopeColumns {
  themes?: string | null;
  countries?: string | null;
  territories?: string | null;
  locations?: string | null;
  monuments?: string | null;
  itineraries?: string | null;
}

function ids(value: string | null | undefined): number[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^\d+$/.test(part))
    .map(Number);
}

function codes(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => /^[a-z]{2}$/.test(part));
}

const unique = <T extends number | string>(values: T[]): T[] =>
  [...new Set(values)].sort((a, b) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))
  );

/** The Explore collection a legacy id names, by its id. */
export const exploreCollectionId = (kind: string, id: number | string): string =>
  collectionUuid(`mwnf3_explore:${kind}:${id}`);

/**
 * A record's scope from its legacy lists. A record legacy stores over several
 * rows is scoped by all of them. A level with no id is left out. Each list
 * keeps legacy's id order.
 */
export function exploreScope(rows: ExploreScopeColumns[]): ExploreScope {
  const scope: ExploreScope = {};
  const themes = unique(rows.flatMap((row) => ids(row.themes)));
  const countries = unique(rows.flatMap((row) => codes(row.countries)));
  const territories = unique(rows.flatMap((row) => ids(row.territories)));
  const locations = unique(rows.flatMap((row) => ids(row.locations)));
  const monuments = unique(rows.flatMap((row) => ids(row.monuments)));
  const itineraries = unique(rows.flatMap((row) => ids(row.itineraries)));
  if (themes.length > 0) scope.themes = themes.map((id) => exploreCollectionId('thematiccycle', id));
  if (countries.length > 0) scope.countries = countries.map((code) => exploreCollectionId('country', code));
  if (territories.length > 0) scope.territories = territories.map((id) => exploreCollectionId('region', id));
  if (locations.length > 0) scope.locations = locations.map((id) => exploreCollectionId('location', id));
  if (monuments.length > 0) scope.monuments = monuments;
  if (itineraries.length > 0) scope.itineraries = itineraries.map((id) => exploreCollectionId('itinerary', id));
  return scope;
}
