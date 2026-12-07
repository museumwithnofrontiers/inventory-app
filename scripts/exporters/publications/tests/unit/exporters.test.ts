import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveScope } from '../../src/core/scope.js'
import { EditionExporter } from '../../src/exporters/edition-exporter.js'
import { ManifestExporter } from '../../src/exporters/manifest-exporter.js'
import { PublicationExporter, isServableDocument, pickCover } from '../../src/exporters/publication-exporter.js'
import { TrailExporter } from '../../src/exporters/trail-exporter.js'
import { SITES, contextWith, fakeDb, scopeWith } from './support.js'

const DOC = '0c6f5a52-8a4b-4d61-9d7e-111111111111.pdf'

describe('the Publications exporters', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'publications-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))
  const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))

  const languages: [string, unknown[]] = [
    'FROM languages',
    [
      { id: 'eng', backward_compatibility: 'en' },
      { id: 'fra', backward_compatibility: 'fr' },
    ],
  ]

  it('resolves the scope: trails, catalogue items and trail entries', async () => {
    const db = fakeDb([
      ['FROM publications', [{ id: 'p1', project_id: 'iam' }, { id: 'p2', project_id: null }]],
      ['FROM publication_collection', [{ key: 'p1', value: 't1' }]],
      ['FROM publication_item', [{ key: 'p1', value: 'm9' }]],
      ['FROM collection_item', [{ key: 't1', value: 'o2' }, { key: 't1', value: 'o1' }]],
    ])
    const scope = await resolveScope(db)
    expect(scope.publicationIds).toEqual(['p1', 'p2'])
    expect(scope.projectIds).toEqual(['iam'])
    expect(scope.trailsByPublication.get('p1')).toEqual(['t1'])
    expect(scope.catalogueByPublication.get('p1')).toEqual(['m9'])
    expect(scope.entriesByTrail.get('t1')).toEqual(['o2', 'o1'])
    expect(scope.referenceIds).toEqual(['m9', 'o1', 'o2'])
  })

  it('writes each publication with its cover, pages, PDFs and texts, and leaves hidden editions out', async () => {
    const db = fakeDb([
      languages,
      [
        'FROM publications p',
        [
          {
            id: 'p1',
            internal_name: 'Jordan',
            backward_compatibility: 'mwnf3:bookbase:7',
            category: 'exhibition-trail',
            project_id: 'iam',
            project_context_id: 'ctx-iam',
            country_id: 'jor',
            language_id: 'eng',
            status: 'published',
            display_order: null,
            extra: { region: 'Middle East' },
          },
        ],
      ],
      [
        'FROM publication_translations',
        [
          { publication_id: 'p1', language_id: 'eng', context_id: 'ctx-default', title: 'Wrong context', subtitle: null, description: null, introduction: null, author_credit: null, photography_credit: null, coordination_credit: null },
          { publication_id: 'p1', language_id: 'eng', context_id: 'ctx-iam', title: 'The Umayyads', subtitle: 'Rise', description: 'About', introduction: null, author_credit: 'Ed. by A', photography_credit: 'B', coordination_credit: null, note: 'A book note' },
        ],
      ],
      [
        'FROM publication_editions',
        [
          { id: 'e-fr', publication_id: 'p1', language_id: 'fra' },
          { id: 'e-en', publication_id: 'p1', language_id: 'eng' },
        ],
      ],
      [
        'FROM publication_images',
        [
          { publication_id: 'p1', publication_edition_id: 'e-fr', kind: 'cover', path: 'fr.jpg', alt_text: null, display_order: 1, extra: null },
          { publication_id: 'p1', publication_edition_id: 'e-hidden', kind: 'cover', path: 'hidden.jpg', alt_text: null, display_order: 2, extra: null },
          { publication_id: 'p1', publication_edition_id: 'e-en', kind: 'cover', path: 'en.jpg', alt_text: 'Cover', photographer: 'C', display_order: 3 },
          { publication_id: 'p1', publication_edition_id: null, kind: 'page', path: 'page1.jpg', alt_text: null, display_order: 1, extra: null },
        ],
      ],
      [
        'FROM publication_documents',
        [
          { id: 'd1', publication_id: 'p1', publication_edition_id: null, language_id: 'eng', kind: 'sample', path: DOC },
          { id: 'd2', publication_id: 'p1', publication_edition_id: null, language_id: null, kind: 'credits', path: 'books/7/credits.pdf' },
        ],
      ],
      ['FROM publication_tag', [{ publication_id: 'p1', tag_id: 'tag-1' }]],
    ])
    const scope = scopeWith({
      publicationIds: ['p1'],
      trailsByPublication: new Map([['p1', ['t1']]]),
      catalogueByPublication: new Map([['p1', ['m9']]]),
    })
    await new PublicationExporter(contextWith(db, outputDir, scope)).export()

    const [p] = read('publications.json')
    expect(p).not.toHaveProperty('extra')
    expect(p).toMatchObject({
      id: 'p1',
      category: 'exhibition-trail',
      country_id: 'jor',
      language: 'en',
      cover: { url: 'https://example.test/pub/en.jpg', alt_text: 'Cover', photographer: 'C', edition_id: 'e-en' },
      pages: [{ url: 'https://example.test/pub/page1.jpg', edition_id: null }],
      documents: [{ id: 'd1', kind: 'sample', url: `https://example.test/doc/${DOC}`, language: 'en' }],
      edition_ids: ['e-fr', 'e-en'],
      tag_ids: ['tag-1'],
      trail_ids: ['t1'],
      catalogue_item_ids: ['m9'],
      languages: ['en'],
    })
    expect(JSON.stringify(p)).not.toContain('hidden.jpg')
    expect(read('translations/publications.en.json')).toEqual({
      p1: { title: 'The Umayyads', subtitle: 'Rise', description: 'About', author_credit: 'Ed. by A', photography_credit: 'B', note: 'A book note' },
    })
  })

  it('writes the editions with their shop links, never from extra (pass 10, S1)', async () => {
    const db = fakeDb([
      languages,
      [
        'FROM publication_editions',
        [
          {
            id: 'e1', publication_id: 'p1', language_id: 'eng', format: 'print', edition: 1, publish_year: 2000,
            isbn: '978-3-902782-00-0', publisher: 'MWNF', page_count: 200, image_count: 100, plan_count: 3,
            dimensions: '24 × 17 cm', binding: 'paperback', display_order: null,
            backward_compatibility: 'mwnf3:books:7:en:1:book:1',
            extra: { shop_links: [{ name: 'Shop', url: 'https://shop.test' }] },
          },
        ],
      ],
      [
        'FROM publication_edition_translations',
        [
          {
            publication_edition_id: 'e1', language_id: 'eng', title: 'Edition title', subtitle: null, description: null,
            introduction: null, author_credit: 'A', photography_credit: null, coordination_credit: null, note: 'A note',
          },
          {
            publication_edition_id: 'e1', language_id: 'fra', title: 'Not its language', subtitle: null, description: null,
            introduction: null, author_credit: null, photography_credit: null, coordination_credit: null, note: null,
          },
        ],
      ],
      [
        'FROM publication_images',
        [{ publication_id: 'p1', publication_edition_id: 'e1', kind: 'cover', path: 'c.jpg', alt_text: null, display_order: 1, extra: null }],
      ],
      [
        'FROM publication_documents',
        [{ id: 'd1', publication_id: 'p1', publication_edition_id: 'e1', language_id: 'eng', kind: 'credits', path: DOC }],
      ],
      [
        'FROM links',
        [
          { linkable_id: 'e1', title: 'Amazon', url: 'https://amazon.test/b', display_order: 1 },
          { linkable_id: 'e1', title: 'Casa del Libro', url: 'https://casa.test/b', display_order: 2 },
        ],
      ],
    ])
    await new EditionExporter(contextWith(db, outputDir, scopeWith({ publicationIds: ['p1'] }))).export()
    const [e] = read('editions.json')
    expect(e).toMatchObject({
      id: 'e1',
      language: 'en',
      format: 'print',
      isbn: '978-3-902782-00-0',
      cover: { url: 'https://example.test/pub/c.jpg' },
      documents: [{ kind: 'credits', url: `https://example.test/doc/${DOC}` }],
      texts: {
        title: 'Edition title', subtitle: null, description: null, introduction: null,
        author_credit: 'A', photography_credit: null, coordination_credit: null, note: 'A note',
      },
      image_count: 100,
    })
    expect(e).not.toHaveProperty('counts_as_written')
    expect(e['shop_links']).toEqual([
      { title: 'Amazon', url: 'https://amazon.test/b', order: 1 },
      { title: 'Casa del Libro', url: 'https://casa.test/b', order: 2 },
    ])
    expect(JSON.stringify(e)).not.toContain('shop.test')
  })

  it('writes the trails with their Travels page and entries', async () => {
    const db = fakeDb([
      ['FROM collections WHERE', [{ id: 't1', backward_compatibility: 'mwnf3_travels:trail:IAM:jo:1' }]],
      ['FROM collection_translations', [{ id: 't1', language: 'en', title: 'The Umayyads', subtitle: null }]],
    ])
    const scope = scopeWith({ trailIds: ['t1'], entriesByTrail: new Map([['t1', ['o1', 'o2']]]) })
    await new TrailExporter(contextWith(db, outputDir, scope)).export()
    expect(read('trails.json')).toEqual([
      {
        id: 't1',
        backward_compatibility: 'mwnf3_travels:trail:IAM:jo:1',
        titles: { en: 'The Umayyads' },
        subtitles: {},
        site: 'travels',
        path: '/trail/t1',
        url: 'https://example.test/travels/#/trail/t1',
        entry_ids: ['o1', 'o2'],
      },
    ])
  })

  it("names the site's address in the manifest", async () => {
    const db = fakeDb([
      ['FROM languages WHERE', [{ backward_compatibility: 'en' }]],
      ['FROM publication_translations', [{ language_id: 'eng', code: 'en', name: 'English' }]],
    ])
    await new ManifestExporter(contextWith(db, outputDir, scopeWith({ publicationIds: ['p1'] }))).export()
    expect(read('manifest.json')).toMatchObject({
      kind: 'publications',
      site: { key: 'publications', languages: [{ code: 'en', label: 'English' }], names: {}, origin: 'https://example.test/publications' },
    })
  })
})

