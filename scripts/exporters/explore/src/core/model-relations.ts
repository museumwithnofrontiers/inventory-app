import type { Database } from './database.js'

/**
 * A collection's relations as the model holds them (pass 1, no legacy key):
 * the collections it links to, by kind (`collection_collection.kind`:
 * location, territory, theme, additional_region, historical_background), in
 * their display order, and its countries (`collection_country`, ISO-3 ids),
 * in theirs.
 */
export interface ModelRelations {
  related: Record<string, string[]>
  countries: string[]
}

const CHUNK = 500

/** The relations of these collections, by collection id; one with none is left out. */
export async function loadModelRelations(db: Database, collectionIds: string[]): Promise<Map<string, ModelRelations>> {
  const out = new Map<string, ModelRelations>()
  const entry = (id: string): ModelRelations => {
    let relations = out.get(id)
    if (!relations) {
      relations = { related: {}, countries: [] }
      out.set(id, relations)
    }
    return relations
  }
  const unique = [...new Set(collectionIds)]
  for (let start = 0; start < unique.length; start += CHUNK) {
    const ids = unique.slice(start, start + CHUNK)
    const marks = ids.map(() => '?').join(', ')
    const links = await db.query<{ collection_id: string; kind: string; related_collection_id: string }>(
      `SELECT collection_id, kind, related_collection_id FROM collection_collection
       WHERE collection_id IN (${marks})
       ORDER BY collection_id, kind, display_order, related_collection_id`,
      ids
    )
    for (const row of links) (entry(row.collection_id).related[row.kind] ??= []).push(row.related_collection_id)
    const countries = await db.query<{ collection_id: string; country_id: string }>(
      `SELECT collection_id, country_id FROM collection_country
       WHERE collection_id IN (${marks})
       ORDER BY collection_id, display_order, country_id`,
      ids
    )
    for (const row of countries) entry(row.collection_id).countries.push(row.country_id)
  }
  return out
}
