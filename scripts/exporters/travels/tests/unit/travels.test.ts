import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Database } from '../../src/core/database.js'
import { resolveScope, shippedTree } from '../../src/core/scope.js'
import { CollectionExporter } from '../../src/exporters/collection-exporter.js'
import { ItemExporter } from '../../src/exporters/item-exporter.js'
import { ManifestExporter } from '../../src/exporters/manifest-exporter.js'
import { contextWith, scopeWith } from './support.js'

type Params = (string | number | null)[]
function fakeDb(answer: (sql: string, params: Params) => unknown[] | undefined): Database {
  return { query: async (sql: string, params: Params = []) => answer(sql, params) ?? [] } as unknown as Database
}

const tree = [
  { id: 'root', parent_id: null, type: 'collection', purpose: 'travels-root', context_id: 'travels-context', display_order: 1, internal_name: 'root' },
  { id: 'trail-b', parent_id: 'root', type: 'exhibition trail', purpose: null, display_order: 2, internal_name: 'b' },
  { id: 'trail-a', parent_id: 'root', type: 'exhibition trail', purpose: null, display_order: 1, internal_name: 'a' },
  { id: 'itinerary', parent_id: 'trail-a', type: 'itinerary', purpose: null, display_order: 1, internal_name: 'i' },
  { id: 'location', parent_id: 'itinerary', type: 'location', purpose: null, display_order: 1, internal_name: 'l' },
]

describe('the Travels scope', () => {
  it('ships the whole tree, parents first, in display order', () => {
    expect(shippedTree('root', tree).map(c => c.id)).toEqual(['root', 'trail-a', 'trail-b', 'itinerary', 'location'])
  })

  it("takes the locations' members as its items and the trails' members as references", async () => {
    const asked: string[] = []
    const db = fakeDb((sql, params) => {
      asked.push(sql)
      if (sql.includes('FROM collections')) return tree
      if (sql.includes('FROM collection_item') && params.includes('location')) return [{ id: 'monument', project_id: 'iam' }]
      if (sql.includes('FROM collection_item') && params.includes('trail-a')) {
        return [
          { collection_id: 'trail-a', item_id: 'isl-object' },
          { collection_id: 'trail-a', item_id: 'isl-monument' },
        ]
      }
      if (sql.includes('FROM collection_partner')) return [{ partner_id: 'museum' }]
      if (sql.includes('FROM projects')) return [{ context_id: 'iam-context' }]
      return undefined
    })
    const scope = await resolveScope(db)
    expect(scope).toMatchObject({
      rootId: 'root',
      collectionIds: ['root', 'trail-a', 'trail-b', 'itinerary', 'location'],
      trailIds: ['trail-a', 'trail-b'],
      itemIds: ['monument'],
      entryIds: ['isl-monument', 'isl-object'],
      projectIds: ['iam'],
      partnerIds: ['museum'],
      contextIds: ['travels-context', 'iam-context'],
    })
    expect(scope.entriesByTrail.get('trail-a')).toEqual(['isl-object', 'isl-monument'])
    // The site's context is its root's own: no legacy key is read to find it.
    expect(asked.some(sql => sql.includes('backward_compatibility') || sql.includes('FROM contexts'))).toBe(false)
  })

  it('refuses a database with no Travels root', async () => {
    const db = fakeDb(() => [])
    await expect(resolveScope(db)).rejects.toThrow(/travels-root/)
  })
})

