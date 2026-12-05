/**
 * The site records' collections, and the one legacy lookup left.
 *
 * The instance file names the site records' pages by model id (pass 6,
 * G3–G5): a scope's lists and a banner's `country` and `location` by
 * collection id, an itinerary's countries by ISO-3 country id. The package
 * ships them as `scope_ids` and `targets` (collections that ship nowhere
 * left out) and an itinerary's `country_ids`, by country collection.
 *
 * An Explore monument has no item of its own yet (D1, G2), so a monument id
 * stays legacy: `scope.monuments` is the one list left in `scope`, and a
 * banner keeps its `monument`.
 *
 * `legacyPaths` (legacy id → collection id, from the collections' legacy
 * keys) is left only for the theme texts' `country_texts`, keyed by legacy
 * country code until they are child collections (D5, after the re-import).
 * The old addresses are the site's own fixed list (E1).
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

/** A site record's scope lists of collection ids. */
const SCOPE_LISTS = ['themes', 'countries', 'territories', 'locations', 'itineraries'] as const

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const resolve = (paths: LegacyPaths, kind: LegacyKind, id: unknown): string | null =>
  id === null || id === undefined ? null : (paths[kind][String(id)] ?? null)

const shippedId = (shipped: ReadonlySet<string>, id: unknown): string | null =>
  typeof id === 'string' && shipped.has(id) ? id : null

/**
 * A site record as it ships: `scope_ids`, each list of the scope's
 * collection ids, ids that ship nowhere left out; `scope` keeps only
 * `monuments`, legacy, which has no counterpart. A banner's `country` and
 * `location` become `targets`.
 */
function withIds(record: unknown, shipped: ReadonlySet<string>): unknown {
  if (!isObject(record)) return record
  let out: Record<string, unknown> = record
  if (isObject(record['scope'])) {
    const scope = record['scope']
    const ids: Record<string, string[]> = {}
    for (const list of SCOPE_LISTS) {
      const values = scope[list]
      if (!Array.isArray(values)) continue
      ids[list] = [...new Set(values.map(value => shippedId(shipped, value)).filter((id): id is string => !!id))]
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
        country: shippedId(shipped, record['country']),
        location: shippedId(shipped, record['location']),
      },
    }
  }
  return out
}

/**
 * The root's `extra` with every site record's pages as they ship: the
 * featured partnerships and banners (`explore_home`), and every list of the
 * travel layer (`explore_travel`). Anything else comes back as it was.
 */
export function withScopeIds(extra: unknown, shipped: ReadonlySet<string>): unknown {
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
          Array.isArray(list) ? list.map(record => withIds(record, shipped)) : list,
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
 * An itinerary's `extra` with its instance-file countries (ISO-3 country
 * ids, `explore_itinerary.countries`) also by Explore country collection,
 * `explore_itinerary.country_ids` (pass 3, A4; pass 6, G3), in their order,
 * countries with no shipped country collection left out. `countryCollections`
 * is ISO-3 id → the shipped collection that carries that `country_id`.
 */
export function withItineraryCountryIds(extra: unknown, countryCollections: ReadonlyMap<string, string>): unknown {
  if (!isObject(extra) || !isObject(extra['explore_itinerary'])) return extra
  const itinerary = extra['explore_itinerary']
  if (!Array.isArray(itinerary['countries'])) return extra
  const ids = (itinerary['countries'] as unknown[])
    .map(country => (typeof country === 'string' ? (countryCollections.get(country) ?? null) : null))
    .filter((id): id is string => !!id)
  return { ...extra, explore_itinerary: { ...itinerary, country_ids: [...new Set(ids)] } }
}
