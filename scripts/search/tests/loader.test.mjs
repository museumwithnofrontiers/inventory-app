// Tests of the loader against an in-memory Meilisearch (node --test).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { BUILD, LIVE, Meili, PREVIOUS, cardProbe, checkCard, expandSettings, latestExport, load, localesOf, mergeSynonyms, packageProbes, rollback, runProbes, settingsFingerprint, shrinkError, versionOf } from '../loader.mjs'
import { LOADER_KEY, SEARCH_KEY } from '../keys.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SETTINGS = JSON.parse(readFileSync(join(HERE, '../settings.json'), 'utf-8'))
const quiet = () => {}

/** An in-memory Meilisearch: indexes, documents, tasks and swaps. */
function fakeMeili() {
  const indexes = new Map()
  const tasks = []
  const task = (status = 'succeeded', error) => {
    tasks.push({ status, error })
    return { taskUid: tasks.length - 1 }
  }
  const json = (status, body) => ({ ok: status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) })
  const fetchImpl = async (url, { method, body }) => {
    const path = new URL(url).pathname
    const parts = path.split('/').filter(Boolean)
    if (parts[0] === 'tasks') return json(200, tasks[Number(parts[1])])
    if (path === '/swap-indexes') {
      const [a, b] = JSON.parse(body)[0].indexes
      const x = indexes.get(a), y = indexes.get(b)
      if (!x || !y) return json(202, task('failed', { message: 'not found' }))
      indexes.set(a, y); indexes.set(b, x)
      return json(202, task())
    }
    if (path === '/indexes' && method === 'POST') {
      indexes.set(JSON.parse(body).uid, { docs: new Map(), settings: null })
      return json(202, task())
    }
    const uid = parts[1]
    const index = indexes.get(uid)
    if (parts.length === 2) {
      if (!index) return json(404, { message: 'not found' })
      if (method === 'DELETE') { indexes.delete(uid); return json(202, task()) }
      return json(200, { uid })
    }
    if (!index) return json(404, { message: 'not found' })
    if (parts[2] === 'settings') { index.settings = JSON.parse(body); return json(202, task()) }
    if (parts[2] === 'stats') return json(200, { numberOfDocuments: index.docs.size })
    if (parts[2] === 'documents' && method === 'POST') {
      const docs = body.startsWith('[') ? JSON.parse(body) : body.split('\n').filter(Boolean).map(l => JSON.parse(l))
      for (const d of docs) index.docs.set(d.id, d)
      return json(202, task())
    }
    if (parts[2] === 'documents') {
      const doc = index.docs.get(parts[3])
      return doc ? json(200, doc) : json(404, { message: 'not found' })
    }
    if (parts[2] === 'search') {
      const { q, filter } = JSON.parse(body)
      const byId = typeof filter === 'string' ? /^id IN \["([^"]+)"\]$/.exec(filter) : null
      const hits = byId ? [index.docs.get(byId[1])].filter(Boolean) : [...index.docs.values()].filter(d => JSON.stringify(d).includes(q)).slice(0, 5)
      return json(200, { hits })
    }
    return json(404, { message: `unhandled ${method} ${path}` })
  }
  return { meili: new Meili('http://fake', 'key', fetchImpl), indexes }
}

const ID = n => `${n}0000000-0000-5000-8000-00000000000${n}`

