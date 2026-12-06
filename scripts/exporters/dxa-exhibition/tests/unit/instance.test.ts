import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

import { loadExhibitionSites, loadInstance, resolveInstancePath } from '../../src/core/instance.js'

const VALID = {
  kind: 'exhibition',
  slug: 'the-use-of-colours-in-art',
  name: 'The Use of Colours in Art',
  collection_id: '3854e510-66bb-5f9a-a6b8-dd1193551c88',
  package_name: '@museumwnf/the-use-of-colours-in-art-data',
  languages_enabled: ['en'],
}

describe('resolveInstancePath', () => {
  it('resolves a bare name to ../instances/<name>.json relative to cwd', () => {
    const path = resolveInstancePath('water-in-islam')
    expect(path).toBe(resolve(process.cwd(), '..', 'instances', 'water-in-islam.json'))
  })

  it('treats a value containing a slash as a path relative to cwd', () => {
    const path = resolveInstancePath('fixtures/water-in-islam.json')
    expect(path).toBe(resolve(process.cwd(), 'fixtures/water-in-islam.json'))
  })

  it('treats a value containing a backslash as a path relative to cwd', () => {
    const path = resolveInstancePath('fixtures\\water-in-islam.json')
    expect(path).toBe(resolve(process.cwd(), 'fixtures\\water-in-islam.json'))
  })

  it('treats a bare value ending in .json as a path relative to cwd', () => {
    const path = resolveInstancePath('water-in-islam.json')
    expect(path).toBe(resolve(process.cwd(), 'water-in-islam.json'))
  })
})

