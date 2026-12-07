import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CollectionExporter, withPublicationLinks } from '../../src/exporters/collection-exporter.js'
import type { Database } from '../../src/core/database.js'
import { contextWith, scopeWith } from './support.js'

/**
 * Explore keeps its site records in `extra`; a location ships its monuments
 * from the model (pass 10 M2). collections.json ships them in the tree order
 * the scope resolved.
 */
describe('CollectionExporter', () => {
  let outputDir: string

  const collection = (id: string, parent_id: string | null, type: string, extra: unknown) => ({
    id,
    type,
    purpose: parent_id ? null : 'explore-root',
    internal_name: id,
    backward_compatibility: `mwnf3_explore:${id}`,
    parent_id,
    display_order: null,
    country_id: null,
    latitude: '47.268735',
    longitude: null,
    map_zoom: 15,
    extra,
  })

  const db = {
    query: async (sql: string) => {
      if (sql.includes('FROM languages')) return [{ id: 'eng', backward_compatibility: 'en' }]
      // The memberships first: their query selects the collection's legacy key too.
      if (sql.includes('FROM collection_item ci')) {
        return [
          {
            collection_id: 'loc',
            item_id: 'item-1',
            display_order: null,
            extra: null,
          },
        ]
      }
      if (sql.includes('FROM collections')) {
        // The database's order, not the tree's.
        return [
          collection('loc', 'root', 'location', {
            historical_background: ['mwnf3_travels:location:IAM:jo:1:V:1'],
          }),
          collection('root', null, 'collection', { explore_home: { banners: [] } }),
        ]
      }
      if (sql.includes('FROM collection_translations')) {
        return [
          {
            collection_id: 'loc',
            language_id: 'eng',
            context_id: 'ctx',
            title: 'Innsbruck',
            description: null,
            quote: null,
            url: null,
            extra: { showOnMonument: true },
          },
        ]
      }
      if (sql.includes('FROM collection_images')) return []
      // The glossary terms a text links (pass 3, B4).
      if (sql.includes('FROM collection_translation_spelling')) {
        return [{ collection_id: 'loc', language_id: 'eng', context_id: 'ctx', glossary_id: 'g-1' }]
      }
      // The model's relations (pass 1), read by id: not the shared loader's
      // query, which joins the related collection for its legacy key.
      if (sql.includes('FROM collection_collection') && !sql.includes('JOIN collections rc')) {
        return [
          { collection_id: 'loc', kind: 'historical_background', related_collection_id: 'travels-loc' },
          { collection_id: 'loc', kind: 'location', related_collection_id: 'root' },
        ]
      }
      if (sql.includes('FROM collection_country') && !sql.includes('cc.')) {
        return [{ collection_id: 'loc', country_id: 'aut' }]
      }
      return []
    },
  } as unknown as Database

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'explore-collections-'))
  })

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true })
  })

  it("ships the tree in the scope's order, with Explore's extra on collections and memberships", async () => {
    const result = await new CollectionExporter(
      contextWith(db, outputDir, scopeWith({ collectionIds: ['root', 'loc'], itemIds: ['item-1'] }))
    ).export()

    expect(result.count).toBe(2)
    const output = JSON.parse(readFileSync(join(outputDir, 'collections.json'), 'utf-8'))
    expect(output.map((c: { id: string }) => c.id)).toEqual(['root', 'loc'])
    expect(output[0].extra).toEqual({ explore_home: { banners: [] } })
    expect(output[1]).toMatchObject({
      map_zoom: 15,
      latitude: 47.268735,
      extra: { historical_background: ['mwnf3_travels:location:IAM:jo:1:V:1'] },
      items: [{ id: 'item-1', display_order: null }],
      monuments: [{ main: 'item-1', related: [], parts: [], museum_ids: [], position: null }],
    })

    const english = JSON.parse(
      readFileSync(join(outputDir, 'translations', 'collections.en.json'), 'utf-8')
    )
    expect(english).toEqual({ loc: { title: 'Innsbruck', extra: { showOnMonument: true }, glossary_ids: ['g-1'] } })
  })

  it("groups a location's records into monuments and names an itinerary stop's location (pass 10 M2)", async () => {
    const tree = {
      query: async (sql: string, params?: (string | number | null)[]) => {
        if (sql.includes('FROM collection_item ci')) {
          return [
            { collection_id: 'loc', item_id: 'haram', display_order: null, extra: null },
            { collection_id: 'loc', item_id: 'vm', display_order: 2, extra: null },
            { collection_id: 'loc', item_id: 'tr', display_order: 1, extra: null },
            { collection_id: 'itin', item_id: 'dome', display_order: 1, extra: null },
          ]
        }
        if (sql.includes('FROM collections') && !sql.includes('collection_collection')) {
          return [
            collection('root', null, 'collection', null),
            collection('loc', 'root', 'location', null),
            collection('itin', 'root', 'itinerary', null),
          ]
        }
        if (sql.includes('FROM collection_collection')) {
          return [{ collection_id: 'itin', kind: 'location', related_collection_id: 'loc' }]
        }
        if (sql.includes('parent_id IN')) return [{ id: 'dome', parent_id: 'haram' }]
        if (sql.includes('FROM item_item_links')) return [{ source_id: 'vm', target_id: 'tr' }]
        if (sql.includes('FROM partners')) return [{ id: 'museum', monument_item_id: 'vm' }]
        if (sql.includes('latitude, longitude, map_zoom FROM items')) {
          return [{ id: 'vm', latitude: '35.5', longitude: '-5.1', map_zoom: 16 }]
        }
        if (sql.includes('SELECT id, project_id FROM items')) {
          return [
            { id: 'haram', project_id: null },
            { id: 'vm', project_id: 'isl' },
            { id: 'tr', project_id: 'isl' },
          ]
        }
        return db.query(sql, params)
      },
    } as unknown as Database
    await new CollectionExporter(
      contextWith(
        tree,
        outputDir,
        scopeWith({
          collectionIds: ['root', 'loc', 'itin'],
          itemIds: ['haram', 'vm', 'tr', 'dome'],
          museumIds: ['museum'],
        })
      )
    ).export()

    const output = JSON.parse(readFileSync(join(outputDir, 'collections.json'), 'utf-8'))
    // The complex leads with its part; the Virtual Museum records, linked, are one monument.
    expect(output[1].monuments).toEqual([
      { main: 'haram', related: [], parts: ['dome'], museum_ids: [], position: null },
      {
        main: 'tr',
        related: ['vm'],
        parts: [],
        museum_ids: ['museum'],
        position: { latitude: 35.5, longitude: -5.1, map_zoom: 16 },
      },
    ])
    expect(output[2].items).toEqual([{ id: 'dome', display_order: 1, location_collection_id: 'loc' }])
    expect(output[2]).not.toHaveProperty('monuments')
  })

  it('ships the relations by id and the countries by ISO-3 id, keeping only shipped collections', async () => {
    await new CollectionExporter(
      contextWith(db, outputDir, scopeWith({ collectionIds: ['root', 'loc'], itemIds: ['item-1'] }))
    ).export()

    const output = JSON.parse(readFileSync(join(outputDir, 'collections.json'), 'utf-8'))
    expect(output[0]).toMatchObject({ related: {}, countries: [] })
    // travels-loc is not in the scope, so its link is left out.
    expect(output[1]).toMatchObject({ related: { location: ['root'] }, countries: ['aut'] })
  })

  it('ships a link to a collection with no legacy key in `related` only, without failing', async () => {
    const unkeyed = {
      query: async (sql: string, params?: (string | number | null)[]) => {
        // The shared loader's query: the linked collection was made in the panel.
        if (sql.includes('JOIN collections rc')) {
          return [{ collection_id: 'loc', kind: 'location', related_collection_id: 'root', backward_compatibility: null }]
        }
        return db.query(sql, params)
      },
    } as unknown as Database

    await new CollectionExporter(
      contextWith(unkeyed, outputDir, scopeWith({ collectionIds: ['root', 'loc'], itemIds: ['item-1'] }))
    ).export()

    const output = JSON.parse(readFileSync(join(outputDir, 'collections.json'), 'utf-8'))
    expect(output[1].related).toEqual({ location: ['root'] })
    const english = JSON.parse(readFileSync(join(outputDir, 'translations', 'collections.en.json'), 'utf-8'))
    expect(english.loc.extra).not.toHaveProperty('location_ids')
  })
})