/** A valid package folder with `count` documents and a version. */
function writePackage(version, names) {
  const dir = mkdtempSync(join(tmpdir(), 'search-data-'))
  mkdirSync(join(dir, 'documents'))
  const docs = names.map((name, i) => ({
    id: ID(i + 1), type: 'object', parent_id: null, backward_compatibility: null, mwnf_reference: null, owner_reference: null,
    start_date: null, end_date: null, partner_id: null, country_id: null, project_id: null, dynasty_ids: [], tag_ids: [], picture: null,
    sites: [{ site: 'islamicart', path: `/item/${ID(i + 1)}` }], languages: ['en'], tags: [],
    texts: { en: { name, names: [], summary: `About ${name}`, short_description: [], description: [], type: [], holder: [], dates: [], location: [], production_place: [], provenance: [], methods: [], dynasty: [], artist: [], patron: [], history: [], keywords: [], materials: [], tags: [], partner: [], country: null } },
  }))
  const shards = []
  for (const hex of '0123456789abcdef') {
    const lines = docs.filter(d => d.id.startsWith(hex)).map(d => JSON.stringify(d))
    const content = lines.length ? lines.join('\n') + '\n' : ''
    writeFileSync(join(dir, `documents/${hex}.ndjson`), content)
    shards.push({ file: `documents/${hex}.ndjson`, documents: lines.length, sha256: createHash('sha256').update(content).digest('hex') })
  }
  writeFileSync(join(dir, 'sites.json'), JSON.stringify({ schema: 'mwnf.search/3', sites: [{ slug: 'islamicart', name: 'Islamic Art', kind: 'standalone', parent: null, origin: 'https://x.test/islamicart', item_path: '/item/:id' }] }))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ schema: 'mwnf.search/3', name: '@museumwnf/search-data', languages: ['en'], language_details: [{ code: 'en', id: 'eng', name: 'English', locale: 'eng' }], counts: { documents: docs.length, excluded_no_site: 0, by_type: {}, by_language: {}, sites: 1 }, shards }))
  writeFileSync(join(dir, 'synonyms.json'), JSON.stringify({ schema: 'mwnf.search/3', synonyms: { abbasiler: ['Abbasid'] } }))
  mkdirSync(join(dir, 'filters'))
  writeFileSync(join(dir, 'filters/entities.json'), JSON.stringify({ schema: 'mwnf.search/3', countries: [], partners: [], dynasties: [] }))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@museumwnf/search-data', version }))
  return dir
}

const probe = name => [{ why: 'test', lang: 'en', q: name, name }]

/** A server export (ADR 008): the manifest carries its export id; there is no package.json. */
function writeExport(exportId, names) {
  const dir = writePackage('0.0.0', names)
  rmSync(join(dir, 'package.json'))
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...manifest, export_id: exportId }))
  return dir
}