describe('loadInstance', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'dxa-instance-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  const write = (data: unknown, filename = 'instance.json'): string => {
    const path = join(dir, filename)
    writeFileSync(path, JSON.stringify(data), 'utf-8')
    return path
  }

  it('loads a valid instance file by path', () => {
    const path = write(VALID)
    const instance = loadInstance(path)
    expect(instance).toEqual({
      kind: 'exhibition',
      slug: 'the-use-of-colours-in-art',
      name: 'The Use of Colours in Art',
      collectionId: '3854e510-66bb-5f9a-a6b8-dd1193551c88',
      packageName: '@museumwnf/the-use-of-colours-in-art-data',
      languagesEnabled: ['en'],
      site: {
        hiddenPartnerIds: [],
        hasTimeline: false,
        hasCountryTimeline: false,
        bannerImagePath: null,
        homepageImagePath: null,
        popup: {},
      },
      noticeProjectIds: [],
      textContextIds: [],
    })
  })

  it('reads project_id, notice_project_ids and timeline_collection_ids (pass 6)', () => {
    const P = '08eff25c-24af-5d7d-8635-18ea15aca879'
    const C = '800eafca-271f-5e32-b26c-35205b5d53db'
    const instance = loadInstance(
      write({ ...VALID, project_id: P, notice_project_ids: [P], timeline_collection_ids: [C, C] })
    )
    expect(instance.noticeProjectIds).toEqual([P])
    expect(instance.timelineCollectionIds).toEqual([C])
    expect(() => loadInstance(write({ ...VALID, project_id: 'EXHCOLOUR' }))).toThrow(/project_id/)
    expect(() => loadInstance(write({ ...VALID, notice_project_ids: ['EPM'] }))).toThrow(/notice_project_ids/)
    expect(() => loadInstance(write({ ...VALID, timeline_collection_ids: 'x' }))).toThrow(/timeline_collection_ids/)
  })

  it('reads text_context_ids in the file order, [] when absent (decision C)', () => {
    const T = '868958cb-3f0e-5d10-bd60-c24f6a4ba972'
    const E = '6dbca165-4729-529d-bd67-e7c659d01a86'
    expect(loadInstance(write(VALID)).textContextIds).toEqual([])
    expect(loadInstance(write({ ...VALID, text_context_ids: [T, E, T] })).textContextIds).toEqual([T, E])
    expect(() => loadInstance(write({ ...VALID, text_context_ids: ['travels'] }))).toThrow(/text_context_ids/)
    expect(() => loadInstance(write({ ...VALID, text_context_ids: T }))).toThrow(/text_context_ids/)
  })

  it('reads homepage_item_id, absent when the file names none (pass 6)', () => {
    const H = '7ac3ea27-a8cb-553d-b1c3-19067190a3c3'
    expect(loadInstance(write(VALID)).homepageItemId).toBeUndefined()
    expect(loadInstance(write({ ...VALID, homepage_item_id: H })).homepageItemId).toBe(H)
    expect(() => loadInstance(write({ ...VALID, homepage_item_id: 'mwnf#mon#ISL;ma;Mon01;1' }))).toThrow(/homepage_item_id/)
  })

  it("names the worldwide timelines' two collections in all six exhibitions (X7)", () => {
    const instancesDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances')
    for (const slug of ['arts-in-dialogue', 'the-hijaz-railway', 'the-table-is-set', 'the-use-of-colours-in-art', 'water-in-islam', 'with-brush-and-qalam']) {
      expect(loadInstance(join(instancesDir, `${slug}.json`)).timelineCollectionIds).toEqual([
        '0227731c-df1e-5f3e-8a97-45ca3e10bf2a',
        '800eafca-271f-5e32-b26c-35205b5d53db',
      ])
    }
  })

  it('names the Explore Islamic Art Collections project for the notice in all six exhibitions (N1)', () => {
    const instancesDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances')
    for (const slug of ['arts-in-dialogue', 'the-hijaz-railway', 'the-table-is-set', 'the-use-of-colours-in-art', 'water-in-islam', 'with-brush-and-qalam']) {
      expect(loadInstance(join(instancesDir, `${slug}.json`)).noticeProjectIds).toEqual(['928f5e0d-53e3-5f53-b9c2-5af389c30dd4'])
    }
  })

  it('reads the two exhibitions whose travel monuments take their text from Travels', () => {
    const instancesDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances')
    for (const slug of ['the-table-is-set', 'arts-in-dialogue']) {
      expect(loadInstance(join(instancesDir, `${slug}.json`)).textContextIds).toEqual(['868958cb-3f0e-5d10-bd60-c24f6a4ba972'])
    }
    expect(loadInstance(join(instancesDir, 'water-in-islam.json')).textContextIds).toEqual([])
  })

  it('resolves a bare name against ../instances/ next to the exporter directory', () => {
    const exporterDir = join(dir, 'dxa-exhibition')
    const instancesDir = join(dir, 'instances')
    mkdirSync(exporterDir, { recursive: true })
    mkdirSync(instancesDir, { recursive: true })
    writeFileSync(join(instancesDir, 'the-use-of-colours-in-art.json'), JSON.stringify(VALID), 'utf-8')

    const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(exporterDir)
    try {
      const instance = loadInstance('the-use-of-colours-in-art')
      expect(instance.slug).toBe('the-use-of-colours-in-art')
    } finally {
      cwdSpy.mockRestore()
    }
  })

  it('says where it looked when the file is missing', () => {
    const missing = join(dir, 'nope.json')
    expect(() => loadInstance(missing)).toThrow(missing)
    expect(() => loadInstance(missing)).toThrow('not found')
  })

  it('rejects malformed JSON', () => {
    const path = join(dir, 'broken.json')
    writeFileSync(path, '{ not json', 'utf-8')
    expect(() => loadInstance(path)).toThrow('not valid JSON')
  })

  it('rejects an unknown field', () => {
    const path = write({ ...VALID, extra_field: 'nope' })
    expect(() => loadInstance(path)).toThrow('unknown field')
  })

  it('refuses a gallery instance with a pointer to dxa-gallery', () => {
    const path = write({ ...VALID, kind: 'gallery' })
    expect(() => loadInstance(path)).toThrow('dxa-gallery')
  })

  it('rejects a kind that is neither exhibition nor gallery', () => {
    const path = write({ ...VALID, kind: 'theme' })
    expect(() => loadInstance(path)).toThrow("kind: 'exhibition'")
  })

  it.each([
    ['uppercase', 'The-Use-Of-Colours'],
    ['underscores', 'the_use_of_colours'],
    ['leading dash', '-the-use'],
    ['double dash', 'the--use'],
    ['empty', ''],
  ])('rejects a slug that is not lowercase kebab-case (%s)', (_label, slug) => {
    const path = write({ ...VALID, slug })
    expect(() => loadInstance(path)).toThrow("'slug'")
  })

  it('rejects an empty name', () => {
    const path = write({ ...VALID, name: '   ' })
    expect(() => loadInstance(path)).toThrow("'name'")
  })

  it('rejects a collection_id that is not a lowercase UUID', () => {
    const path = write({ ...VALID, collection_id: 'not-a-uuid' })
    expect(() => loadInstance(path)).toThrow("'collection_id'")
  })

  it('rejects an uppercase UUID for collection_id', () => {
    const path = write({ ...VALID, collection_id: VALID.collection_id.toUpperCase() })
    expect(() => loadInstance(path)).toThrow("'collection_id'")
  })

  it('rejects a package_name that does not match @museumwnf/<slug>-data', () => {
    const path = write({ ...VALID, package_name: '@other/the-use-of-colours-in-art-data' })
    expect(() => loadInstance(path)).toThrow("'package_name'")
  })

  it("requires languages_enabled (pass 8, E2a: legacy's enabled flag is not read)", () => {
    const { languages_enabled: _omitted, ...withoutLanguages } = VALID
    const path = write(withoutLanguages)
    expect(() => loadInstance(path)).toThrow("'languages_enabled'")
  })

  it("reads the site's named settings, with their defaults when absent (pass 8, E2a)", () => {
    expect(loadInstance(write(VALID)).site).toEqual({
      hiddenPartnerIds: [],
      hasTimeline: false,
      hasCountryTimeline: false,
      bannerImagePath: null,
      homepageImagePath: null,
      popup: {},
    })
    const site = loadInstance(
      write({
        ...VALID,
        hidden_partner_ids: ['2fdf7845-02a0-5dee-822f-aa31efdd3b52'],
        has_timeline: true,
        has_country_timeline: false,
        banner_image_path: 'thematic_gallery/thg_galleries/47/banner.jpg',
        homepage_image_path: 'thematic_gallery/thg_galleries/47/home_image.jpg',
        popup: { en: { text: 'Welcome', show: true } },
      })
    ).site
    expect(site.hiddenPartnerIds).toEqual(['2fdf7845-02a0-5dee-822f-aa31efdd3b52'])
    expect(site.hasTimeline).toBe(true)
    expect(site.bannerImagePath).toBe('thematic_gallery/thg_galleries/47/banner.jpg')
    expect(site.popup).toEqual({ en: { text: 'Welcome', show: true } })
  })

  it('rejects malformed site settings', () => {
    expect(() => loadInstance(write({ ...VALID, hidden_partner_ids: ['Mus82'] }))).toThrow("'hidden_partner_ids'")
    expect(() => loadInstance(write({ ...VALID, has_timeline: 'Y' }))).toThrow("'has_timeline'")
    expect(() => loadInstance(write({ ...VALID, banner_image_path: '' }))).toThrow("'banner_image_path'")
    expect(() => loadInstance(write({ ...VALID, popup: { en: { text: 'x', show: 'Y' } } }))).toThrow("'popup.en'")
  })

  it('accepts an explicit languages_enabled override', () => {
    const path = write({ ...VALID, languages_enabled: ['en', 'de'] })
    const instance = loadInstance(path)
    expect(instance.languagesEnabled).toEqual(['en', 'de'])
  })

  it('rejects a languages_enabled that is not an array', () => {
    const path = write({ ...VALID, languages_enabled: 'en' })
    expect(() => loadInstance(path)).toThrow("'languages_enabled'")
  })

  it('rejects an empty languages_enabled array', () => {
    const path = write({ ...VALID, languages_enabled: [] })
    expect(() => loadInstance(path)).toThrow("'languages_enabled'")
  })

  it('rejects a languages_enabled entry that is not a lowercase string', () => {
    const path = write({ ...VALID, languages_enabled: ['EN'] })
    expect(() => loadInstance(path)).toThrow("'languages_enabled'")
  })

  it('rejects a languages_enabled entry that is empty', () => {
    const path = write({ ...VALID, languages_enabled: ['en', ''] })
    expect(() => loadInstance(path)).toThrow("'languages_enabled'")
  })

  it('rejects a languages_enabled with a duplicate code', () => {
    const path = write({ ...VALID, languages_enabled: ['en', 'en'] })
    expect(() => loadInstance(path)).toThrow('duplicate')
  })

  it('lists languages_enabled in the unknown-field error’s known-field list', () => {
    const path = write({ ...VALID, extra_field: 'nope' })
    expect(() => loadInstance(path)).toThrow('languages_enabled')
  })
})

