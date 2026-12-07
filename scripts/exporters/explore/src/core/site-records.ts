/**
 * The site records' collections (pass 6, G3–G5; pass 8, D5): no legacy
 * lookup is left.
 *
 * The instance file names the site records' pages by model id: a scope's
 * lists and a banner's `country` and `location` by collection id, an
 * itinerary's countries by ISO-3 country id. The package ships them as
 * `scope_ids` and `targets` (collections that ship nowhere left out) and an
 * itinerary's `country_ids`, by country collection. A theme's country texts
 * name their country by ISO-3 id (`country_id`, since the pass 8 import) and
 * ship its country collection too.
 *
 * A monument is the item that stands for it (pass 10 M2, G4/G5): a scope's
 * `monuments` ship as `scope_ids.monuments` and a banner's `monument` as
 * `targets.monument`, items that ship nowhere left out. The site shows the
 * record on the monument whose records include that item. No legacy list is
 * left in `scope`. The old addresses are the site's own fixed list (E1).
 */

/** A site record's scope lists of collection ids. */
const SCOPE_LISTS = ['themes', 'countries', 'territories', 'locations', 'itineraries'] as const

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const shippedId = (shipped: ReadonlySet<string>, id: unknown): string | null =>
  typeof id === 'string' && shipped.has(id) ? id : null

/**
 * A site record as it ships: `scope_ids`, each list of the scope's
 * collection ids and its monuments' item ids, ids that ship nowhere left out.
 * A banner's `country`, `location` and `monument` become `targets`.
 */
function withIds(record: unknown, shipped: ReadonlySet<string>, items: ReadonlySet<string>): unknown {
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
    if (Array.isArray(scope['monuments'])) {
      ids['monuments'] = [
        ...new Set(scope['monuments'].map(value => shippedId(items, value)).filter((id): id is string => !!id)),
      ]
    }
    const { scope: _scope, ...rest } = out
    out = { ...rest, scope_ids: ids }
  }
  if ('country' in record || 'location' in record) {
    const { country: _country, location: _location, monument: _monument, ...rest } = out
    out = {
      ...rest,
      targets: {
        country: shippedId(shipped, record['country']),
        location: shippedId(shipped, record['location']),
        ...('monument' in record ? { monument: shippedId(items, record['monument']) } : {}),
      },
    }
  }
  return out
}

/**
 * The root's `extra` with every site record's pages as they ship: the
 * featured partnerships and banners (`explore_home`), and every list of the
 * travel layer (`explore_travel`), `shipped` the collections and `items` the
 * items that ship. Anything else comes back as it was.
 */
export function withScopeIds(
  extra: unknown,
  shipped: ReadonlySet<string>,
  items: ReadonlySet<string> = new Set()
): unknown {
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
          Array.isArray(list) ? list.map(record => withIds(record, shipped, items)) : list,
        ])
      ),
    }
  }
  return out
}

/**
 * A theme text's `extra` with each country text (`country_texts[]`, keyed by
 * ISO-3 country id `country_id`, pass 8, D5) also naming its country
 * collection, `countryCollectionId` (pass 3, A3), so the site finds a
 * country's text by the country's collection. An entry whose country ships
 * nowhere gets `null`. `countryCollections` is ISO-3 id → the shipped
 * collection that carries that `country_id`. The texts' model home is still
 * to come (G6).
 */
export function withCountryTextIds(extra: unknown, countryCollections: ReadonlyMap<string, string>): unknown {
  if (!isObject(extra) || !Array.isArray(extra['country_texts'])) return extra
  return {
    ...extra,
    country_texts: (extra['country_texts'] as unknown[]).map(entry =>
      isObject(entry)
        ? {
            ...entry,
            countryCollectionId:
              typeof entry['country_id'] === 'string' ? (countryCollections.get(entry['country_id']) ?? null) : null,
          }
        : entry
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
