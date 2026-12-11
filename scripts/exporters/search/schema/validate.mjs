// @ts-check
/* global process, console */
/**
 * Checks a @museumwnf/search-data folder against mwnf.search/3
 * (mwnf.search-3.schema.json, ADR 005), the card lookup included, with no dependency, so that the
 * exporter's tests, the loader (scripts/search) and data-packages' CI can
 * all run it. data-packages keeps a copy in scripts/search-data.mjs: change
 * both together.
 *
 *   node validate.mjs <package-dir>   exits 1 and prints every error
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const SCHEMA = 'mwnf.search/3'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const LANG = /^[a-z]{2}$/
const ORIGIN = /^https:\/\/[^/?#@]+(\/[^/?#]+)*$/
const TYPES = ['object', 'monument', 'detail']
const DOC_KEYS = [
  'id', 'type', 'parent_id', 'mwnf_reference', 'owner_reference', 'start_date',
  'end_date', 'partner_id', 'country_id', 'project_id', 'dynasty_ids', 'tag_ids', 'picture', 'sites', 'languages',
  'tags', 'texts',
]
/**
 * Keys a document may hold besides DOC_KEYS. `backward_compatibility` (the
 * legacy key) is for comparison only; `date_to` is the last year the dates
 * cover, for the search site's year range.
 */
const OPTIONAL_DOC_KEYS = ['backward_compatibility', 'date_to']
const TEXT_LISTS = [
  'names', 'short_description', 'description', 'type', 'holder', 'dates', 'location', 'production_place',
  'provenance', 'methods', 'dynasty', 'artist', 'patron', 'history', 'keywords', 'materials', 'tags', 'partner',
]
const SHARDS = '0123456789abcdef'.split('').map(h => `documents/${h}.ndjson`)
const LOOKUPS = Array.from({ length: 256 }, (_, i) => `lookup/${i.toString(16).padStart(2, '0')}.json`)
/** The longest card description, in characters (code points). */
const DESCRIPTION_MAX = 300

/**
 * A card text: one trimmed line of at most DESCRIPTION_MAX characters, or empty.
 *
 * @param {unknown} value
 */
function isSummary(value) {
  return typeof value === 'string' && !/[\n\r\t]/.test(value) && value === value.trim() && Array.from(value).length <= DESCRIPTION_MAX
}

/** @param {unknown} v */
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
/** @param {unknown} v */
const isStrings = v => Array.isArray(v) && v.every(s => typeof s === 'string' && s !== '')
/** @param {unknown} v */
const nullableString = v => v === null || typeof v === 'string'

/**
 * The errors of one document; empty when it is valid.
 *
 * @param {unknown} doc
 * @param {Set<string>} slugs
 * @param {Map<string, string>} [origins] each slug's origin, to check a link's `url`
 * @returns {string[]}
 */
