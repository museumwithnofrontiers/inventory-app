import { describe, expect, it } from 'vitest'
import { buildExhibition, fallbackCover } from '../../src/core/exhibition.js'
import type { ModelPackage } from '../../src/core/package.js'

type Rec = Record<string, unknown> & { id: string }

/** A small exhibition: a root, two themes, a sub-theme, two objects (one with a picture), a monument outside. */
function fixture(): ModelPackage {
  const entities: Record<string, Rec[]> = {
    collections: [
      { id: 'root', internal_name: 'Root', type: 'exhibition' },
      { id: 't2', parent_id: 'root', internal_name: 'Second', type: 'theme', display_order: 2 },
      { id: 't1', parent_id: 'root', internal_name: 'First', type: 'theme', display_order: 1 },
      { id: 's1', parent_id: 't1', type: 'subtheme', display_order: 1 },
    ],
    placements: [
      { id: 'p1', collection_id: 't1', item_id: 'pic', member_id: 'obj', display_order: 1 },
      { id: 'p2', collection_id: 't2', item_id: 'obj2', member_id: 'obj2', display_order: 1 },
    ],
    items: [
      { id: 'obj', type: 'object', member: true, project_id: 'proj', partner_id: 'museum', country_id: 'swe', images: [], tag_ids: ['tag'] },
      { id: 'pic', type: 'picture', parent_id: 'obj', display_order: 1, images: [{ id: 'img', url: 'https://x/pub/img.jpg', display_order: 1 }] },
      { id: 'obj2', type: 'object', member: true, country_id: 'aus', images: [{ id: 'img2', url: 'https://x/pub/img2.jpg', copyright: 'Holder' }] },
    ],
    item_links: [
      { id: 'l1', source_id: 'obj', target_id: 'obj2', context_id: 'ctx' },
      { id: 'l2', source_id: 'obj', target_id: 'far', context_id: 'ctx' },
    ],
    outside_items: [{ id: 'far', type: 'monument', country_id: 'jor', image_url: 'https://x/pub/far.jpg' }],
    partners: [{ id: 'museum', internal_name: 'The Museum', type: 'museum', country_id: 'swe', contacts: [], images: [], logos: [] }],
    collection_partners: [{ id: 'cp', collection_id: 'root', partner_id: 'museum', level: 'partner', visible: true }],
    links: [
      { id: 'web', linkable_type: 'collection', linkable_id: 'root', type: 'website', title: 'More', url: 'https://example.org' },
      { id: 'vid', linkable_type: 'collection', linkable_id: 'root', type: 'video', language_id: 'swe', url: 'https://example.org/v' },
    ],
    countries: [{ id: 'swe' }, { id: 'aus' }, { id: 'zzz' }],
    languages: [{ id: 'eng', internal_name: 'English', is_default: true }, { id: 'swe', internal_name: 'Swedish' }],
    tags: [{ id: 'tag', category: 'subject', description: 'Trains' }],
    projects: [{ id: 'proj', internal_name: 'P', site_url: 'https://p.example' }],
    timelines: [{ id: 'tl', collection_id: 'root' }],
    timeline_events: [{ id: 'ev', timeline_id: 'tl', year_from: 1900, display_order: 1 }],
    authors: [{ id: 'a1', name: 'Ann Writer', firstname: 'Ann', lastname: 'Writer' }],
    glossary: [{ id: 'g', internal_name: 'Khan' }],
    glossary_spellings: [{ id: 'gs', glossary_id: 'g', language_id: 'swe', spelling: 'Khan' }],
  }
  return {
    manifest: { format: 'collection-site', site: { slug: 'pilot', name: 'Pilot' }, version: '1.0.0', generated_at: 'now' },
    collections: entities['collections']!,
    placements: entities['placements']!,
    items: entities['items']!,
    partners: entities['partners']!,
    timelines: entities['timelines']!,
    timeline_events: entities['timeline_events']!,
    entities,
    texts: {
      collections: {
        eng: { root: { title: 'Pilot', quote: 'A quote', introduction: 'About it', description: 'Short' }, t1: { title: 'One', description: 'Body' } },
        swe: { root: { title: 'Pilot SV' } },
      },
      placements: { eng: { p1: { caption: 'The clock', description: 'Why it is here' } } },
      items: {
        eng: {
          obj: { name: 'Clock', scribe: 'Someone', catalogue_references: 'Cat. 1', materials: 'Brass', authors: [{ role: 'author', author_id: 'a1' }], glossary_spelling_ids: ['gs'] },
          obj2: { name: 'Bell', copy_editor_credit: 'An Editor' },
        },
        swe: { obj: { name: 'Klocka' } },
      },
      item_images: { eng: { img: { caption: 'A clock' } } },
      item_links: { eng: { l1: { description: 'Same station' } } },
      outside_items: { eng: { far: { name: 'Fort' } } },
      partners: { swe: { museum: { name: 'Museet', city_display: 'Stockholm' } } },
      countries: { eng: { swe: { name: 'Sweden' } } },
      timeline_events: { eng: { ev: { name: 'Opening' } } },
    },
  }
}