describe('pickCover and isServableDocument', () => {
  const cover = (edition_id: string | null, url: string) => ({ url, alt_text: null, photographer: null, display_order: 0, edition_id })
  it('takes no cover of a hidden edition', () => {
    expect(pickCover([cover('hidden', 'h'), cover(null, 'n')], new Map(), 'eng')?.url).toBe('n')
  })
  it('serves only a document stored under its /doc name', () => {
    expect(isServableDocument(DOC)).toBe(true)
    expect(isServableDocument('books/7/sample.pdf')).toBe(false)
  })
})

describe('unsynced documents', () => {
  it('reads only the documents whose file synced (no size placeholder)', async () => {
    const outputDir = mkdtempSync(join(tmpdir(), 'publications-docs-'))
    try {
      const asked: string[] = []
      const db = {
        query: async (sql: string) => {
          asked.push(sql)
          return []
        },
      } as unknown as Parameters<typeof contextWith>[0]
      const scope = scopeWith({ publicationIds: ['p1'] })
      await new PublicationExporter(contextWith(db, outputDir, scope)).export()
      await new EditionExporter(contextWith(db, outputDir, scope)).export()
      const documentQueries = asked.filter(sql => sql.includes('FROM publication_documents'))
      expect(documentQueries).toHaveLength(2)
      for (const sql of documentQueries) expect(sql).toContain('size <> 1')
    } finally {
      rmSync(outputDir, { recursive: true, force: true })
    }
  })
})