export function documentErrors(doc, slugs, origins = new Map()) {
  if (!isObject(doc)) return ['not an object']
  const d = /** @type {Record<string, unknown>} */ (doc)
  const errors = []
  const keys = Object.keys(d)
  for (const key of DOC_KEYS) if (!keys.includes(key)) errors.push(`missing "${key}"`)
  for (const key of keys) if (!DOC_KEYS.includes(key) && !OPTIONAL_DOC_KEYS.includes(key)) errors.push(`unknown "${key}"`)
  if ('date_to' in d && d['date_to'] !== null && !Number.isInteger(d['date_to'])) errors.push('"date_to" is not an integer or null')
  if (typeof d['id'] !== 'string' || !UUID.test(d['id'])) errors.push('"id" is not a UUID')
  if (!TYPES.includes(/** @type {string} */ (d['type']))) errors.push(`"type" ${JSON.stringify(d['type'])} is not searched`)
  for (const key of ['dynasty_ids', 'tag_ids']) {
    const list = d[key]
    if (!Array.isArray(list) || !list.every(id => typeof id === 'string' && UUID.test(id))) errors.push(`"${key}" is not a list of UUIDs`)
    else if (list.some((id, i) => i > 0 && id <= list[i - 1])) errors.push(`"${key}" is not sorted or repeats an id`)
  }
  for (const key of ['parent_id', 'partner_id', 'project_id']) {
    if (d[key] !== null && (typeof d[key] !== 'string' || !UUID.test(/** @type {string} */ (d[key])))) errors.push(`"${key}" is not a UUID or null`)
  }
  for (const key of ['mwnf_reference', 'owner_reference', 'country_id']) {
    if (!nullableString(d[key])) errors.push(`"${key}" is not a string or null`)
  }
  if ('backward_compatibility' in d && !nullableString(d['backward_compatibility'])) errors.push('"backward_compatibility" is not a string or null')
  for (const key of ['start_date', 'end_date']) {
    if (d[key] !== null && !Number.isInteger(d[key])) errors.push(`"${key}" is not an integer or null`)
  }
  if (d['picture'] !== null && (typeof d['picture'] !== 'string' || !d['picture'].startsWith('https://'))) {
    errors.push('"picture" is not an https address or null')
  }
  const sites = d['sites']
  if (!Array.isArray(sites) || sites.length === 0) errors.push('"sites" is empty: an item no site shows is left out')
  else {
    for (const link of sites) {
      const shape = isObject(link) ? Object.keys(link).sort().join() : ''
      if (shape !== 'path,site' && shape !== 'name,path,site,url') { errors.push('a site link is not {site, path} or {site, path, name, url}'); continue }
      const l = /** @type {Record<string, unknown>} */ (link)
      const site = l['site']
      const path = l['path']
      if (typeof site !== 'string' || !slugs.has(site)) errors.push(`site ${JSON.stringify(site)} is not in sites.json`)
      if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) errors.push(`path ${JSON.stringify(path)} is not a route`)
      if (shape === 'name,path,site,url') {
        if (typeof l['name'] !== 'string' || l['name'] === '') errors.push(`site ${JSON.stringify(site)}: the link has no name`)
        const origin = typeof site === 'string' ? origins.get(site) : undefined
        if (origin !== undefined && l['url'] !== `${origin}/#${path}`) errors.push(`site ${JSON.stringify(site)}: url ${JSON.stringify(l['url'])} is not its origin, "/#" and the path`)
        else if (typeof l['url'] !== 'string' || !l['url'].startsWith('https://')) errors.push(`site ${JSON.stringify(site)}: url is not an https address`)
      }
    }
  }
  const languages = d['languages']
  const texts = d['texts']
  if (!Array.isArray(languages) || !languages.every(l => typeof l === 'string' && LANG.test(l))) errors.push('"languages" is not a list of codes')
  if (!isStrings(d['tags'])) errors.push('"tags" is not a list of strings')
  if (!isObject(texts)) errors.push('"texts" is not an object')
  else {
    const t = /** @type {Record<string, unknown>} */ (texts)
    if (Array.isArray(languages) && Object.keys(t).sort().join() !== [...languages].sort().join()) errors.push('"texts" and "languages" differ')
    for (const [lang, value] of Object.entries(t)) {
      if (!isObject(value)) { errors.push(`texts.${lang} is not an object`); continue }
      const v = /** @type {Record<string, unknown>} */ (value)
      if (typeof v['name'] !== 'string') errors.push(`texts.${lang}.name is not a string`)
      if (!isSummary(v['summary'])) {
        errors.push(`texts.${lang}.summary is not one trimmed line of plain text of at most ${DESCRIPTION_MAX} characters`)
      }
      if (!nullableString(v['country'])) errors.push(`texts.${lang}.country is not a string or null`)
      for (const key of TEXT_LISTS) if (!isStrings(v[key])) errors.push(`texts.${lang}.${key} is not a list of strings`)
      for (const key of Object.keys(v)) if (key !== 'name' && key !== 'summary' && key !== 'country' && !TEXT_LISTS.includes(key)) errors.push(`texts.${lang}: unknown "${key}"`)
    }
  }
  return errors
}

/**
 * The errors of one card of the lookup; empty when it is valid.
 *
 * @param {unknown} entry
 * @param {Set<string>} slugs
 * @returns {string[]}
 */
