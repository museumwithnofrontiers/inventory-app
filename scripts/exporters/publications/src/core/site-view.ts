/**
 * What the Books site shows, worked out from the package's own records so the
 * site only displays it (pass 1 of the legacy-free work). Each rule here was
 * the website's (`museumwithnofrontiers/publications`, `src/rules.js` and
 * `src/composables/publications.js` at e2d3a8a); the package now carries its
 * result instead:
 *
 * - a book's languages, the language it opens in and its versions per
 *   language, newest year first;
 * - a version's texts, its own first and the book's otherwise, under display
 *   names (no legacy key reaches the site);
 * - a tile per book and language: cover, title, subtitle, author, formats;
 * - the categories, their order and their books;
 * - the search: the choices of its selects and each book's searchable values.
 *
 * Every function is pure: it reads package records and returns package
 * records.
 */

export interface PackageImage {
  url: string
  [key: string]: unknown
}

export interface PackageDocument {
  kind: string
  url: string
  [key: string]: unknown
}

export interface PackagePublication {
  id: string
  category: string
  country_id: string | null
  project_id: string | null
  language: string | null
  cover: PackageImage | null
  documents: PackageDocument[]
  edition_ids: string[]
  tag_ids: string[]
  languages: string[]
  [key: string]: unknown
}

export interface PackageEdition {
  id: string
  publication_id: string
  language: string | null
  format: string
  publisher: string | null
  isbn: string | null
  binding: string | null
  publish_year: number | null
  display_order: number | null
  page_count: number | null
  image_count: number | null
  plan_count: number | null
  cover: PackageImage | null
  documents: PackageDocument[]
  texts: Record<string, unknown> | null
  counts_as_written?: Record<string, string> | null
  [key: string]: unknown
}

/** A book's texts in one language, as `translations/publications.<lang>.json` holds them. */
export interface BookText {
  title?: string
  subtitle?: string
  description?: string
  introduction?: string
  author_credit?: string
  photography_credit?: string
  coordination_credit?: string
  note?: string
}

/** What a page prints of a version, or of a book with no version in a language. */
export interface DisplayText {
  title: string | null
  subtitle: string | null
  about: string | null
  more_about: string | null
  note: string | null
  authors: string | null
  photographers: string | null
  editors: string | null
  pages: string | number | null
  images: string | number | null
  plans: string | number | null
}

export interface Tile {
  /** The version the tile shows; null for a book with no version in the language. */
  edition_id: string | null
  cover: string | null
  title: string
  subtitle: string
  author: string
  formats: string
}

/** What a book's page shows in a language where the book has no version: its own texts and cover. */
export interface BookView {
  cover: string | null
  display: DisplayText
}

export interface CategoryEntry {
  slug: string
  /** The package's category value. */
  category: string
  publication_ids: string[]
}

export interface SearchValues {
  titles: string[]
  authors: string[]
  isbns: string[]
  languages: string[]
  formats: string[]
  publishers: string[]
  country: string | null
  subjects: string[]
}

export interface SearchOption {
  value: string
  label: string
}

/**
 * The site's category lists, in its menu's order, under the addresses legacy
 * gave them. Legacy's "NEW" list is not here: which books are new is the
 * site's own rule, from the versions' `publish_year` (U2, 2026-12-05).
 */
export const CATEGORY_SLUGS: readonly { slug: string; category: string }[] = Object.freeze([
  { slug: 'virtual-museum-books', category: 'virtual-museum' },
  { slug: 'travel-books', category: 'exhibition-trail' },
  { slug: 'educational-books', category: 'educational' },
  { slug: 'other-books', category: 'other' },
])

/** The formats the search offers, in its order, with the site's text key for each. */
export const FORMAT_KEYS: readonly { value: string; key: string }[] = Object.freeze([
  { value: 'print', key: 'print' },
  { value: 'print-on-demand', key: 'printOnDemand' },
  { value: 'ebook', key: 'ebook' },
])

const byOrder = (a: PackageEdition, b: PackageEdition) =>
  (a.display_order ?? Infinity) - (b.display_order ?? Infinity)

/** A book's versions, in their order; in one language when `language` is given. */
export function editionsOf(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>,
  language: string | null = null
): PackageEdition[] {
  const out: PackageEdition[] = []
  for (const id of publication.edition_ids ?? []) {
    const edition = editionById.get(id)
    if (edition && (!language || edition.language === language)) out.push(edition)
  }
  return out.sort(byOrder)
}