/**
 * D5 (#2539): a Travel Book record that names its publication links to the
 * publication's page on the Publications site; the tour teasers stay (D-T4).
 */
describe('withPublicationLinks', () => {
  const publications = {
    slug: 'publications',
    kind: 'standalone',
    origin: 'https://example.test/publications',
    itemPath: '/item/:id',
    rule: null,
  }
  const extra = {
    explore_home: { banners: [] },
    explore_travel: {
      books: [
        { id: 3, publication_id: 'p7', texts: { en: { read_more: 'https://books.museumwnf.org/book/7/en' } } },
        { id: 4, publication_id: null },
      ],
      tours: [{ id: 1 }],
    },
  }

  it('links each Travel Book to its Publications page and keeps the rest as it is', () => {
    expect(withPublicationLinks(extra, publications)).toEqual({
      explore_home: { banners: [] },
      explore_travel: {
        books: [
          {
            id: 3,
            publication_id: 'p7',
            texts: { en: { read_more: 'https://books.museumwnf.org/book/7/en' } },
            publication: {
              site: 'publications',
              path: '/publication/p7',
              url: 'https://example.test/publications/#/publication/p7',
            },
          },
          { id: 4, publication_id: null },
        ],
        tours: [{ id: 1 }],
      },
    })
  })

  it('changes nothing without the Publications site or a travel layer', () => {
    expect(withPublicationLinks(extra, null)).toBe(extra)
    expect(withPublicationLinks({ historical_background: [] }, publications)).toEqual({ historical_background: [] })
  })

  // Pass 10 (N2): a read_more no new site has a page for becomes the record's
  // publication page; one the rewrite places keeps its address.
  it("puts a read_more the new-site rewrite can't place on the publication's page", () => {
    const record = {
      id: 5,
      publication_id: 'p9',
      texts: {
        eng: { title: 'T', read_more: 'https://books.museumwnf.org/book/9/en' },
        ita: { title: 'T', read_more: 'https://books.museumwnf.org/books_detail.php?booklngid=9;en' },
        spa: { title: 'T' },
      },
    }
    const placed = (href: string) => !href.includes('books_detail.php')
    const out = withPublicationLinks({ explore_travel: { books: [record] } }, publications, placed) as {
      explore_travel: { books: { texts: Record<string, { read_more?: string }> }[] }
    }
    const texts = out.explore_travel.books[0]!.texts
    expect(texts['eng']!.read_more).toBe('https://books.museumwnf.org/book/9/en')
    expect(texts['ita']!.read_more).toBe('https://example.test/publications/#/publication/p9')
    expect(texts['spa']).toEqual({ title: 'T' })
  })
})