describe('the Travels exporters', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'travels-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))
  const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))

  it("gives a trail its entries, its starting point and its publication's page", async () => {
    const db = fakeDb((sql, params) => {
      if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
      if (sql.includes('FROM collections') && sql.includes('map_zoom')) {
        return ['root', 'trail-a'].map(id => ({
          id,
          type: id === 'root' ? 'collection' : 'exhibition trail',
          purpose: id === 'root' ? 'travels-root' : null,
          internal_name: id,
          backward_compatibility: `mwnf3_travels:${id}`,
          parent_id: id === 'root' ? null : 'root',
          display_order: null,
          country_id: null,
          latitude: null,
          longitude: null,
          map_zoom: null,
          extra: null,
        }))
      }
      if (sql.includes('FROM collection_item') && params.includes('isl-object')) {
        return [
          {
            collection_id: 'trail-a',
            item_id: 'isl-object',
            display_order: null,
            extra: null,
            placement_texts: [{ lang: 'eng', description: 'Why it is on the trail', title: null }],
          },
        ]
      }
      if (sql.includes('FROM collection_partner')) return [{ collection_id: 'trail-a', partner_id: 'museum', level: 'partner' }]
      if (sql.includes('FROM publication_collection')) return [{ collection_id: 'trail-a', publication_id: 'p1' }]
      if (sql.includes('FROM publications WHERE')) return [{ id: 'p1', backward_compatibility: 'mwnf3:bookbase:7' }]
      if (sql.includes('FROM publication_translations')) return [{ id: 'p1', language: 'en', title: 'Travel Book' }]
      return undefined
    })
    const scope = scopeWith({
      collectionIds: ['root', 'trail-a'],
      trailIds: ['trail-a'],
      entryIds: ['isl-object'],
    })
    await new CollectionExporter(contextWith(db, outputDir, scope)).export()
    const [root, trail] = read('collections.json')
    expect(root).not.toHaveProperty('entries')
    expect(trail).toMatchObject({
      id: 'trail-a',
      items: [],
      entries: [{ id: 'isl-object', display_order: null, texts: { en: { description: 'Why it is on the trail' } } }],
      partners: [{ id: 'museum', level: 'partner' }],
      publications: [
        {
          id: 'p1',
          titles: { en: 'Travel Book' },
          site: 'publications',
          path: '/publication/p1',
          url: 'https://example.test/publications/#/publication/p1',
        },
      ],
    })
  })

  it("lists a location's monuments in display order, with no legacy key", async () => {
    const asked: string[] = []
    const db = fakeDb(sql => {
      asked.push(sql)
      if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
      return undefined
    })
    const scope = scopeWith({ collectionIds: ['location'], itemIds: ['monument-b', 'monument-a'] })
    await new CollectionExporter(contextWith(db, outputDir, scope)).export()
    // The display order holds legacy's order (tr_monuments ORDER BY number); the id only breaks ties.
    const members = asked.find(sql => sql.includes('JOIN items i ON i.id = ci.item_id')) ?? ''
    expect(members).toMatch(/ORDER BY ci\.collection_id, ci\.display_order IS NULL, ci\.display_order, ci\.item_id/)
    expect(members).not.toMatch(/backward_compatibility/)
  })
  it("reads a monument's texts from its Travels row, whatever its project", async () => {
    const translation = (context_id: string, name: string) => ({
      item_id: 'monument',
      language_id: 'eng',
      context_id,
      name,
      alternate_name: null,
      description: null,
      type: null,
      holder: null,
      owner: null,
      initial_owner: null,
      dates: null,
      location: null,
      dimensions: null,
      place_of_production: null,
      method_for_datation: null,
      method_for_provenance: null,
      provenance: null,
      obtention: null,
      bibliography: null,
      extra: null,
      copy_editor_credit: null,
      translator_credit: null,
      translation_copy_editor_credit: null,
    })
    const db = fakeDb(sql => {
      if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
      if (sql.includes('ORDER BY type, display_order, internal_name')) {
        return [{ id: 'monument', type: 'monument', internal_name: 'm', project_id: 'iam', latitude: null, longitude: null }]
      }
      if (sql.includes('FROM projects')) return [{ id: 'iam', context_id: 'a-iam-context' }]
      if (sql.includes('FROM item_translations it')) {
        return [translation('a-iam-context', 'Project row'), translation('travels-context', 'Travels row')]
      }
      return undefined
    })
    const scope = scopeWith({ itemIds: ['monument'], projectIds: ['iam'], contextIds: ['travels-context', 'a-iam-context'] })
    await new ItemExporter(contextWith(db, outputDir, scope)).export()
    expect(read('translations/items.en.json').monument).toEqual({ name: 'Travels row' })
    expect(read('items.json')[0]).not.toHaveProperty('filters')
  })
  it("ships a text's credits as written, with no Author record", async () => {
    const asked: string[] = []
    const db = fakeDb(sql => {
      asked.push(sql)
      if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
      if (sql.includes('ORDER BY type, display_order, internal_name')) {
        return [{ id: 'monument', type: 'monument', internal_name: 'm', project_id: null, latitude: null, longitude: null }]
      }
      if (sql.includes('FROM item_translations it')) {
        return [{ item_id: 'monument', language_id: 'eng', context_id: 'travels-context', name: 'M',
          author_credit: 'Ana Ruiz.', copy_editor_credit: null, translator_credit: 'Ben Cole.', translation_copy_editor_credit: '' }]
      }
      return undefined
    })
    const scope = scopeWith({ itemIds: ['monument'], contextIds: ['travels-context'] })
    await new ItemExporter(contextWith(db, outputDir, scope)).export()
    const text = read('translations/items.en.json').monument
    expect(text).toMatchObject({ author_credit: 'Ana Ruiz.', translator_credit: 'Ben Cole.' })
    for (const key of ['author', 'copy_editor', 'translator', 'translation_copy_editor', 'copy_editor_credit']) {
      expect(text).not.toHaveProperty(key)
    }
    expect(asked.join(' ')).not.toMatch(/authors|item_translation_author/)
  })

  it("names the site's address and its name in the manifest", async () => {
    const db = fakeDb((sql, params) => {
      if (sql.includes('FROM languages WHERE')) return [{ backward_compatibility: 'en' }]
      if (sql.includes('ct.context_id = ?')) return [{ language_id: 'eng', code: 'en', name: 'English' }]
      if (sql.includes('WHERE ct.collection_id = ?') && params[0] === 'root') return [{ language_id: 'en', title: 'Exhibition Trails' }]
      return undefined
    })
    await new ManifestExporter(contextWith(db, outputDir, scopeWith())).export()
    expect(read('manifest.json')).toMatchObject({
      kind: 'travels',
      site: {
        key: 'travels',
        languages: [{ code: 'en', label: 'English' }],
        names: { en: 'Exhibition Trails' },
        origin: 'https://example.test/travels',
      },
    })
  })
})

