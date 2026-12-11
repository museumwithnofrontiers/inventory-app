#!/usr/bin/env node
// @ts-check
/**
 * The search loader (M15 B3, ADR 005): loads one version of
 * @museumwnf/search-data into Meilisearch, and nothing else ever writes to it.
 *
 *   node loader.mjs                 load the pinned package (node_modules), unless it is
 *                                   live with the same settings.json
 *   node loader.mjs --from-dir <d>  load a local export instead (local Docker only)
 *   node loader.mjs --force         load even when that version is live
 *   node loader.mjs --rollback      swap back to the previous version
 *   node loader.mjs --export <d>    load an export the server wrote (ADR 008)
 *   node loader.mjs --latest        load the newest export in SEARCH_EXPORTS_DIR
 *                                   (default /opt/search/exports)
 *   --allow-shrink                  load even when the documents drop by more than 5%
 *   --result <file>                 also write the JSON result there (ADR 010)
 *
 * Environment: MEILI_URL (default http://127.0.0.1:7700), and the loader's key
 * in MEILI_KEY or in the file MEILI_KEY_FILE. The key is restricted to the
 * `items*` and `search_state` indexes; the master key is never used here.
 *
 * Steps (a failure at any step leaves the live index untouched):
 *   1. the package is checked against mwnf.search/3, shard SHA-256 included;
 *   2. `items_build` is created with settings.json, expanded to the package's languages,
 *      each with its search locale (the manifest's language_details);
 *   3. the documents are added, shard by shard, and every task is awaited;
 *   4. the count is checked against the manifest and probes.json is run, its
 *      reference probes on a record the package itself holds;
 *   5. `items_build` is swapped with `items`, and what was live becomes `items_previous`.
 *
 * Integrity and provenance of the npm tarball are checked before this runs,
 * by `npm ci` (the lockfile's integrity) and `npm audit signatures` (see
 * deploy-search-ovh.yml and the README).
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { validatePackage } from '../exporters/search/schema/validate.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const LIVE = 'items'
export const BUILD = 'items_build'
export const PREVIOUS = 'items_previous'
export const STATE = 'search_state'

/**
 * The locales Meilisearch accepts (its ISO 639-3 codes). A language outside
 * this list gets no locale: Meilisearch detects its script itself.
 */
export const MEILI_LOCALES = new Set([
  'afr', 'aka', 'amh', 'ara', 'aze', 'bel', 'ben', 'bul', 'cat', 'ces', 'cmn', 'dan', 'deu', 'ell', 'eng', 'epo',
  'est', 'fin', 'fra', 'guj', 'heb', 'hin', 'hrv', 'hun', 'hye', 'ind', 'ita', 'jav', 'jpn', 'kan', 'kat', 'khm',
  'kor', 'lat', 'lav', 'lit', 'mal', 'mar', 'mkd', 'mya', 'nep', 'nld', 'nob', 'ori', 'pan', 'pes', 'pol', 'por',
  'ron', 'rus', 'sin', 'slk', 'slv', 'sna', 'spa', 'srp', 'swe', 'tam', 'tel', 'tgl', 'tha', 'tuk', 'tur', 'ukr',
  'urd', 'uzb', 'vie', 'yid', 'zul',
])

/**
 * Each language's Meilisearch locale, as the package gives it: the manifest's
 * `language_details` `locale`. A locale Meilisearch doesn't know is left
 * out: it detects that script itself.
 *
 * @param {any} manifest the package's manifest.json
 * @returns {Record<string, string>} two-letter code → locale
 */
export function localesOf(manifest) {
  /** @type {Record<string, string>} */
  const locales = {}
  for (const { code, locale } of manifest.language_details ?? []) {
    if (typeof locale === 'string' && MEILI_LOCALES.has(locale)) locales[code] = locale
  }
  return locales
}

