import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveScope } from '../../src/core/scope.js'
import {
  availableLanguages,
  bookViewOf,
  categoriesOf,
  defaultLanguage,
  displayText,
  editionsByYear,
  fold,
  searchValuesOf,
  tileOf,
  type PackageEdition,
  type PackagePublication,
} from '../../src/core/site-view.js'
import { CountryExporter } from '../../src/exporters/country-exporter.js'
import { ManifestExporter } from '../../src/exporters/manifest-exporter.js'
import { SiteViewExporter } from '../../src/exporters/site-view-exporter.js'
import { SITES, contextWith, fakeDb, scopeWith } from './support.js'

const book = (overrides: Partial<PackagePublication> = {}): PackagePublication => ({
  id: 'p1',
  category: 'exhibition-trail',
  country_id: 'jor',
  project_id: 'iam',
  language: 'en',
  cover: { url: 'book.jpg' },
  documents: [],
  edition_ids: [],
  tag_ids: [],
  languages: ['en'],
  ...overrides,
})

const edition = (overrides: Partial<PackageEdition> = {}): PackageEdition => ({
  id: 'e1',
  publication_id: 'p1',
  language: 'en',
  format: 'print',
  publisher: 'MWNF',
  isbn: '978-3-902782-00-0',
  binding: 'Paperback',
  publish_year: 2000,
  display_order: 1,
  page_count: 200,
  image_count: 100,
  plan_count: null,
  cover: { url: 'e1.jpg' },
  documents: [],
  texts: null,
  ...overrides,
})