/** A book's versions in one language as its page lists them: newest year first, then in their order. */
export function editionsByYear(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>,
  language: string
): PackageEdition[] {
  const year = (edition: PackageEdition) => Number(edition.publish_year) || 0
  return editionsOf(publication, editionById, language).sort((a, b) => year(b) - year(a) || byOrder(a, b))
}

/** The languages a book has a version in, sorted; a book with no version offers the languages of its texts. */
export function availableLanguages(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>
): string[] {
  const fromEditions = new Set(
    editionsOf(publication, editionById)
      .map(edition => edition.language)
      .filter((code): code is string => !!code)
  )
  const list = fromEditions.size ? [...fromEditions] : [...(publication.languages ?? [])]
  return list.sort()
}

/**
 * The language a book opens in: its main language where it is available,
 * else its first, else its main language; null for a book with none (the
 * site then opens it in its own default language).
 */
export function defaultLanguage(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>
): string | null {
  const languages = availableLanguages(publication, editionById)
  if (publication.language && languages.includes(publication.language)) return publication.language
  return languages[0] ?? publication.language ?? null
}

/**
 * One text of a version's page. A version with texts of its own (M6) prints
 * them as written, and nothing where it has none: '' where its book has a
 * text there, as legacy printed the version's own row. A version without
 * texts of its own, and a book with no version, print the book's.
 */
const textOf = (own: Record<string, unknown> | null, key: keyof BookText, bookText: BookText): string | null => {
  const book = bookText[key] ?? null
  if (!own) return book
  const value = own[key]
  if (value !== undefined && value !== null) return value as string
  return book === null ? null : ''
}

/**
 * A version's texts: its own where it has them, the book's in that language
 * otherwise. With no version, the book's texts alone. The counts are the
 * version's: a count legacy wrote as more than a number as written.
 */
export function displayText(bookText: BookText = {}, edition: PackageEdition | null = null): DisplayText {
  const own = (edition?.texts ?? null) as Record<string, unknown> | null
  const written = edition?.counts_as_written ?? null
  return {
    title: textOf(own, 'title', bookText),
    subtitle: textOf(own, 'subtitle', bookText),
    about: textOf(own, 'description', bookText),
    more_about: textOf(own, 'introduction', bookText),
    note: textOf(own, 'note', bookText),
    authors: textOf(own, 'author_credit', bookText),
    photographers: textOf(own, 'photography_credit', bookText),
    editors: textOf(own, 'coordination_credit', bookText),
    pages: written?.['count_pages'] ?? edition?.page_count ?? null,
    images: written?.['count_images'] ?? edition?.image_count ?? null,
    plans: written?.['count_plans'] ?? edition?.plan_count ?? null,
  }
}

/** A version's sample and credits PDFs. */
export function documentUrls(edition: PackageEdition): { sample_url: string | null; credits_url: string | null } {
  const docs = edition.documents ?? []
  return {
    sample_url: docs.find(doc => doc?.kind === 'sample')?.url ?? null,
    credits_url: docs.find(doc => doc?.kind === 'credits')?.url ?? null,
  }
}

/** The formats a tile lists: the versions' bindings, once each. */
export function formatsOf(editions: PackageEdition[]): string[] {
  const out: string[] = []
  for (const edition of editions) {
    const value = String(edition.binding ?? '').trim()
    if (value && !out.includes(value)) out.push(value)
  }
  return out
}

/**
 * A book's tile in one language: the first version's cover and texts
 * ("Image Coming Soon" without a cover), the book's texts where the version
 * has none, the book's own cover only when it has no version in the language.
 */
export function tileOf(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>,
  language: string,
  bookText: BookText = {}
): Tile {
  const versions = editionsOf(publication, editionById, language)
  const own = (versions[0]?.texts ?? {}) as Record<string, unknown>
  const cover = versions.length ? versions[0]!.cover : publication.cover
  const str = (key: string) => (typeof own[key] === 'string' ? (own[key] as string) : '')
  return {
    edition_id: versions[0]?.id ?? null,
    cover: cover?.url ?? null,
    title: str('title') || bookText.title || '',
    subtitle: str('subtitle') || bookText.subtitle || '',
    author: str('author_credit') || bookText.author_credit || '',
    formats: formatsOf(versions).join(', '),
  }
}