/** The fields a probe can take its words from (probes.json `from`). */
const PROBE_FIELDS = ['mwnf_reference', 'owner_reference', 'id']

/**
 * probes.json with each `from` probe made concrete on a record of the package
 * being loaded, so no release depends on one record staying as it is: the
 * record whose MWNF reference and holder's number are held by no other record
 * and are the longest such pair (ties: the first id), searched in English, else
 * in its first language with a name. The probe expects that record in the
 * first results.
 *
 * @param {any[]} probes probes.json `probes`
 * @param {any[]} documents the package's documents
 * @returns {any[]} the probes, every one with `lang` and `q`
 */
export function packageProbes(probes, documents) {
  if (!probes.some(p => p.from !== undefined)) return probes
  /** @type {Map<string, number>} */
  const seen = new Map()
  const count = (/** @type {string} */ key) => seen.set(key, (seen.get(key) ?? 0) + 1)
  for (const d of documents) {
    if (typeof d.mwnf_reference === 'string') count(`m:${d.mwnf_reference}`)
    if (typeof d.owner_reference === 'string') count(`o:${d.owner_reference}`)
  }
  const usable = (/** @type {unknown} */ v) => typeof v === 'string' && /\d/.test(v) && v.trim().length >= 4
  const langOf = (/** @type {any} */ d) => (d.texts?.en?.name ? 'en' : (d.languages ?? []).find((/** @type {string} */ l) => d.texts?.[l]?.name))
  let sample = null
  let best = -1
  for (const d of documents) {
    if (!usable(d.mwnf_reference) || !usable(d.owner_reference) || !langOf(d)) continue
    if (seen.get(`m:${d.mwnf_reference}`) !== 1 || seen.get(`o:${d.owner_reference}`) !== 1) continue
    const score = Math.min(d.mwnf_reference.length, d.owner_reference.length)
    if (score > best || (score === best && d.id < sample.id)) { sample = d; best = score }
  }
  return probes.map(p => {
    if (p.from === undefined) return p
    if (!PROBE_FIELDS.includes(p.from)) throw new Error(`probe "${p.why}": from must be one of ${PROBE_FIELDS.join(', ')}`)
    if (!sample) throw new Error(`probe "${p.why}": the package has no record with a reference number and a holder's number of its own`)
    return { why: p.why, lang: langOf(sample), q: sample[p.from], id: sample.id, ...(p.top ? { top: p.top } : {}) }
  })
}

/**
 * The synonyms of settings.json with the package's (synonyms.json, the
 * glossary's spellings) added: each word's lists joined, without repeats.
 *
 * @param {Record<string, string[]>} [own] settings.json synonyms
 * @param {Record<string, string[]>} [fromPackage] synonyms.json synonyms
 * @returns {Record<string, string[]>}
 */
export function mergeSynonyms(own = {}, fromPackage = {}) {
  /** @type {Record<string, string[]>} */
  const out = {}
  for (const source of [own, fromPackage]) {
    for (const [word, list] of Object.entries(source)) {
      const key = word.toLowerCase()
      const merged = out[key] ?? []
      for (const other of list) if (!merged.some(m => m.toLowerCase() === other.toLowerCase())) merged.push(other)
      out[key] = merged
    }
  }
  return out
}

/**
 * Meilisearch settings from settings.json: every `texts.*.` field expanded
 * to each language, in order, and the package's synonyms added.
 *
 * @param {any} template settings.json
 * @param {string[]} languages the package's languages
 * @param {Record<string, string>} [locales] each language's locale (localesOf)
 * @param {Record<string, string[]>} [synonyms] the package's synonyms.json synonyms
 */