const json = (files: Map<string, unknown>, path: string) => files.get(path) as Record<string, unknown> & Record<string, unknown>[]

describe('buildExhibition', () => {
  const files = buildExhibition(fixture())

  it('writes every file the viewer routes require', () => {
    for (const name of ['exhibition', 'items', 'partners', 'countries', 'themes', 'glossary', 'dynasties', 'languages', 'timelines', 'timeline_events', 'related_content', 'tags', 'manifest']) {
      expect(files.has(`${name}.json`), name).toBe(true)
    }
  })

  it('keys every language by its ISO 639-1 code, never the legacy one', () => {
    const exhibition = json(files, 'exhibition.json')
    expect(exhibition['languages']).toEqual(['en', 'sv'])
    expect(exhibition['titles']).toEqual({ en: 'Pilot', sv: 'Pilot SV' })
    expect(files.has('translations/items.sv.json')).toBe(true)
    expect([...files.keys()].some(k => k.endsWith('.se.json') || k.includes('.eng.') || k.includes('.swe.'))).toBe(false)
  })

  it('writes the ISO alpha-2 country code, and none for an id that is no ISO country', () => {
    expect(json(files, 'countries.json')).toEqual([
      { id: 'swe', code: 'se', internal_name: null },
      { id: 'aus', code: 'au', internal_name: null },
      { id: 'zzz', code: null, internal_name: null },
    ])
  })

  it("writes the root's identity and no site runtime in exhibition.json", () => {
    const exhibition = json(files, 'exhibition.json')
    expect(exhibition).toMatchObject({ id: 'root', kind: 'exhibition', slug: 'pilot', headlines: { en: 'A quote' }, abouts: { en: 'About it' } })
    for (const key of ['banner_item_id', 'homepage_item_id', 'popup_logos', 'has_timeline', 'hidden_partner_ids', 'sibling_sites', 'backward_compatibility']) {
      expect(exhibition, key).not.toHaveProperty(key)
    }
    expect(exhibition['media']).toEqual([{ type: 'video', title: null, description: null, url: 'https://example.org/v', language: 'sv' }])
  })

  it('builds the theme tree: About from the root, themes 2, 3…, pictures with their texts', () => {
    const themes = json(files, 'themes.json') as unknown as Record<string, unknown>[]
    expect(themes.map(t => [t['id'], t['display_order']])).toEqual([
      ['root', 1],
      ['t1', 2],
      ['t2', 3],
    ])
    expect(themes[1]!['pictures']).toEqual([
      {
        picture_item_id: 'pic',
        parent_item_id: 'obj',
        parent_in_package: true,
        display_order: 1,
        image_url: 'https://x/pub/img.jpg',
        related: [{ picture_item_id: 'obj2', descriptions: { en: 'Same station' }, reciprocal_descriptions: {} }],
      },
    ])
    // A placed object stands for itself and shows its own image.
    expect((themes[2]!['pictures'] as Record<string, unknown>[])[0]).toMatchObject({ picture_item_id: 'obj2', parent_item_id: 'obj2', image_url: 'https://x/pub/img2.jpg' })
    const en = json(files, 'translations/themes.en.json')
    expect(en['root']).toEqual({ title: 'Pilot', presentation: 'About it', quote: 'A quote' })
    expect(en['t1']).toEqual({ title: 'One', presentation: 'Body' })
    expect(en['t1/pic']).toEqual({ contextual_description: 'Why it is here', image_caption: 'The clock' })
  })

  it('gives a theme with no cover its first picture that has an image, and none to a theme without pictures', () => {
    const themes = json(files, 'themes.json') as unknown as Record<string, unknown>[]
    expect(themes.map(t => t['cover_picture_item_id'])).toEqual([null, 'pic', 'obj2'])
  })

  it("keeps the panel's cover, and otherwise looks in the sub-themes, skipping pictures with no image", () => {
    const shown = (id: string) => ({ picture_item_id: id, image_url: `https://x/${id}.jpg` })
    const blank = (id: string) => ({ picture_item_id: id, image_url: null })
    expect(fallbackCover([blank('a'), shown('b')])).toBe('b')
    expect(fallbackCover([blank('a')], [{ pictures: [blank('c')] }, { pictures: [shown('d')] }])).toBe('d')
    expect(fallbackCover([], [])).toBeNull()

    const pkg = fixture()
    pkg.collections.find(c => c.id === 't1')!['cover_item_id'] = 'pic'
    pkg.collections.find(c => c.id === 't2')!['cover_item_id'] = 'obj'
    const themes = buildExhibition(pkg).get('themes.json') as Record<string, unknown>[]
    expect(themes.map(t => t['cover_picture_item_id'])).toEqual([null, 'pic', 'obj'])
  })

  it("writes the members under the contract's names, with their pictures' images and their related records", () => {
    const items = json(files, 'items.json') as unknown as Record<string, unknown>[]
    expect(items.map(i => i['id'])).toEqual(['obj', 'obj2'])
    const clock = items[0]!
    expect(clock['languages']).toEqual(['en', 'sv'])
    expect(clock['glossary_ids']).toEqual(['g'])
    expect(clock['images']).toEqual([
      { url: 'https://x/pub/img.jpg', display_order: 1, alt_text: null, languages: ['en'], captions: { en: 'A clock' }, photographer: null, copyright: null },
    ])
    expect(clock['related_items']).toEqual([
      { id: 'far', type: 'monument', project_id: null, in_package: false, justifications: {}, names: { en: 'Fort' }, country_id: 'jor', image: 'https://x/pub/far.jpg' },
      { id: 'obj2', type: 'object', project_id: null, in_package: true, justifications: { en: 'Same station' } },
    ])
    const en = json(files, 'translations/items.en.json')
    expect(en['obj']).toEqual({
      name: 'Clock',
      scriber: 'Someone',
      linkcatalogs: 'Cat. 1',
      materials: ['Brass'],
      author: 'Ann Writer',
      credit_names: { author: [{ firstname: 'Ann', lastname: 'Writer' }] },
    })
    // An as-written credit line is not printed: legacy printed the Author records only (pass 6, N6).
    expect(en['obj2']).toEqual({ name: 'Bell' })
    // An image with no text of its own is shown in every language: no
    // `languages` list, which the viewer would read as "in none".
    const bell = items[1]!
    expect((bell['images'] as Record<string, unknown>[])[0]).not.toHaveProperty('languages')
  })

  it('names every partner in English, from its own name when it has no English text', () => {
    expect(json(files, 'translations/partners.en.json')['museum']).toEqual({ name: 'The Museum' })
    expect(json(files, 'translations/partners.sv.json')['museum']).toEqual({ name: 'Museet', city: 'Stockholm' })
    expect((json(files, 'partners.json') as unknown as Record<string, unknown>[])[0]).toMatchObject({ item_count: 1, level: 'partner', languages: ['sv'] })
  })

  it('writes tags, timelines, glossary spellings and related content from the model only', () => {
    expect(json(files, 'tags.json')).toEqual([{ id: 'tag', category: 'subject', label: 'Trains' }])
    expect(json(files, 'timelines.json')).toEqual([{ id: 'tl', internal_name: null, country_id: null, source: 'site' }])
    expect(json(files, 'translations/glossary.sv.json')).toEqual({ g: { spellings: ['Khan'] } })
    expect(json(files, 'related_content.json')).toEqual([
      { id: 'web', category: 'website', kind: 'link', display_order: 1, url: 'https://example.org', titles: { en: 'More', sv: 'More' }, descriptions: {} },
    ])
  })

  it('names the site and its projects in the manifest', () => {
    expect(json(files, 'manifest.json')).toMatchObject({
      site: { key: 'pilot', languages: [{ code: 'en', label: 'English' }, { code: 'sv', label: 'Swedish' }], names: { en: 'Pilot', sv: 'Pilot SV' } },
      kind: 'exhibition',
      itemCount: 2,
      themeCount: 3,
      projects: { proj: { name: {}, site_url: 'https://p.example', related_database_url: null, artistic_introduction_url: null } },
    })
    // No `home_site`: `null` would draw the Galleries chip.
    expect((json(files, 'manifest.json')['projects'] as Record<string, Record<string, unknown>>)['proj']).not.toHaveProperty('home_site')
  })

  it('carries no legacy key anywhere', () => {
    const text = JSON.stringify([...files.values()])
    expect(text).not.toMatch(/backward_compatibility|legacy_|mwnf3/)
  })

  it('refuses a root with no English title', () => {
    const pkg = fixture()
    pkg.texts['collections'] = { swe: { root: { title: 'Pilot SV' } } }
    expect(() => buildExhibition(pkg)).toThrow(/no title in eng/)
  })
})
