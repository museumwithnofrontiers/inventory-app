/**
 * The files of @museumwnf/search-data besides the documents: `sites.json`,
 * the slug whitelist, and `manifest.json`.
 */

import { createHash } from 'crypto'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { INSTANCES_DIR, SLUG, type Site } from '../../../shared/sites.mjs'
import { ISO_LANGUAGE_CODES } from '../../../shared/iso-codes.mjs'
import { SCHEMA, type SearchDocument } from './documents.js'

export const PACKAGE_NAME = '@museumwnf/search-data'

/**
 * The sites the search covers: every instance file's site, less those the
 * search's own instance file (`search.json`) lists in `excluded_sites`. The
 * list is the search product's setting, as a site's settings are its own
 * instance file's: today the user's test library, which is no MWNF product.
 */
export function searchedSites(sites: Site[], dir: string = INSTANCES_DIR): Site[] {
  const file = join(dir, 'search.json')
  const excluded: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8'))['excluded_sites'] : undefined
  if (excluded === undefined) return sites
  if (!Array.isArray(excluded) || !excluded.every(slug => typeof slug === 'string')) {
    throw new Error(`${file}: "excluded_sites" must be a list of slugs.`)
  }
  for (const slug of excluded) {
    if (!sites.some(site => site.slug === slug)) {
      throw new Error(`${file}: "excluded_sites" names ${JSON.stringify(slug)}, which no instance file has.`)
    }
  }
  return sites.filter(site => !excluded.includes(site.slug))
}

export interface SiteEntry {
  slug: string
  name: string
  kind: string
  parent: string | null
  origin: string
  item_path: string
}

/**
 * The whitelist of sites: the only slugs the search site turns into links,
 * and the only origins it links to. Built from the instance files alone.
 */
export function sitesFile(
  sites: Site[],
  documents: SearchDocument[] = []
): { schema: string; sites: SiteEntry[]; filter_sites: string[] } {
  const entries = sites.map(site => {
    if (!SLUG.test(site.slug)) throw new Error(`Site slug ${JSON.stringify(site.slug)} is not a valid slug.`)
    let origin: URL
    try {
      origin = new URL(site.origin)
    } catch {
      throw new Error(`Site ${site.slug}: origin ${JSON.stringify(site.origin)} is not an address.`)
    }
    if (origin.protocol !== 'https:' || origin.username !== '' || origin.password !== '' || origin.search !== '' || origin.hash !== '') {
      throw new Error(`Site ${site.slug}: origin ${JSON.stringify(site.origin)} must be a plain https address.`)
    }
    return {
      slug: site.slug,
      name: site.name ?? site.slug,
      kind: site.kind,
      parent: site.parent ?? null,
      origin: site.origin,
      item_path: site.itemPath,
    }
  })
  entries.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
  // The sites a visitor can narrow a search to, in the order the search site
  // lists them: those at least one result opens in, by name. The search site
  // only displays this list.
  const linked = new Set(documents.flatMap(doc => doc.sites.map(link => link.site)))
  const filterSites = entries
    .filter(entry => linked.has(entry.slug))
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map(entry => entry.slug)
  return { schema: SCHEMA, sites: entries, filter_sites: filterSites }
}

export interface LanguageDetail {
  /** The two-letter key the documents use (ISO 639-1). */
  code: string
  /** The inventory's language id (ISO 639-3). */
  id: string
  /** The language's name in itself. */
  name: string
  /**
   * The code the search engine tokenizes the language by: the individual
   * language's ISO 639-3 code, which is the id itself except for a
   * macrolanguage (zho is searched as Mandarin, cmn; fas as Iranian Persian, pes).
   */
  locale: string
}

/** Macrolanguage ids the inventory holds → the individual language the search treats them as. */
const INDIVIDUAL_LANGUAGES: Readonly<Record<string, string>> = Object.freeze({ fas: 'pes', zho: 'cmn' })

/** Each two-letter code → the inventory's ISO 639-3 id. */
const LANGUAGE_IDS = new Map(Object.entries(ISO_LANGUAGE_CODES as Record<string, string>).map(([id, code]) => [code, id]))

/** The package's languages with their ISO 639-3 id, their own name and their search locale, so the search site and service map nothing. */
export function languageDetails(codes: string[]): LanguageDetail[] {
  return codes.map(code => {
    const id = LANGUAGE_IDS.get(code)
    if (id === undefined) throw new Error(`Language code '${code}' has no ISO 639-3 id.`)
    let name = code
    try {
      name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code
    } catch {
      // A runtime without the language's data keeps the code.
    }
    return { code, id, name, locale: INDIVIDUAL_LANGUAGES[id] ?? id }
  })
}

export interface Manifest {
  schema: string
  name: string
  generatedAt: string
  /** The run that wrote the export: its UTC time, `YYYYMMDDTHHMMZ` (ADR 008). */
  export_id: string
  languages: string[]
  /** `languages` with each one's ISO 639-3 id and its own name. */
  language_details: LanguageDetail[]
  counts: {
    documents: number
    excluded_no_site: number
    by_type: Record<string, number>
    by_language: Record<string, number>
    sites: number
  }
  shards: { file: string; documents: number; sha256: string }[]
}

/** An export id: the UTC time of the run, to the minute (ADR 008). */
export const EXPORT_ID = /^\d{8}T\d{4}Z$/

/**
 * The export id of a run: the one given, checked, or the UTC time `now` as
 * `YYYYMMDDTHHMMZ`. The export folder on the server is named after it.
 */
export function exportIdOf(given: string | undefined, now: Date): string {
  if (given !== undefined) {
    if (!EXPORT_ID.test(given)) throw new Error(`--export-id ${JSON.stringify(given)} is not YYYYMMDDTHHMMZ`)
    return given
  }
  return now.toISOString().replace(/[-:]/g, '').slice(0, 13) + 'Z'
}

export function manifestFile(
  documents: SearchDocument[],
  shards: Map<string, string>,
  excludedNoSite: number,
  siteCount: number,
  exportId: string
): Manifest {
  const byType: Record<string, number> = {}
  const byLanguage: Record<string, number> = {}
  for (const doc of documents) {
    byType[doc.type] = (byType[doc.type] ?? 0) + 1
    for (const lang of doc.languages) byLanguage[lang] = (byLanguage[lang] ?? 0) + 1
  }
  const sorted = (record: Record<string, number>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  const languages = Object.keys(byLanguage).sort()
  return {
    schema: SCHEMA,
    name: PACKAGE_NAME,
    generatedAt: new Date().toISOString(),
    export_id: exportId,
    languages,
    language_details: languageDetails(languages),
    counts: {
      documents: documents.length,
      excluded_no_site: excludedNoSite,
      by_type: sorted(byType),
      by_language: sorted(byLanguage),
      sites: siteCount,
    },
    shards: [...shards.entries()].map(([file, content]) => ({
      file,
      documents: content === '' ? 0 : content.split('\n').length - 1,
      sha256: createHash('sha256').update(content, 'utf-8').digest('hex'),
    })),
  }
}