export function expandSettings(template, languages, locales = {}, synonyms = {}) {
  /** @param {string[]} fields */
  const PATTERN = 'texts.*.'
  const expand = fields =>
    fields.flatMap(f => (f.startsWith(PATTERN) ? languages.map(l => `texts.${l}.${f.slice(PATTERN.length)}`) : [f]))
  const localizedAttributes = languages
    .filter(l => locales[l])
    .map(l => ({ attributePatterns: [`texts.${l}.*`], locales: [locales[l]] }))
  return {
    searchableAttributes: expand(template.searchable),
    displayedAttributes: expand(template.displayed),
    filterableAttributes: template.filterable,
    sortableAttributes: template.sortable,
    localizedAttributes,
    synonyms: mergeSynonyms(template.synonyms, synonyms),
    typoTolerance: { disableOnAttributes: template.exact },
    pagination: { maxTotalHits: template.maxTotalHits },
    faceting: { maxValuesPerFacet: template.maxValuesPerFacet },
  }
}

/**
 * A short fingerprint of settings.json. The live state records it, so a
 * change of settings alone (a new filterable field, say) loads the same
 * version again: settings are only ever set on items_build.
 *
 * @param {any} settings settings.json
 */
export function settingsFingerprint(settings) {
  return createHash('sha256').update(JSON.stringify(settings)).digest('hex').slice(0, 12)
}

/** A minimal Meilisearch client: JSON in and out, every task awaited. */
export class Meili {
  /**
   * @param {string} url
   * @param {string} key
   * @param {typeof fetch} [fetchImpl]
   */
  constructor(url, key, fetchImpl = fetch) {
    this.url = url.replace(/\/+$/, '')
    this.key = key
    this.fetch = fetchImpl
  }