describe('the site view rules', () => {
  const e1 = edition()
  const e2 = edition({ id: 'e2', publish_year: 2010, display_order: 2, binding: 'Hardcover', cover: null })
  const eFr = edition({ id: 'e-fr', language: 'fr', binding: 'Paperback', texts: { title: 'Les Omeyyades', author_credit: 'A. Auteur' } })
  const index = new Map([e1, e2, eFr].map(e => [e.id, e]))
  const p = book({ edition_ids: ['e1', 'e2', 'e-fr'] })

  it("lists a book's languages from its versions, else from its texts", () => {
    expect(availableLanguages(p, index)).toEqual(['en', 'fr'])
    expect(availableLanguages(book({ languages: ['ar', 'en'] }), index)).toEqual(['ar', 'en'])
  })

  it('opens a book in its main language where it has a version, else its first', () => {
    expect(defaultLanguage(p, index)).toBe('en')
    expect(defaultLanguage(book({ language: 'de', edition_ids: ['e-fr'] }), index)).toBe('fr')
  })

  it('invents no language for a book that has none', () => {
    expect(defaultLanguage(book({ language: null, languages: [], edition_ids: [] }), index)).toBeNull()
  })

  it("orders a language's versions by year, newest first", () => {
    expect(editionsByYear(p, index, 'en').map(e => e.id)).toEqual(['e2', 'e1'])
  })

  it("prints the version's counts as numbers, and what legacy wrote after one in its note (pass 11)", () => {
    const own = { title: 'T', subtitle: null, description: null, introduction: null, author_credit: null, photography_credit: null, coordination_credit: null, note: 'A DVD with 55,000 supplementary digital images' }
    expect(displayText({ title: 'T' }, edition({ image_count: 868, texts: own }))).toMatchObject({
      pages: 200,
      images: 868,
      plans: null,
      note: 'A DVD with 55,000 supplementary digital images',
    })
  })

  it("prints a version's own texts as written, nothing where it has none, under display names", () => {
    const own = { title: 'The Umayyads', subtitle: null, description: 'Own about', introduction: null, author_credit: null, photography_credit: null, coordination_credit: null, note: 'A note' }
    const text = displayText({ title: 'The Umayyads', description: 'About', author_credit: 'B', note: 'Book note' }, edition({ texts: own }))
    // '' where the book has a text the version has not (legacy printed the version's own row), null where neither has one.
    expect(text).toMatchObject({ title: 'The Umayyads', about: 'Own about', note: 'A note', authors: '', photographers: null, pages: 200, images: 100 })
    expect(displayText({ title: 'T', introduction: 'More', note: 'N' }, null)).toMatchObject({ title: 'T', more_about: 'More', note: 'N', pages: null })
  })

  it("prints the book's texts, its note included, for a version without texts of its own", () => {
    expect(displayText({ title: 'T', author_credit: 'B', note: 'Translation into Farsi' }, edition())).toMatchObject({
      title: 'T',
      authors: 'B',
      note: 'Translation into Farsi',
      pages: 200,
    })
  })

  it("draws a tile from the first version, the book's cover only with no version", () => {
    expect(tileOf(p, index, 'en', { title: 'The Umayyads', author_credit: 'B' })).toEqual({
      edition_id: 'e1',
      cover: 'e1.jpg',
      title: 'The Umayyads',
      subtitle: '',
      author: 'B',
      formats: 'Paperback, Hardcover',
    })
    expect(tileOf(p, index, 'fr').title).toBe('Les Omeyyades')
    expect(tileOf(book(), index, 'en', { title: 'T' })).toMatchObject({ edition_id: null, cover: 'book.jpg' })
  })

  it("gives a book's own texts and cover only where it has no version", () => {
    expect(bookViewOf(p, index, 'en', { title: 'The Umayyads' })).toBeNull()
    expect(bookViewOf(book(), index, 'ar', { title: 'T', author_credit: 'B' })).toEqual({
      cover: 'book.jpg',
      display: expect.objectContaining({ title: 'T', authors: 'B', pages: null }),
    })
  })

  it("lists a category's books by their country's English name, then in order", () => {
    const books = [book({ id: 'a', country_id: 'tur' }), book({ id: 'b', country_id: null }), book({ id: 'c', country_id: 'egy' }), book({ id: 'd', category: 'other' })]
    const names: Record<string, string> = { tur: 'Turkey', egy: 'Egypt', jor: 'Jordan' }
    const entries = categoriesOf(books, id => (id ? names[id]! : ''))
    // "new" is the site's own rule (U2): the package ships no such list.
    expect(entries.map(e => e.slug)).toEqual(['virtual-museum-books', 'travel-books', 'educational-books', 'other-books'])
    expect(entries.find(e => e.slug === 'travel-books')!.publication_ids).toEqual(['b', 'c', 'a'])
  })

  it("collects what the search matches, the versions' own texts included", () => {
    const values = searchValuesOf(p, index, [{ title: 'Él Título', author_credit: 'Ed. by A' }])
    expect(values.titles).toEqual(['el titulo', 'les omeyyades'])
    expect(values.authors).toEqual(['ed. by a', 'a. auteur'])
    expect(values.isbns).toEqual(['9783902782000'])
    expect(values.languages).toEqual(['en', 'fr'])
    expect(fold('Ça')).toBe('ca')
  })
})

