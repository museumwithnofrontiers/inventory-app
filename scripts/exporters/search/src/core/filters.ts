/**
 * The search's filter labels and synonyms (ADR 005, search pass 6):
 *
 * - `filters/entities.json`: the countries, partners and Dynasty records the
 *   documents point to, each with its name in every language it has, as
 *   written, and how many documents point to it;
 * - `filters/tags-<language>-<category>.json`: the tags of one language and
 *   category, each with how many documents have it;
 * - `synonyms.json`: the glossary's spellings, each spelling of a term
 *   searching for the term's other spellings, as legacy's database search
 *   searched a glossary word's spellings (database_results.php).
 *
 * The labels are the inventory's own: nothing is filled from another language
 * or record. A label missing in one language falls back, at runtime, to the
 * whole record in another (the search component's rule).
 *
 * Pure functions over rows, like documents.ts.
 */

import { SCHEMA, type NameRow, type SearchDocument, type SpellingRow, type TagRow } from './documents.js'

export interface EntityLabel {
  id: string
  /** Documents pointing to it. */
  count: number
  /** Its name in each language it has one, as written. */
  labels: Record<string, string>
}

export interface EntitiesFile {
  schema: string
  countries: EntityLabel[]
  partners: EntityLabel[]
  dynasties: EntityLabel[]
}

export interface TagLabel {
  id: string
  label: string
  count: number
}

export interface TagsFile {
  schema: string
  language: string
  category: string
  /** Its tags, by label. */
  tags: TagLabel[]
}

export interface SynonymsFile {
  schema: string
  /** A spelling → the other spellings of every term it spells. */
  synonyms: Record<string, string[]>
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** The first name of each (id, language), in row order. */
function firstNames(rows: NameRow[]): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>()
  for (const row of rows) {
    const name = row.name?.trim()
    if (!name) continue
    const labels = out.get(row.id) ?? {}
    if (!(row.language in labels)) labels[row.language] = name
    out.set(row.id, labels)
  }
  return out
}

function entities(counts: Map<string, number>, names: Map<string, Record<string, string>>): EntityLabel[] {
  return [...counts.entries()]
    .map(([id, count]) => {
      const labels = names.get(id) ?? {}
      const sorted = Object.fromEntries(Object.keys(labels).sort().map(lang => [lang, labels[lang] as string]))
      return { id, count, labels: sorted }
    })
    .filter(entity => Object.keys(entity.labels).length > 0)
    .sort(byId)
}

function count(map: Map<string, number>, id: string | null): void {
  if (id) map.set(id, (map.get(id) ?? 0) + 1)
}

/** The countries, partners and dynasties the documents point to. A record with no name in any language is left out. */
export function entitiesFile(
  documents: SearchDocument[],
  rows: { partners: NameRow[]; countries: NameRow[]; dynasties: NameRow[] }
): EntitiesFile {
  const countries = new Map<string, number>()
  const partners = new Map<string, number>()
  const dynasties = new Map<string, number>()
  for (const doc of documents) {
    count(countries, doc.country_id)
    count(partners, doc.partner_id)
    for (const id of doc.dynasty_ids) count(dynasties, id)
  }
  return {
    schema: SCHEMA,
    countries: entities(countries, firstNames(rows.countries)),
    partners: entities(partners, firstNames(rows.partners)),
    dynasties: entities(dynasties, firstNames(rows.dynasties)),
  }
}

/**
 * One file per tag language and category, keyed `<language>-<category>`: the
 * tags the documents have, each with its count. Sorted by label, then id, so
 * two exports are identical.
 */
export function tagFiles(documents: SearchDocument[], tags: TagRow[]): Map<string, TagsFile> {
  const shipped = new Set(documents.map(doc => doc.id))
  const items = new Map<string, Set<string>>()
  const info = new Map<string, { category: string; label: string; language: string }>()
  for (const tag of tags) {
    const label = tag.label.trim()
    if (!shipped.has(tag.item_id) || label === '' || tag.language === null) continue
    info.set(tag.tag_id, { category: tag.category, label, language: tag.language })
    const set = items.get(tag.tag_id) ?? new Set<string>()
    set.add(tag.item_id)
    items.set(tag.tag_id, set)
  }
  const files = new Map<string, TagsFile>()
  for (const [id, { category, label, language }] of info) {
    const key = `${language}-${category}`
    const file = files.get(key) ?? { schema: SCHEMA, language, category, tags: [] }
    file.tags.push({ id, label, count: items.get(id)?.size ?? 0 })
    files.set(key, file)
  }
  for (const file of files.values()) file.tags.sort((a, b) => a.label.localeCompare(b.label, file.language) || byId(a, b))
  return new Map([...files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/**
 * The glossary's spellings as synonyms: each spelling searches every other
 * spelling of the terms it belongs to, in every language. Spellings are
 * compared without case; a spelling is kept as first written.
 */
export function synonymsFile(spellings: SpellingRow[]): SynonymsFile {
  const terms = new Map<string, string[]>()
  for (const row of spellings) {
    const spelling = row.spelling.trim().replace(/\s+/g, ' ')
    if (spelling === '') continue
    const list = terms.get(row.glossary_id) ?? []
    if (!list.some(s => s.toLowerCase() === spelling.toLowerCase())) list.push(spelling)
    terms.set(row.glossary_id, list)
  }
  const out = new Map<string, Map<string, string>>()
  for (const list of terms.values()) {
    if (list.length < 2) continue
    for (const spelling of list) {
      const key = spelling.toLowerCase()
      const others = out.get(key) ?? new Map<string, string>()
      for (const other of list) if (other.toLowerCase() !== key && !others.has(other.toLowerCase())) others.set(other.toLowerCase(), other)
      out.set(key, others)
    }
  }
  const synonyms: Record<string, string[]> = {}
  for (const key of [...out.keys()].sort()) {
    synonyms[key] = [...(out.get(key) as Map<string, string>).values()].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))
  }
  return { schema: SCHEMA, synonyms }
}
