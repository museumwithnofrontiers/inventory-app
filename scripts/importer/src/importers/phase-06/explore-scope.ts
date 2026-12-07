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
 * monument is the item that stands for it (ExploreMonumentResolver.mainItemId,
 * pass 10 M2): the site shows the record on the monument whose records include
 * that item. An id naming no collection still gets its id; the exporter keeps
 * only the collections and items it ships. A monument whose records are
 * missing is left out.
 */

import { collectionUuid } from '../../site-config/collect.js';
import type { ExploreMonumentResolver } from './explore-monument-resolver.js';

/** Collection ids per level; `monuments` the items standing for Explore monuments. */
export interface ExploreScope {
  themes?: string[];
  countries?: string[];
  territories?: string[];
  locations?: string[];
  monuments?: string[];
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
export function exploreScope(
  rows: ExploreScopeColumns[],
  monumentItems: ReadonlyMap<number, string> = new Map()
): ExploreScope {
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
  const monumentIds = [
    ...new Set(monuments.flatMap((id) => (monumentItems.has(id) ? [monumentItems.get(id)!] : []))),
  ];
  if (monumentIds.length > 0) scope.monuments = monumentIds;
  if (itineraries.length > 0) scope.itineraries = itineraries.map((id) => exploreCollectionId('itinerary', id));
  return scope;
}

/** The legacy Explore monument ids a level's lists name. */
export function exploreMonumentIds(rows: ExploreScopeColumns[]): number[] {
  return unique(rows.flatMap((row) => ids(row.monuments)));
}

/** The item standing for each Explore monument (ExploreMonumentResolver.mainItemId), by id. */
export async function exploreMonumentItems(
  resolver: ExploreMonumentResolver,
  monumentIds: Iterable<number>
): Promise<Map<number, string>> {
  const items = new Map<number, string>();
  for (const id of new Set(monumentIds)) {
    const itemId = await resolver.mainItemId(id);
    if (itemId) items.set(id, itemId);
  }
  return items;
}