describe('the site view exporter', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'publications-view-'))
    mkdirSync(join(outputDir, 'translations'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))
  const write = (file: string, data: unknown) => writeFileSync(join(outputDir, file), JSON.stringify(data))
  const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))

  it('adds tiles, categories, search options and display texts to the package', async () => {
    write('publications.json', [book({ edition_ids: ['e1'], tag_ids: ['s1'] })])
    write('editions.json', [edition({ documents: [{ kind: 'sample', url: 'sample.pdf' }] })])
    write('tags.json', [{ id: 's1', category: 'subject', description: 'Architecture', internal_name: 'architecture' }])
    write('languages.json', [{ code: 'en', names: { en: 'English' } }])
    write('manifest.json', { site: { key: 'publications' }, projects: { iam: { name: { en: 'Islamic Art in the Mediterranean' } } } })
    write('translations/publications.en.json', { p1: { title: 'The Umayyads', author_credit: 'B' } })
    write('translations/countries.en.json', { jor: { name: 'Jordan' } })

    await new SiteViewExporter(contextWith(fakeDb([]), outputDir, scopeWith())).export()

    const [p] = read('publications.json')
    expect(p).toMatchObject({
      category_slug: 'travel-books',
      available_languages: ['en'],
      default_language: 'en',
      edition_ids_by_language: { en: ['e1'] },
      tiles: { en: { edition_id: 'e1', cover: 'e1.jpg', title: 'The Umayyads', author: 'B', formats: 'Paperback' } },
      book_views: {},
      search: { titles: ['the umayyads'], subjects: ['s1'], country: 'jor' },
    })
    const [e] = read('editions.json')
    expect(e).toMatchObject({ sample_url: 'sample.pdf', credits_url: null, display: { title: 'The Umayyads', authors: 'B', pages: 200 } })
    expect(e).not.toHaveProperty('texts')
    expect(read('translations/publications.en.json').p1).toMatchObject({
      title: 'The Umayyads',
      country: 'Jordan',
      project: 'Islamic Art in the Mediterranean',
      display: { title: 'The Umayyads' },
    })
    const site = read('manifest.json').site
    expect(site.key).toBe('publications')
    expect(site.categories.find((c: { slug: string }) => c.slug === 'travel-books').publication_ids).toEqual(['p1'])
    expect(site.search_options).toMatchObject({
      language: [{ value: 'en', label: 'English' }],
      country: [{ value: 'jor', label: 'Jordan' }],
      subject: [{ value: 's1', label: 'Architecture' }],
      publisher: [{ value: 'MWNF', label: 'MWNF' }],
    })
    expect(site.language_names).toEqual({ en: 'English' })
  })
})

describe('pass 1: no legacy data', () => {
  let outputDir: string
  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), 'publications-pass1-'))
  })
  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))
  const read = (file: string) => JSON.parse(readFileSync(join(outputDir, file), 'utf-8'))

  it("gives each country its ISO code, not legacy's", async () => {
    const db = fakeDb([['FROM countries', [{ id: 'pse', internal_name: 'Palestine' }, { id: 'xxx', internal_name: 'Public domain' }]]])
    await new CountryExporter(contextWith(db, outputDir, scopeWith())).export()
    expect(read('countries.json')).toEqual([
      { id: 'pse', code: 'ps', internal_name: 'Palestine' },
      { id: 'xxx', code: null, internal_name: 'Public domain' },
    ])
  })

  it("names a project from its root collection, and the site from its instance file", async () => {
    let titleSql = ''
    const db = {
      query: async (sql: string) => {
        if (sql.includes('FROM projects p')) {
          titleSql = sql
          return [{ project_id: 'iam', language_id: 'eng', title: 'Islamic Art in the Mediterranean' }]
        }
        if (sql.includes('FROM projects')) return [{ id: 'iam', site_url: null, related_database_url: null, artistic_introduction_url: null }]
        if (sql.includes('FROM languages')) return [{ id: 'eng' }]
        return []
      },
    }
    const context = contextWith(db as never, outputDir, scopeWith({ projectIds: ['iam'] }))
    context.sites = SITES.map(site => (site.slug === 'publications' ? { ...site, name: 'MWNF Books' } : site))
    await new ManifestExporter(context).export()
    expect(titleSql).toContain('c.context_id = p.context_id AND c.parent_id IS NULL')
    expect(titleSql).not.toContain('backward_compatibility')
    const manifest = read('manifest.json')
    expect(manifest.projects.iam.name).toEqual({ en: 'Islamic Art in the Mediterranean' })
    expect(manifest.site.names).toEqual({ en: 'MWNF Books' })
  })

  it('links only the exhibition trails of the Travels tree', async () => {
    const db = fakeDb([
      ['WITH RECURSIVE', [{ id: 't1' }]],
      ['FROM publications', [{ id: 'p1', project_id: null }]],
      ['FROM publication_collection', [{ key: 'p1', value: 't1' }, { key: 'p1', value: 'g1' }]],
    ])
    const scope = await resolveScope(db, { trailsRootPurpose: 'travels-root' })
    expect(scope.trailsByPublication.get('p1')).toEqual(['t1'])
    expect(scope.trailIds).toEqual(['t1'])
  })
})