/** M4 (pass 10): per-language images and a collection image as cover. */
describe('the Travels collection images', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'travels-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))
  const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))
  const collection = (id: string, type: string, parent: string | null, cover_image_id: string | null = null) => ({
    id,
    type,
    purpose: null,
    internal_name: id,
    backward_compatibility: null,
    parent_id: parent,
    display_order: 1,
    country_id: null,
    latitude: null,
    longitude: null,
    map_zoom: null,
    days: null,
    cover_item_id: null,
    cover_image_id,
    extra: null,
  })

  it("ships each image's language, leaves out an unpublished language's, and resolves a cover image", async () => {
    const db = fakeDb((sql, params) => {
      if (sql.includes('FROM languages')) return [{ id: 'eng' }, { id: 'deu' }, { id: 'zzz' }]
      if (sql.includes('FROM collections') && sql.includes('map_zoom')) {
        return [
          collection('trail', 'exhibition trail', null),
          collection('itinerary', 'itinerary', 'trail', 'loc-image'),
          collection('location', 'location', 'itinerary'),
        ]
      }
      if (sql.includes('FROM collection_images') && sql.includes('WHERE collection_id IN')) {
        return [
          { collection_id: 'trail', path: 'cover-de.jpg', alt_text: null, display_order: 1, language_id: 'deu' },
          { collection_id: 'trail', path: 'cover-en.jpg', alt_text: null, display_order: 2, language_id: 'eng' },
          { collection_id: 'trail', path: 'cover-zz.jpg', alt_text: null, display_order: 3, language_id: 'zzz' },
          { collection_id: 'trail', path: 'title.jpg', alt_text: null, display_order: 4, language_id: null },
          { collection_id: 'location', path: 'loc.jpg', alt_text: 'Location', display_order: 1, language_id: null },
        ]
      }
      if (sql.includes('FROM collection_images') && params.includes('loc-image')) {
        return [{ id: 'loc-image', collection_id: 'location', path: 'loc.jpg', alt_text: 'Location' }]
      }
      return undefined
    })
    const scope = scopeWith({
      collectionIds: ['trail', 'itinerary', 'location'],
      trailIds: ['trail'],
    })
    await new CollectionExporter(contextWith(db, outputDir, scope)).export()
    const [trail, itinerary] = read('collections.json')
    expect(trail.images.map((i: { url: string; language: string | null }) => [i.url.split('/').pop(), i.language])).toEqual([
      ['cover-de.jpg', 'de'],
      ['cover-en.jpg', 'en'],
      ['title.jpg', null],
    ])
    expect(itinerary).toMatchObject({ cover_image_id: 'loc-image', cover_image: { alt_text: 'Location' } })
    expect(itinerary.cover_image.url).toMatch(/loc\.jpg$/)
    expect(itinerary).not.toHaveProperty('cover_item_id')
  })
})