export function lookupEntryErrors(entry, slugs) {
  if (!isObject(entry)) return ['not an object']
  const e = /** @type {Record<string, unknown>} */ (entry)
  const errors = []
  if (Object.keys(e).sort().join() !== 'picture,sites,texts') errors.push('is not {picture, sites, texts}')
  if (e['picture'] !== null && (typeof e['picture'] !== 'string' || !e['picture'].startsWith('https://'))) errors.push('"picture" is not an https address or null')
  const sites = e['sites']
  if (!Array.isArray(sites) || sites.length === 0) errors.push('"sites" is empty')
  else for (const link of sites) {
    const l = /** @type {Record<string, unknown>} */ (isObject(link) ? link : {})
    if (Object.keys(l).sort().join() !== 'path,site') { errors.push('a site link is not {site, path}'); continue }
    if (typeof l['site'] !== 'string' || !slugs.has(l['site'])) errors.push(`site ${JSON.stringify(l['site'])} is not in sites.json`)
    if (typeof l['path'] !== 'string' || !l['path'].startsWith('/') || l['path'].startsWith('//')) errors.push(`path ${JSON.stringify(l['path'])} is not a route`)
  }
  const texts = e['texts']
  if (!isObject(texts)) errors.push('"texts" is not an object')
  else for (const [lang, value] of Object.entries(/** @type {Record<string, unknown>} */ (texts))) {
    const v = /** @type {Record<string, unknown>} */ (isObject(value) ? value : {})
    if (!LANG.test(lang) || Object.keys(v).sort().join() !== 'description,name') { errors.push(`texts.${lang} is not {name, description}`); continue }
    if (typeof v['name'] !== 'string' || v['name'] === '') errors.push(`texts.${lang}.name is not a name`)
    const d = v['description']
    if (typeof d !== 'string' || /[\n\r\t]/.test(d) || d !== d.trim() || Array.from(d).length > DESCRIPTION_MAX) {
      errors.push(`texts.${lang}.description is not one trimmed line of at most ${DESCRIPTION_MAX} characters`)
    }
  }
  return errors
}

/**
 * Every error of a package folder; empty when it is valid.
 *
 * @param {string} dir
 * @returns {{ errors: string[], documents: number, ids: string[] }}
 */