describe('loadExhibitionSites', () => {
  const ISL = '61c122ac-ea86-5462-8bab-6b86138c49b2'
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'instances-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it("maps each exhibition and mini-site to its site, a mini-site to its parent site's first project", () => {
    writeFileSync(join(dir, 'islamicart.json'), JSON.stringify({ kind: 'standalone', slug: 'islamicart', project_ids: [ISL] }))
    writeFileSync(join(dir, 'muslim-west.json'), JSON.stringify({ kind: 'minisite', slug: 'muslim-west', parent: 'islamicart', collection_id: 'ms-uuid' }))
    writeFileSync(join(dir, 'qalam.json'), JSON.stringify({ kind: 'exhibition', slug: 'qalam', collection_id: 'ex-uuid' }))
    writeFileSync(join(dir, 'glass.json'), JSON.stringify({ kind: 'gallery', slug: 'glass', collection_id: 'gallery-uuid' }))

    expect([...loadExhibitionSites(dir)]).toEqual([
      ['ms-uuid', { slug: 'muslim-west', kind: 'minisite', projectId: ISL, parent: 'islamicart' }],
      ['ex-uuid', { slug: 'qalam', kind: 'exhibition', projectId: null, parent: null }],
    ])
  })

  it('refuses project ids that are not UUIDs', () => {
    writeFileSync(join(dir, 'c.json'), JSON.stringify({ kind: 'standalone', slug: 'c', project_ids: ['ISL'] }))
    expect(() => loadExhibitionSites(dir)).toThrow(/lowercase UUIDs/)
  })

  it('reads the repository\'s instance files', () => {
    const sites = loadExhibitionSites(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances'))
    expect([...sites.values()].some(site => site.kind === 'exhibition' && site.slug === 'with-brush-and-qalam')).toBe(true)
  })
})