/**
 * The page of a book in a language where it has no version: the book's own
 * texts there and its own cover. Null where it has a version: the page
 * then shows that version's `display` and cover.
 */
export function bookViewOf(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>,
  language: string,
  bookText: BookText = {}
): BookView | null {
  if (editionsOf(publication, editionById, language).length > 0) return null
  return { cover: publication.cover?.url ?? null, display: displayText(bookText, null) }
}

/**
 * The site's categories with their books: by the country's English name (a
 * book with no country first), then in the package's order, as legacy's book
 * API listed them.
 */
export function categoriesOf(
  publications: PackagePublication[],
  countryNameEn: (id: string | null) => string
): CategoryEntry[] {
  return CATEGORY_SLUGS.map(entry => ({
    slug: entry.slug,
    category: entry.category,
    publication_ids: publications
      .map((publication, order) => ({ publication, order, key: countryNameEn(publication.country_id) }))
      .filter(row => row.publication.category === entry.category)
      .sort((a, b) => a.key.localeCompare(b.key) || a.order - b.order)
      .map(row => row.publication.id),
  }))
}

/** The address of a book's category, or null. */
export function categorySlugOf(publication: PackagePublication): string | null {
  return CATEGORY_SLUGS.find(entry => entry.category === publication.category)?.slug ?? null
}

/** Folded for matching: lower case, without accents. The site folds what a visitor types the same way. */
export const fold = (value: unknown): string =>
  String(value ?? '')
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** An ISBN's digits (and X), for matching. */
export const isbnDigits = (value: unknown): string =>
  String(value ?? '')
    .replace(/[^0-9xX]/g, '')
    .toLowerCase()

const unique = (values: string[]) => [...new Set(values.filter(v => v !== ''))]

/**
 * What the search matches a book on: titles and subtitles, and author lines,
 * of its texts in every language and of its versions' own texts, folded; its
 * versions' ISBNs, languages, formats and publishers; its country and tags.
 */
export function searchValuesOf(
  publication: PackagePublication,
  editionById: ReadonlyMap<string, PackageEdition>,
  texts: BookText[]
): SearchValues {
  const editions = editionsOf(publication, editionById)
  const versionTexts = editions.map(edition => (edition.texts ?? {}) as Record<string, unknown>)
  return {
    titles: unique([
      ...texts.flatMap(text => [fold(text.title), fold(text.subtitle)]),
      ...versionTexts.flatMap(text => [fold(text['title']), fold(text['subtitle'])]),
    ]),
    authors: unique([...texts.map(text => fold(text.author_credit)), ...versionTexts.map(text => fold(text['author_credit']))]),
    isbns: unique(editions.map(edition => isbnDigits(edition.isbn))),
    languages: unique(editions.map(edition => edition.language ?? '')),
    formats: unique(editions.map(edition => edition.format ?? '')),
    publishers: unique(editions.map(edition => edition.publisher ?? '')),
    country: publication.country_id,
    subjects: [...(publication.tag_ids ?? [])],
  }
}

const alphabetical = (rows: SearchOption[]) => rows.sort((a, b) => a.label.localeCompare(b.label))

/** The choices of the search's selects, each sorted by its English label. */
export function searchOptionsOf(
  publications: PackagePublication[],
  editions: PackageEdition[],
  tags: { id: string; category: string | null; description: string | null; internal_name: string }[],
  labels: { language: (code: string) => string; country: (id: string) => string }
): {
  language: SearchOption[]
  country: SearchOption[]
  subject: SearchOption[]
  type: { value: string; key: string }[]
  publisher: SearchOption[]
} {
  const distinct = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))]
  return {
    language: alphabetical(distinct(editions.map(e => e.language)).map(code => ({ value: code, label: labels.language(code) }))),
    country: alphabetical(distinct(publications.map(p => p.country_id)).map(id => ({ value: id, label: labels.country(id) }))),
    subject: alphabetical(
      tags.filter(tag => tag.category === 'subject').map(tag => ({ value: tag.id, label: tag.description ?? tag.internal_name }))
    ),
    type: FORMAT_KEYS.map(format => ({ ...format })),
    publisher: alphabetical(distinct(editions.map(e => e.publisher)).map(name => ({ value: name, label: name }))),
  }
}