export function validatePackage(dir) {
  /** @type {string[]} */
  const errors = []
  /** @param {string} file */
  const read = file => {
    const path = join(dir, file)
    if (!existsSync(path)) { errors.push(`${file}: missing`); return null }
    return readFileSync(path, 'utf-8')
  }
  /** @param {string} file */
  const readJson = file => {
    const text = read(file)
    if (text === null) return null
    try { return JSON.parse(text) } catch (err) { errors.push(`${file}: invalid JSON (${err instanceof Error ? err.message : err})`); return null }
  }

  const manifest = readJson('manifest.json')
  const sitesFile = readJson('sites.json')
  const slugs = new Set()
  /** @type {Map<string, string>} */
  const origins = new Map()
  if (sitesFile) {
    if (sitesFile.schema !== SCHEMA) errors.push(`sites.json: schema ${JSON.stringify(sitesFile.schema)} is not ${SCHEMA}`)
    for (const site of Array.isArray(sitesFile.sites) ? sitesFile.sites : []) {
      if (typeof site?.slug !== 'string' || !SLUG.test(site.slug)) { errors.push(`sites.json: slug ${JSON.stringify(site?.slug)} is not a slug`); continue }
      if (slugs.has(site.slug)) errors.push(`sites.json: slug ${site.slug} twice`)
      slugs.add(site.slug)
      if (typeof site.origin === 'string') origins.set(site.slug, site.origin)
      if (typeof site.origin !== 'string' || !ORIGIN.test(site.origin)) errors.push(`sites.json: ${site.slug}'s origin is not a plain https address`)
      if (typeof site.item_path !== 'string' || !site.item_path.startsWith('/') || !site.item_path.includes(':id')) errors.push(`sites.json: ${site.slug}'s item_path is not a route with :id`)
      if (site.parent !== null && (typeof site.parent !== 'string' || !SLUG.test(site.parent))) errors.push(`sites.json: ${site.slug}'s parent is not a slug or null`)
      if (typeof site.name !== 'string' || site.name === '') errors.push(`sites.json: ${site.slug} has no name`)
    }
    if ('filter_sites' in sitesFile) {
      const list = sitesFile.filter_sites
      if (!Array.isArray(list)) errors.push('sites.json: filter_sites is not a list')
      else for (const slug of list) if (typeof slug !== 'string' || !slugs.has(slug)) errors.push(`sites.json: filter_sites names ${JSON.stringify(slug)}, which is not in sites`)
    }
  }
  if (manifest && manifest.schema !== SCHEMA) errors.push(`manifest.json: schema ${JSON.stringify(manifest.schema)} is not ${SCHEMA}`)
  if (manifest && 'export_id' in manifest && !/^\d{8}T\d{4}Z$/.test(String(manifest.export_id))) {
    errors.push(`manifest.json: export_id ${JSON.stringify(manifest.export_id)} is not YYYYMMDDTHHMMZ`)
  }
  if (manifest && !('language_details' in manifest)) errors.push('manifest.json: no language_details')
  if (manifest && 'language_details' in manifest) {
    const details = manifest.language_details
    const codes = Array.isArray(manifest.languages) ? manifest.languages : []
    if (!Array.isArray(details)) errors.push('manifest.json: language_details is not a list')
    else {
      if (details.map((/** @type {any} */ l) => l?.code).join() !== codes.join()) errors.push('manifest.json: language_details and languages differ')
      for (const l of details) {
        if (!isObject(l) || typeof l.code !== 'string' || !LANG.test(l.code) || typeof l.id !== 'string' || !/^[a-z]{3}$/.test(l.id) || typeof l.name !== 'string' || l.name === '' || typeof l.locale !== 'string' || !/^[a-z]{3}$/.test(l.locale)) {
          errors.push(`manifest.json: language_details entry ${JSON.stringify(l)} is not {code, id, name, locale}`)
        }
      }
    }
  }

  const ids = []
  const shardInfo = new Map((Array.isArray(manifest?.shards) ? manifest.shards : []).map((/** @type {any} */ s) => [s.file, s]))
  for (const file of SHARDS) {
    const text = read(file)
    if (text === null) continue
    const info = /** @type {any} */ (shardInfo.get(file))
    const sha = createHash('sha256').update(text, 'utf-8').digest('hex')
    if (!info) errors.push(`manifest.json: no entry for ${file}`)
    else if (info.sha256 !== sha) errors.push(`${file}: SHA-256 differs from the manifest`)
    if (text !== '' && !text.endsWith('\n')) errors.push(`${file}: does not end with a newline`)
    const lines = text === '' ? [] : text.slice(0, -1).split('\n')
    if (info && info.documents !== lines.length) errors.push(`${file}: ${lines.length} documents, the manifest says ${info.documents}`)
    let previous = ''
    lines.forEach((line, i) => {
      let doc
      try { doc = JSON.parse(line) } catch { errors.push(`${file}:${i + 1}: invalid JSON`); return }
      const id = typeof doc?.id === 'string' ? doc.id : ''
      for (const e of documentErrors(doc, slugs, origins)) errors.push(`${file}:${i + 1} (${id}): ${e}`)
      if (id && id.charAt(0) !== file.charAt(10)) errors.push(`${file}:${i + 1}: ${id} belongs in another shard`)
      if (id && id <= previous) errors.push(`${file}:${i + 1}: ${id} is out of order or repeated`)
      previous = id
      ids.push(id)
    })
  }
  const synonyms = readJson('synonyms.json')
  if (synonyms) {
    if (synonyms.schema !== SCHEMA) errors.push(`synonyms.json: schema ${JSON.stringify(synonyms.schema)} is not ${SCHEMA}`)
    if (!isObject(synonyms.synonyms)) errors.push('synonyms.json: synonyms is not an object')
    else for (const [word, list] of Object.entries(synonyms.synonyms)) {
      if (word === '' || word !== word.toLowerCase() || !isStrings(list) || list.length === 0) errors.push(`synonyms.json: ${JSON.stringify(word)} is not a lowercase spelling with a list of spellings`)
    }
  }
  const entities = readJson('filters/entities.json')
  if (entities) {
    if (entities.schema !== SCHEMA) errors.push(`filters/entities.json: schema ${JSON.stringify(entities.schema)} is not ${SCHEMA}`)
    for (const kind of ['countries', 'partners', 'dynasties']) {
      const list = entities[kind]
      if (!Array.isArray(list)) { errors.push(`filters/entities.json: ${kind} is not a list`); continue }
      for (const e of list) {
        const labels = isObject(e?.labels) ? Object.entries(e.labels) : []
        if (typeof e?.id !== 'string' || e.id === '' || !Number.isInteger(e.count) || e.count < 1 || labels.length === 0 || !labels.every(([l, v]) => LANG.test(l) && typeof v === 'string' && v !== '')) {
          errors.push(`filters/entities.json: a ${kind} entry is not {id, count, labels}`)
        }
      }
    }
  }
  const filterFiles = existsSync(join(dir, 'filters')) ? readdirSync(join(dir, 'filters')).filter(f => f.startsWith('tags-')) : []
  const languages = Array.isArray(manifest?.languages) ? manifest.languages : []
  for (const name of filterFiles) {
    const file = `filters/${name}`
    const match = /^tags-([a-z]{2})-([a-z-]+).json$/.exec(name)
    if (!match || !languages.includes(match[1])) { errors.push(`${file}: not tags-<a package language>-<category>.json`); continue }
    const tags = readJson(file)
    if (!tags) continue
    if (tags.schema !== SCHEMA || tags.language !== match[1] || tags.category !== match[2] || !Array.isArray(tags.tags)) { errors.push(`${file}: not {schema, language, category, tags}`); continue }
    if (!tags.tags.every((/** @type {any} */ t) => typeof t?.id === 'string' && UUID.test(t.id) && typeof t.label === 'string' && t.label !== '' && Number.isInteger(t.count) && t.count > 0)) {
      errors.push(`${file}: tags is not a list of {id, label, count}`)
    }
  }
  // The card lookup (#2427), from search-data 2.1.0: when the package has
  // one, it holds the 256 files and exactly the documents' items.
  if (existsSync(join(dir, 'lookup'))) {
    const names = new Set(readdirSync(join(dir, 'lookup')).map(name => `lookup/${name}`))
    for (const name of names) if (!LOOKUPS.includes(name)) errors.push(`${name}: not lookup/<00-ff>.json`)
    const expected = new Set(ids)
    const seen = new Set()
    for (const file of LOOKUPS) {
      if (!names.has(file)) { errors.push(`${file}: missing`); continue }
      const lookup = readJson(file)
      if (!lookup) continue
      if (lookup.schema !== SCHEMA || !isObject(lookup.items) || Object.keys(lookup).sort().join() !== 'items,schema') { errors.push(`${file}: not {schema, items}`); continue }
      let previous = ''
      for (const [id, entry] of Object.entries(lookup.items)) {
        if (!UUID.test(id)) { errors.push(`${file}: ${JSON.stringify(id)} is not a UUID`); continue }
        if (`lookup/${id.slice(0, 2)}.json` !== file) errors.push(`${file}: ${id} belongs in another file`)
        if (id <= previous) errors.push(`${file}: ${id} is out of order`)
        previous = id
        if (!expected.has(id)) errors.push(`${file}: ${id} is in no document`)
        seen.add(id)
        for (const e of lookupEntryErrors(entry, slugs)) errors.push(`${file} (${id}): ${e}`)
      }
    }
    const missing = ids.filter(id => !seen.has(id))
    if (missing.length > 0) errors.push(`lookup: ${missing.length} documents have no card, the first ${missing[0]}`)
  }
  if (manifest?.counts && manifest.counts.documents !== ids.length) {
    errors.push(`manifest.json: counts.documents is ${manifest.counts.documents}, the shards hold ${ids.length}`)
  }
  return { errors, documents: ids.length, ids }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2]
  if (!dir) { console.error('usage: node validate.mjs <package-dir>'); process.exit(64) }
  const { errors, documents } = validatePackage(dir)
  for (const e of errors.slice(0, 200)) console.error(`error: ${e}`)
  if (errors.length > 200) console.error(`… and ${errors.length - 200} more`)
  console.log(errors.length === 0 ? `ok: ${documents} documents, ${SCHEMA}` : `${errors.length} errors`)
  process.exit(errors.length === 0 ? 0 : 1)
}
