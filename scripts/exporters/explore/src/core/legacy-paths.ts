/**
 * Legacy ids, resolved once in the exporter (pass 1, S1, S8, S14, S19).
 *
 * Explore's legacy addresses (`/themes/t-1/c-es/tr-8/l-337`) and the site
 * records in the instance file (`scope: { themes: [1], countries: ['tr'] }`,
 * a banner's `country` and `location`) name collections by legacy id. The
 * package ships those ids resolved to the shipped collections' ids, so the
 * site never rebuilds a legacy key:
 *
 * - `manifest.legacy_paths`: per legacy kind, legacy id → collection id, a
 *   lookup frozen at cutover for the old addresses;
 * - `scope_ids` in place of each site record's legacy scope lists, and
 *   `targets` in place of a banner's legacy `country` and `location`.
 *
 * An Explore monument has no collection or record of its own yet (pass 2,
 * G2), so a monument id stays legacy: `scope.monuments` is the one list left
 * in `scope`, and a banner keeps its `monument`.
 */

/** The legacy kinds an address or a scope names, as the collections' legacy keys spell them. */
export const LEGACY_KINDS = ['thematiccycle', 'country', 'region', 'location', 'itinerary'] as const
export type LegacyKind = (typeof LEGACY_KINDS)[number]
export type LegacyPaths = Record<LegacyKind, Record<string, string>>

const KEY = /^mwnf3_explore:([a-z]+):(.+)$/

/**
 * Per legacy kind, each shipped collection's legacy id to its id, keys
 * sorted so two exports of one database are byte-identical.
 */
export function legacyPaths(rows: { id: string; backward_compatibility: string | null }[]): LegacyPaths {
  const found = Object.fromEntries(LEGACY_KINDS.map(kind => [kind, new Map<string, string>()])) as Record<
    LegacyKind,
    Map<string, string>
  >
  for (const row of rows) {
    const match = KEY.exec(row.backward_compatibility ?? '')
    if (!match || !(LEGACY_KINDS as readonly string[]).includes(match[1]!)) continue
    const ids = found[match[1] as LegacyKind]
    if (!ids.has(match[2]!)) ids.set(match[2]!, row.id)
  }
  return Object.fromEntries(
    LEGACY_KINDS.map(kind => [
      kind,
      Object.fromEntries([...found[kind]].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    ])
  ) as LegacyPaths
}

/** A site record's scope lists, each with the legacy kind its ids are. */
const SCOPE_KINDS: Record<string, LegacyKind> = {
  themes: 'thematiccycle',
  countries: 'country',
  territories: 'region',
  locations: 'location',
  itineraries: 'itinerary',
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const resolve = (paths: LegacyPaths, kind: LegacyKind, id: unknown): string | null =>
  id === null || id === undefined ? null : (paths[kind][String(id)] ?? null)

/**
 * A site record with its scope resolved: `scope_ids`, each list by
 * collection id, ids that ship nowhere left out; `scope` keeps only
 * `monuments`, legacy, which has no counterpart. A banner's `country` and
 * `location` become `targets`, by collection id.
 */
function withIds(record: unknown, paths: LegacyPaths): unknown {
  if (!isObject(record)) return record
  let out: Record<string, unknown> = record
  if (isObject(record['scope'])) {
    const scope = record['scope']
    const ids: Record<string, string[]> = {}
    for (const [list, kind] of Object.entries(SCOPE_KINDS)) {
      const values = scope[list]
      if (!Array.isArray(values)) continue
      ids[list] = [...new Set(values.map(value => resolve(paths, kind, value)).filter((id): id is string => !!id))]
    }
    const { scope: _legacy, ...rest } = out
    out = {
      ...rest,
      ...(Array.isArray(scope['monuments']) ? { scope: { monuments: scope['monuments'] } } : {}),
      scope_ids: ids,
    }
  }
  if ('country' in record || 'location' in record) {
    const { country: _country, location: _location, ...rest } = out
    out = {
      ...rest,
      targets: {
        country: resolve(paths, 'country', record['country']),
        location: resolve(paths, 'location', record['location']),
      },
    }
  }
  return out
}

/**
 * The root's `extra` with every site record's legacy ids resolved: the
 * featured partnerships and banners (`explore_home`), and every list of the
 * travel layer (`explore_travel`). Anything else comes back as it was.
 */
export function withScopeIds(extra: unknown, paths: LegacyPaths): unknown {
  if (!isObject(extra)) return extra
  let out: Record<string, unknown> = extra
  for (const section of ['explore_home', 'explore_travel']) {
    const value = extra[section]
    if (!isObject(value)) continue
    out = {
      ...out,
      [section]: Object.fromEntries(
        Object.entries(value).map(([key, list]) => [
          key,
          Array.isArray(list) ? list.map(record => withIds(record, paths)) : list,
        ])
      ),
    }
  }
  return out
}

/**
 * A theme text's `extra` with each country text (`country_texts[]`, keyed by
 * legacy country id `countryId`) also naming its country collection,
 * `countryCollectionId` (pass 3, A3), so the site finds a country's text by
 * the country's id. An entry whose country ships nowhere gets `null`. The
 * texts' model home is still to come (G6).
 */
export function withCountryTextIds(extra: unknown, paths: LegacyPaths): unknown {
  if (!isObject(extra) || !Array.isArray(extra['country_texts'])) return extra
  return {
    ...extra,
    country_texts: (extra['country_texts'] as unknown[]).map(entry =>
      isObject(entry) ? { ...entry, countryCollectionId: resolve(paths, 'country', entry['countryId']) } : entry
    ),
  }
}

/**
 * An itinerary's `extra` with its instance-file countries (legacy codes,
 * `explore_itinerary.countries`) also by country collection id,
 * `explore_itinerary.country_ids` (pass 3, A4), in their order, countries
 * that ship nowhere left out. Moving them into `collection_country` is a
 * data move for later.
 */
export function withItineraryCountryIds(extra: unknown, paths: LegacyPaths): unknown {
  if (!isObject(extra) || !isObject(extra['explore_itinerary'])) return extra
  const itinerary = extra['explore_itinerary']
  if (!Array.isArray(itinerary['countries'])) return extra
  const ids = (itinerary['countries'] as unknown[])
    .map(code => resolve(paths, 'country', code))
    .filter((id): id is string => !!id)
  return { ...extra, explore_itinerary: { ...itinerary, country_ids: [...new Set(ids)] } }
}