  /**
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @param {{ raw?: string, contentType?: string, allow404?: boolean }} [options]
   */
  async request(method, path, body, options = {}) {
    const headers = { Authorization: `Bearer ${this.key}` }
    let payload
    if (options.raw !== undefined) {
      payload = options.raw
      headers['Content-Type'] = options.contentType ?? 'application/x-ndjson'
    } else if (body !== undefined) {
      payload = JSON.stringify(body)
      headers['Content-Type'] = 'application/json'
    }
    const response = await this.fetch(`${this.url}${path}`, { method, headers, body: payload })
    if (response.status === 404 && options.allow404) return null
    const text = await response.text()
    const json = text ? JSON.parse(text) : null
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${json?.message ?? text}`)
    return json
  }

  /** @param {{ taskUid: number } | null} task */
  async wait(task, timeoutMs = 30 * 60 * 1000) {
    if (!task) return null
    const started = Date.now()
    for (let delay = 50; ; delay = Math.min(delay * 2, 2000)) {
      const t = await this.request('GET', `/tasks/${task.taskUid}`)
      if (t.status === 'succeeded') return t
      if (t.status === 'failed' || t.status === 'canceled') throw new Error(`task ${task.taskUid} ${t.status}: ${t.error?.message ?? ''}`)
      if (Date.now() - started > timeoutMs) throw new Error(`task ${task.taskUid} did not finish in time`)
      await new Promise(r => setTimeout(r, delay))
    }
  }

  /** @param {string} uid */
  async exists(uid) {
    return (await this.request('GET', `/indexes/${uid}`, undefined, { allow404: true })) !== null
  }

  /** @param {string} uid */
  async drop(uid) {
    // Meilisearch enqueues the deletion of a missing index and fails the task, so ask first.
    if (!(await this.exists(uid))) return
    await this.wait(await this.request('DELETE', `/indexes/${uid}`))
  }

  /** @param {string} uid */
  async create(uid) {
    await this.wait(await this.request('POST', '/indexes', { uid, primaryKey: 'id' }))
  }

  /** @param {string} a @param {string} b */
  async swap(a, b) {
    await this.wait(await this.request('POST', '/swap-indexes', [{ indexes: [a, b] }]))
  }

  /** @returns {Promise<{ live: any, previous: any }>} */
  async state() {
    const doc = (await this.exists(STATE)) ? await this.request('GET', `/indexes/${STATE}/documents/state`, undefined, { allow404: true }) : null
    return { live: doc?.live ?? null, previous: doc?.previous ?? null }
  }

  /** @param {{ live: any, previous: any }} state */
  async saveState(state) {
    if (!(await this.exists(STATE))) await this.create(STATE)
    await this.wait(await this.request('POST', `/indexes/${STATE}/documents`, [{ id: 'state', ...state }]))
  }
}

/** The folder name and manifest `export_id` of a server export (ADR 008). */
export const EXPORT_ID = /^\d{8}T\d{4}Z$/

/** The most a load may drop the document count by without --allow-shrink. */
export const SHRINK_LIMIT = 0.05

/**
 * The version of a package folder: a server export's `export_id`, a
 * package's package.json version, or a local export's hash.
 */
export function versionOf(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))
  if (typeof manifest.export_id === 'string' && EXPORT_ID.test(manifest.export_id)) return manifest.export_id
  const pkg = join(dir, 'package.json')
  if (existsSync(pkg)) return JSON.parse(readFileSync(pkg, 'utf-8')).version
  return `local-${createHash('sha256').update(readFileSync(join(dir, 'manifest.json'))).digest('hex').slice(0, 12)}`
}

/**
 * The newest export in `root`: the last folder named by an export id.
 *
 * @param {string} root
 */
export function latestExport(root) {
  const ids = existsSync(root) ? readdirSync(root).filter(name => EXPORT_ID.test(name)).sort() : []
  if (ids.length === 0) throw new Error(`there is no export in ${root}`)
  return join(root, ids[ids.length - 1])
}

/**
 * Why a load would drop too many documents, or null. The live count is the
 * one the state records.
 *
 * @param {number} documents
 * @param {number | undefined} live
 */
export function shrinkError(documents, live) {
  if (!live || documents >= live * (1 - SHRINK_LIMIT)) return null
  const drop = ((live - documents) / live) * 100
  return `the export holds ${documents} documents, ${drop.toFixed(1)}% fewer than the ${live} live: pass --allow-shrink if that is expected`
}

/** The pinned package's folder in this directory's node_modules. */
export function pinnedDir() {
  const require = createRequire(join(HERE, 'package.json'))
  return dirname(require.resolve('@museumwnf/search-data/package.json'))
}

/**
 * Runs the probes against an index; returns the failures.
 *
 * @param {Meili} meili
 * @param {string} uid
 * @param {any[]} probes
 * @param {Record<string, string>} locales
 */
export async function runProbes(meili, uid, probes, locales) {
  const failures = []
  for (const probe of probes) {
    const body = {
      q: probe.q,
      limit: probe.top ?? 5,
      matchingStrategy: 'all',
      attributesToRetrieve: ['id', `texts.${probe.lang}.name`],
      filter: [`languages = "${probe.lang}"`, ...(probe.filter ? [probe.filter] : [])],
      ...(probe.in ? { attributesToSearchOn: probe.in.map((/** @type {string} */ f) => `texts.${probe.lang}.${f}`) } : {}),
      ...(locales[probe.lang] ? { locales: [locales[probe.lang]] } : {}),
    }
    const result = await meili.request('POST', `/indexes/${uid}/search`, body)
    const hits = result?.hits ?? []
    const names = hits.map((/** @type {any} */ h) => h.texts?.[probe.lang]?.name ?? '')
    let ok = hits.length > 0
    if (probe.id) ok = ok && hits.some((/** @type {any} */ h) => h.id === probe.id)
    if (probe.name) ok = ok && names.some((/** @type {string} */ n) => n.includes(probe.name))
    if (!ok) failures.push(`${probe.why}: "${probe.q}" (${probe.lang}) gave ${JSON.stringify(names)}`)
  }
  return failures
}

/**
 * The record whose card text a load checks (mwnf.search/3, ADR 008): the
 * first, by id, that has a summary in one of its languages. My Collection
 * asks the index for exactly this: a record by id, with its name and summary.
 *
 * @param {any[]} docs
 * @returns {{ id: string, lang: string, summary: string } | null}
 */
export function cardProbe(docs) {
  for (const doc of [...docs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    for (const lang of doc.languages ?? []) {
      const summary = doc.texts?.[lang]?.summary
      if (typeof summary === 'string' && summary !== '') return { id: doc.id, lang, summary }
    }
  }
  return null
}

/**
 * Asks an index for a record by id, as My Collection does, and checks it
 * returns the record's summary. Returns the failure, or null.
 *
 * @param {Meili} meili
 * @param {string} uid
 * @param {{ id: string, lang: string, summary: string }} card
 */
export async function checkCard(meili, uid, card) {
  const result = await meili.request('POST', `/indexes/${uid}/search`, {
    filter: `id IN ["${card.id}"]`,
    attributesToRetrieve: ['id', `texts.${card.lang}.name`, `texts.${card.lang}.summary`],
    limit: 1,
  })
  const hit = (result?.hits ?? [])[0]
  if (hit?.id === card.id && hit.texts?.[card.lang]?.summary === card.summary) return null
  return `card text: ${card.id} (${card.lang}) did not come back with its summary`
}

/**
 * Loads a package folder into Meilisearch.
 *
 * @param {{ meili: Meili, dir: string, settings: any, probes: any[], force?: boolean, allowShrink?: boolean, log?: (m: string) => void }} options
 * @returns {Promise<{ changed: boolean, version: string, documents: number, previous: number | null }>}
 */
export async function load({ meili, dir, settings, probes, force = false, allowShrink = false, log = console.log }) {
  const { errors, documents } = validatePackage(dir)
  if (errors.length > 0) throw new Error(`the package is not mwnf.search/3:\n  ${errors.slice(0, 20).join('\n  ')}`)
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))
  const version = versionOf(dir)

  const fingerprint = settingsFingerprint(settings)
  const state = await meili.state()
  const sameVersion = state.live?.version === version
  const sameSettings = state.live?.settings === fingerprint
  if (!force && sameVersion && sameSettings && (await meili.exists(LIVE))) {
    const stats = await meili.request('GET', `/indexes/${LIVE}/stats`)
    if (stats.numberOfDocuments === documents) {
      log(`${version} is already live (${documents} documents): nothing to load`)
      return { changed: false, version, documents, previous: state.live?.documents ?? null }
    }
  }

  const why = sameVersion && !sameSettings ? ' again, with changed settings' : ''
  log(`loading ${version}${why}: ${documents} documents in ${manifest.languages.length} languages`)
  const shards = manifest.shards.filter((/** @type {any} */ s) => s.documents > 0).map((/** @type {any} */ s) => readFileSync(join(dir, s.file), 'utf-8'))
  const docs = shards.flatMap(raw => raw.split('\n').filter(Boolean).map(line => JSON.parse(line)))
  const checks = packageProbes(probes, docs)
  const card = cardProbe(docs)
  const shrink = allowShrink ? null : shrinkError(documents, state.live?.documents)
  if (shrink) throw new Error(`${shrink}; the live index is unchanged`)
  await meili.drop(BUILD)
  await meili.create(BUILD)
  const locales = localesOf(manifest)
  const synonyms = existsSync(join(dir, 'synonyms.json')) ? JSON.parse(readFileSync(join(dir, 'synonyms.json'), 'utf-8')).synonyms : {}
  await meili.wait(await meili.request('PATCH', `/indexes/${BUILD}/settings`, expandSettings(settings, manifest.languages, locales, synonyms)))
  for (const raw of shards) {
    await meili.wait(await meili.request('POST', `/indexes/${BUILD}/documents?primaryKey=id`, undefined, { raw }))
  }

  const stats = await meili.request('GET', `/indexes/${BUILD}/stats`)
  if (stats.numberOfDocuments !== documents) {
    await meili.drop(BUILD)
    throw new Error(`${BUILD} holds ${stats.numberOfDocuments} documents, the manifest says ${documents}`)
  }
  const failures = await runProbes(meili, BUILD, checks, locales)
  if (card) {
    const failure = await checkCard(meili, BUILD, card)
    if (failure) failures.push(failure)
  }
  if (failures.length > 0) {
    await meili.drop(BUILD)
    throw new Error(`probes failed, the live index is unchanged:\n  ${failures.join('\n  ')}`)
  }

  if (!(await meili.exists(LIVE))) await meili.create(LIVE)
  await meili.swap(LIVE, BUILD)
  // BUILD now holds what was live: keep it as the previous version.
  await meili.drop(PREVIOUS)
  await meili.create(PREVIOUS)
  await meili.swap(BUILD, PREVIOUS)
  await meili.drop(BUILD)
  await meili.saveState({
    live: { version, documents, settings: fingerprint, loaded_at: new Date().toISOString() },
    previous: state.live,
  })
  log(`${version} is live${state.live ? `; ${state.live.version} kept as the previous version` : ''}`)
  return { changed: true, version, documents, previous: state.live?.documents ?? null }
}

/**
 * Swaps the previous version back in.
 *
 * @param {{ meili: Meili, log?: (m: string) => void }} options
 */
export async function rollback({ meili, log = console.log }) {
  const state = await meili.state()
  if (!state.previous || !(await meili.exists(PREVIOUS))) throw new Error('there is no previous version to roll back to')
  await meili.swap(LIVE, PREVIOUS)
  await meili.saveState({ live: state.previous, previous: state.live })
  log(`${state.previous.version} is live again; ${state.live?.version ?? 'nothing'} is now the previous version`)
}

function readKey() {
  if (process.env['MEILI_KEY']) return process.env['MEILI_KEY']
  const file = process.env['MEILI_KEY_FILE']
  if (file && existsSync(file)) return readFileSync(file, 'utf-8').trim()
  throw new Error('set MEILI_KEY or MEILI_KEY_FILE to the loader key')
}

/**
 * Writes the result of a run (ADR 010) to stdout as one JSON line, and to
 * `file` when one is given.
 *
 * @param {Record<string, unknown>} result
 * @param {string | null} file
 */
function report(result, file) {
  const line = JSON.stringify(result)
  console.log(line)
  if (file) writeFileSync(file, `${line}\n`, 'utf-8')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const has = (/** @type {string} */ flag) => args.includes(flag)
  const value = (/** @type {string} */ flag) => (args.includes(flag) ? (args[args.indexOf(flag) + 1] ?? null) : null)
  const resultFile = value('--result')
  const operation = has('--rollback') ? 'search-rollback' : 'search-load'
  try {
    const meili = new Meili(process.env['MEILI_URL'] ?? 'http://127.0.0.1:7700', readKey())
    if (has('--rollback')) {
      await rollback({ meili })
      report({ operation, outcome: 'ok' }, resultFile)
    } else {
      const settings = JSON.parse(readFileSync(join(HERE, 'settings.json'), 'utf-8'))
      const probes = JSON.parse(readFileSync(join(HERE, 'probes.json'), 'utf-8')).probes
      const exportDir = value('--export') ?? value('--from-dir')
      const dir = exportDir
        ? resolve(exportDir)
        : has('--latest')
          ? latestExport(process.env['SEARCH_EXPORTS_DIR'] ?? '/opt/search/exports')
          : pinnedDir()
      const done = await load({ meili, dir, settings, probes, force: has('--force'), allowShrink: has('--allow-shrink') })
      report({ operation, outcome: done.changed ? 'ok' : 'unchanged', ...done }, resultFile)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`error: ${message}`)
    report({ operation, outcome: 'failed', error: message }, resultFile)
    process.exit(1)
  }
}