describe('the new-site links (pass 12)', () => {
  it('writes the legacy addresses of the manifest and the texts on the new sites', async () => {
    const { withNewSiteLinks } = await import('../../../shared/new-site-links.mjs')
    const { legacyAddressTarget } = await import('@museumwnf/viewer-core/legacy-addresses')
    const outputDir = mkdtempSync(join(tmpdir(), 'publications-links-'))
    try {
      const context = contextWith(fakeDb([]), outputDir, scopeWith())
      context.newSiteLinks = value => withNewSiteLinks(value, SITES, legacyAddressTarget)
      const exporter = new ManifestExporter(context) as unknown as { writeJson: (f: string, d: unknown) => Promise<void> }
      await exporter.writeJson('manifest.json', {
        projects: {
          isl: {
            site_url: 'https://islamicart.museumwnf.org/',
            related_database_url: 'https://islamicart.museumwnf.org/database.php',
            // The legacy site's own home (cutover): it stays.
            artistic_introduction_url: 'https://www.museumwnf.org/',
          },
        },
      })
      await exporter.writeJson('editions.json', [
        {
          display: {
            about: 'Read [the book](https://books.museumwnf.org/book/12/en). See https://islamicart.museumwnf.org/partners.php.',
          },
          // A Travels tour (D-T4) has no new page: it stays on legacy.
          tour: 'https://travels.museumwnf.org/tourdetails.php?id=3',
        },
      ])
      const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))
      expect(read('manifest.json')).toEqual({
        projects: {
          isl: {
            site_url: 'https://example.test/islamicart/#/',
            related_database_url: 'https://example.test/islamicart/#/database',
            artistic_introduction_url: 'https://www.museumwnf.org/',
          },
        },
      })
      expect(read('editions.json')).toEqual([
        {
          display: {
            about:
              'Read [the book](https://example.test/publications/#/book/12/en). See https://example.test/islamicart/#/partners.',
          },
          tour: 'https://travels.museumwnf.org/tourdetails.php?id=3',
        },
      ])
    } finally {
      rmSync(outputDir, { recursive: true, force: true })
    }
  })
})