test('a server export is named by its export id', async () => {
  const { meili } = fakeMeili()
  const dir = writeExport('20261211T0937Z', ['Bowl'])
  assert.equal(versionOf(dir), '20261211T0937Z')
  const done = await load({ meili, dir, settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  assert.deepEqual(done, { changed: true, version: '20261211T0937Z', documents: 1, previous: null })
  assert.equal((await meili.state()).live.version, '20261211T0937Z')
})

test('an export that drops more than 5% of the documents is refused unless allowed', async () => {
  const { meili, indexes } = fakeMeili()
  const names = Array.from({ length: 9 }, (_, i) => `Bowl ${i + 1}`)
  await load({ meili, dir: writeExport('20261211T0900Z', names), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  const fewer = writeExport('20261211T1000Z', names.slice(0, 8))
  await assert.rejects(
    load({ meili, dir: fewer, settings: SETTINGS, probes: probe('Bowl'), log: quiet }),
    /8 documents, 11\.1% fewer than the 9 live: pass --allow-shrink if that is expected; the live index is unchanged/
  )
  assert.equal(indexes.get(LIVE).docs.size, 9)
  const allowed = await load({ meili, dir: fewer, settings: SETTINGS, probes: probe('Bowl'), allowShrink: true, log: quiet })
  assert.deepEqual(allowed, { changed: true, version: '20261211T1000Z', documents: 8, previous: 9 })
})

test('the shrink limit is 5% of the live count', () => {
  assert.equal(shrinkError(95, 100), null)
  assert.match(shrinkError(94, 100), /6\.0% fewer than the 100 live/)
  assert.equal(shrinkError(1, undefined), null)
  assert.equal(shrinkError(200, 100), null)
})

test('the latest export is the folder with the greatest export id; other folders are ignored', () => {
  const root = mkdtempSync(join(tmpdir(), 'exports-'))
  for (const name of ['20261210T2300Z', '20261211T0937Z', '.tmp-20261211T1200Z', 'notes']) mkdirSync(join(root, name))
  assert.equal(latestExport(root), join(root, '20261211T0937Z'))
  assert.throws(() => latestExport(join(root, 'notes')), /there is no export in/)
})

test('loads a version, keeps the previous one, and does nothing when it is already live', async () => {
  const { meili, indexes } = fakeMeili()
  const one = await load({ meili, dir: writePackage('1.0.1', ['Bowl', 'Ewer']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  assert.deepEqual(one, { changed: true, version: '1.0.1', documents: 2, previous: null })
  assert.equal(indexes.get(LIVE).docs.size, 2)
  assert.equal(indexes.has(BUILD), false)

  const again = await load({ meili, dir: writePackage('1.0.1', ['Bowl', 'Ewer']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  assert.equal(again.changed, false)

  await load({ meili, dir: writePackage('1.0.2', ['Bowl', 'Ewer', 'Lamp']), settings: SETTINGS, probes: probe('Lamp'), log: quiet })
  assert.equal(indexes.get(LIVE).docs.size, 3)
  assert.equal(indexes.get(PREVIOUS).docs.size, 2)
  const state = await meili.state()
  assert.equal(state.live.version, '1.0.2')
  assert.equal(state.previous.version, '1.0.1')
})

test('a change of settings alone loads the live version again, with the new settings', async () => {
  const { meili, indexes } = fakeMeili()
  await load({ meili, dir: writePackage('1.0.1', ['Bowl']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  const changed = { ...SETTINGS, filterable: [...SETTINGS.filterable, 'extra_field'] }
  const again = await load({ meili, dir: writePackage('1.0.1', ['Bowl']), settings: changed, probes: probe('Bowl'), log: quiet })
  assert.equal(again.changed, true)
  assert.deepEqual(indexes.get(LIVE).settings.filterableAttributes, changed.filterable)
  const state = await meili.state()
  assert.equal(state.live.settings, settingsFingerprint(changed))
  assert.equal(state.previous.settings, settingsFingerprint(SETTINGS))

  const unchanged = await load({ meili, dir: writePackage('1.0.1', ['Bowl']), settings: changed, probes: probe('Bowl'), log: quiet })
  assert.equal(unchanged.changed, false)
})

test('the dates are filterable, for the search site\'s From/To years', () => {
  assert.ok(SETTINGS.filterable.includes('start_date'))
  assert.ok(SETTINGS.filterable.includes('end_date'))
})

test('the filters of the search component are filterable, and the database-search fields searchable', () => {
  for (const field of ['id', 'project_id', 'partner_id', 'country_id', 'dynasty_ids', 'tag_ids', 'sites.site']) assert.ok(SETTINGS.filterable.includes(field), field)
  for (const field of ['location', 'provenance', 'methods', 'production_place', 'patron', 'artist', 'dynasty', 'materials', 'keywords']) {
    assert.ok(SETTINGS.searchable.includes(`texts.*.${field}`), field)
  }
  assert.equal(SETTINGS.searchable.includes('texts.*.place'), false)
  assert.equal(SETTINGS.displayed.includes('display_language'), false)
})

test("the package's glossary spellings are added to the synonyms, without repeats", async () => {
  assert.deepEqual(mergeSynonyms({ lustre: ['luster'] }, { Lustre: ['Luster', 'lustreware'], abbasid: ['Abbasiler'] }), {
    lustre: ['luster', 'lustreware'],
    abbasid: ['Abbasiler'],
  })
  const s = expandSettings(SETTINGS, ['en'], {}, { abbasiler: ['Abbasid'] })
  assert.deepEqual(s.synonyms.abbasiler, ['Abbasid'])
  assert.deepEqual(s.synonyms.luster, ['lustre'])
  const { meili, indexes } = fakeMeili()
  await load({ meili, dir: writePackage('2.0.0', ['Bowl']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  assert.deepEqual(indexes.get(LIVE).settings?.synonyms?.abbasiler, ['Abbasid'])
})

test('a probe can search some fields only, under a filter, as the search component does', async () => {
  const bodies = []
  const meili = { request: async (method, path, body) => { bodies.push(body); return { hits: [{ id: 'x', texts: { en: { name: 'Cairo' } } }] } } }
  const failures = await runProbes(meili, 'items_build', [{ why: 'field', lang: 'en', q: 'Cairo', in: ['location'], filter: 'sites.site = "islamicart"' }], {})
  assert.deepEqual(failures, [])
  assert.deepEqual(bodies[0].attributesToSearchOn, ['texts.en.location'])
  assert.deepEqual(bodies[0].filter, ['languages = "en"', 'sites.site = "islamicart"'])
})

test('a failing probe leaves the live index as it was', async () => {
  const { meili, indexes } = fakeMeili()
  await load({ meili, dir: writePackage('1.0.1', ['Bowl']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  await assert.rejects(
    load({ meili, dir: writePackage('1.0.2', ['Vase']), settings: SETTINGS, probes: probe('Bowl'), log: quiet }),
    /probes failed/
  )
  assert.equal([...indexes.get(LIVE).docs.values()][0].texts.en.name, 'Bowl')
  assert.equal(indexes.has(BUILD), false)
  assert.equal((await meili.state()).live.version, '1.0.1')
})

test('a package that fails its checks is never loaded', async () => {
  const { meili, indexes } = fakeMeili()
  const dir = writePackage('1.0.1', ['Bowl'])
  writeFileSync(join(dir, 'documents/1.ndjson'), readFileSync(join(dir, 'documents/1.ndjson'), 'utf-8').replace('Bowl', 'Bawl'))
  await assert.rejects(load({ meili, dir, settings: SETTINGS, probes: [], log: quiet }), /SHA-256/)
  assert.equal(indexes.size, 0)
})

test('a count that differs from the manifest stops the load', async () => {
  const { meili, indexes } = fakeMeili()
  const dir = writePackage('1.0.1', ['Bowl'])
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))
  manifest.counts.documents = 1
  // A shard the manifest says is empty but that holds a document is caught by the package check.
  manifest.shards[1].documents = 0
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
  await assert.rejects(load({ meili, dir, settings: SETTINGS, probes: [], log: quiet }))
  assert.equal(indexes.has(LIVE), false)
})

test('rollback swaps the previous version back, and refuses when there is none', async () => {
  const { meili, indexes } = fakeMeili()
  await load({ meili, dir: writePackage('1.0.1', ['Bowl']), settings: SETTINGS, probes: [], log: quiet })
  await assert.rejects(rollback({ meili, log: quiet }), /no previous version/)
  await load({ meili, dir: writePackage('1.0.2', ['Bowl', 'Ewer']), settings: SETTINGS, probes: [], log: quiet })
  await rollback({ meili, log: quiet })
  assert.equal(indexes.get(LIVE).docs.size, 1)
  assert.equal((await meili.state()).live.version, '1.0.1')
  assert.equal((await meili.state()).previous.version, '1.0.2')
})

test('settings expand every texts.* field to each language, with its locale', () => {
  const s = expandSettings(SETTINGS, ['ar', 'en'], { ar: 'ara', en: 'eng' })
  assert.deepEqual(s.searchableAttributes.slice(0, 4), ['texts.ar.name', 'texts.en.name', 'texts.ar.names', 'texts.en.names'])
  assert.ok(s.searchableAttributes.includes('mwnf_reference'))
  assert.deepEqual(s.localizedAttributes, [
    { attributePatterns: ['texts.ar.*'], locales: ['ara'] },
    { attributePatterns: ['texts.en.*'], locales: ['eng'] },
  ])
  assert.deepEqual(s.typoTolerance.disableOnAttributes, ['mwnf_reference', 'owner_reference', 'id'])
  assert.equal(s.pagination.maxTotalHits, 1000)
})

test('each language gets the locale the package gives it', () => {
  const manifest = {
    language_details: [
      { code: 'ar', id: 'ara', name: 'العربية', locale: 'ara' },
      { code: 'fa', id: 'fas', name: 'فارسی', locale: 'pes' },
      { code: 'sv', id: 'swe', name: 'svenska', locale: 'swe' },
      { code: 'zh', id: 'zho', name: '中文', locale: 'cmn' },
      { code: 'mt', id: 'mlt', name: 'Malti', locale: 'mlt' },
    ],
  }
  // Maltese has no Meilisearch locale: it is left to detection.
  assert.deepEqual(localesOf(manifest), { ar: 'ara', fa: 'pes', sv: 'swe', zh: 'cmn' })
  // A language without a locale gets none: the loader reads no older package shape.
  const without = { language_details: manifest.language_details.map(({ locale, ...l }) => l) }
  assert.deepEqual(localesOf(without), {})
  assert.equal('locale_overrides' in SETTINGS, false)
})

test('reference probes run on a record of the package, never on a fixed one', () => {
  const doc = (n, mwnf, owner, texts = { en: { name: `Item ${n}` } }) => ({ id: ID(n), mwnf_reference: mwnf, owner_reference: owner, languages: Object.keys(texts), texts })
  const docs = [
    doc(1, 'UK 1', 'A.1'), // too short a holder's number
    doc(2, 'UK 163', 'E.208:3926-1994'),
    doc(3, 'IT 12345', 'INV 2020-0007'), // the longest unique pair
    doc(4, 'IT 12345', 'INV 2020-0008'), // ... but 3 and 4 share their MWNF reference
    doc(5, 'ES 99', 'MAN 1234', { fr: { name: 'Bol' } }),
  ]
  const probes = [
    { why: 'Arabic', lang: 'ar', q: 'محراب', name: 'محراب' },
    { why: 'ref', from: 'mwnf_reference' },
    { why: 'holder', from: 'owner_reference', top: 3 },
    { why: 'uuid', from: 'id' },
  ]
  assert.deepEqual(packageProbes(probes, docs), [
    probes[0],
    { why: 'ref', lang: 'en', q: 'UK 163', id: ID(2) },
    { why: 'holder', lang: 'en', q: 'E.208:3926-1994', id: ID(2), top: 3 },
    { why: 'uuid', lang: 'en', q: ID(2), id: ID(2) },
  ])
  // A record named only in French is searched in French.
  assert.deepEqual(packageProbes([probes[1]], [docs[4]]), [{ why: 'ref', lang: 'fr', q: 'ES 99', id: ID(5) }])
  assert.throws(() => packageProbes([probes[1]], [docs[0]]), /no record with a reference number/)
  assert.throws(() => packageProbes([{ why: 'x', from: 'name' }], docs), /from must be one of/)
  assert.deepEqual(packageProbes([probes[0]], []), [probes[0]])
})

test('a load runs the reference probes on its own package', async () => {
  const { meili } = fakeMeili()
  const dir = writePackage('1.0.1', ['Bowl', 'Ewer'])
  const file = join(dir, `documents/${ID(1)[0]}.ndjson`)
  const d = JSON.parse(readFileSync(file, 'utf-8'))
  d.mwnf_reference = 'UK 163'
  d.owner_reference = 'E.208:3926-1994'
  const content = JSON.stringify(d) + '\n'
  writeFileSync(file, content)
  const manifestPath = join(dir, 'manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
  manifest.shards.find(s => s.file === `documents/${ID(1)[0]}.ndjson`).sha256 = createHash('sha256').update(content).digest('hex')
  writeFileSync(manifestPath, JSON.stringify(manifest))
  const result = await load({ meili, dir, settings: SETTINGS, probes: [{ why: 'ref', from: 'mwnf_reference' }, { why: 'uuid', from: 'id' }], log: quiet })
  assert.equal(result.changed, true)
  // No record with references: the load stops before the live index changes.
  await assert.rejects(
    load({ meili, dir: writePackage('1.0.2', ['Lamp']), settings: SETTINGS, probes: [{ why: 'ref', from: 'mwnf_reference' }], log: quiet }),
    /no record with a reference number/,
  )
  assert.equal((await meili.state()).live.version, '1.0.1')
})

test('the legacy key is shipped for comparison only: the index never searches, filters, sorts or returns it', () => {
  for (const list of ['searchable', 'displayed', 'filterable', 'sortable', 'exact']) {
    assert.equal((SETTINGS[list] ?? []).some(f => f.includes('backward_compatibility')), false, list)
  }
})

test('the public key can only search the items index', () => {
  assert.deepEqual(SEARCH_KEY.actions, ['search'])
  assert.deepEqual(SEARCH_KEY.indexes, ['items'])
  for (const action of ['keys.create', 'keys.get', 'dumps.create', 'snapshots.create', '*']) {
    assert.equal(LOADER_KEY.actions.includes(action), false, action)
  }
})

test('the local compose stack runs the same Meilisearch as the server', () => {
  const version = readFileSync(join(HERE, '../meilisearch.version'), 'utf-8').trim()
  const compose = readFileSync(join(HERE, '../../../compose.yml'), 'utf-8')
  assert.ok(compose.includes(`image: getmeili/meilisearch:${version}\n`), `compose.yml pins Meilisearch ${version}`)
})

test('a load checks that a record asked by id comes back with its card text', async () => {
  const { meili, indexes } = fakeMeili()
  await load({ meili, dir: writePackage('1.0.1', ['Bowl', 'Ewer']), settings: SETTINGS, probes: probe('Bowl'), log: quiet })
  const card = { id: ID(1), lang: 'en', summary: 'About Bowl' }
  assert.equal(await checkCard(meili, LIVE, card), null)
  indexes.get(LIVE).docs.get(ID(1)).texts.en.summary = ''
  assert.match(await checkCard(meili, LIVE, card), /did not come back with its summary/)
})

test('the card probe is the first record, by id, with a summary', () => {
  const doc = (id, texts) => ({ id, languages: Object.keys(texts), texts })
  assert.deepEqual(
    cardProbe([doc('b', { en: { summary: 'B' } }), doc('a', { ar: { summary: '' }, fr: { summary: 'A' } })]),
    { id: 'a', lang: 'fr', summary: 'A' }
  )
  assert.equal(cardProbe([doc('a', { en: { summary: '' } })]), null)
})
