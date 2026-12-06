import { existsSync, readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'
import type { ExportResult } from '../core/types.js'
import {
  availableLanguages,
  bookViewOf,
  categoriesOf,
  categorySlugOf,
  defaultLanguage,
  displayText,
  documentUrls,
  editionsByYear,
  searchOptionsOf,
  searchValuesOf,
  tileOf,
  type BookText,
  type BookView,
  type PackageEdition,
  type PackagePublication,
  type Tile,
} from '../core/site-view.js'
import { BaseExporter } from './base-exporter.js'

interface LanguageRecord {
  code: string | null
  names: Record<string, string>
}

interface TagRecord {
  id: string
  category: string | null
  description: string | null
  internal_name: string
}

interface Manifest {
  site: Record<string, unknown>
  projects?: Record<string, { name?: Record<string, string> }>
  [key: string]: unknown
}

/**
 * The site's view of the package, added to the files the other exporters
 * wrote (`core/site-view.ts`), so the Books site displays it as it is:
 *
 * - publications.json: each book's `category_slug`, `available_languages`,
 *   `default_language`, `edition_ids_by_language` (newest year first), its
 *   `tiles` per language, its `book_views` (what its page shows in a
 *   language where it has no version) and its `search` values;
 * - editions.json: each version's `display` texts and its `sample_url` and
 *   `credits_url`, in place of the version's raw `texts`;
 * - translations/publications.<lang>.json: every book's `country` and
 *   `project` names in that language where they exist (none is filled from
 *   another language), and the `display` texts of a book that has texts there;
 * - manifest.json: `site.categories` with their books in order,
 *   `site.search_options` and `site.language_names`.
 *
 * It runs after those exporters and reads only what they wrote.
 */
export class SiteViewExporter extends BaseExporter {
  getName(): string {
    return 'Site view'
  }

  private readJson<T>(file: string): T {
    return JSON.parse(readFileSync(resolve(this.context.outputDir, file), 'utf-8')) as T
  }

  private translationCodes(entity: string): string[] {
    const dir = resolve(this.context.outputDir, 'translations')
    if (!existsSync(dir)) return []
    const pattern = new RegExp(`^${entity}\\.([a-z]{2,3})\\.json$`)
    return readdirSync(dir)
      .map(name => pattern.exec(name)?.[1])
      .filter((code): code is string => !!code)
      .sort()
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Adding the site view...')
    const publications = this.readJson<PackagePublication[]>('publications.json')
    const editions = this.readJson<PackageEdition[]>('editions.json')
    const tags = this.readJson<TagRecord[]>('tags.json')
    const languages = this.readJson<LanguageRecord[]>('languages.json')
    const manifest = this.readJson<Manifest>('manifest.json')
    const editionById = new Map(editions.map(edition => [edition.id, edition]))

    const textCodes = this.translationCodes('publications')
    const bookTexts = new Map<string, Record<string, BookText & Record<string, unknown>>>(
      textCodes.map(code => [code, this.readJson(`translations/publications.${code}.json`)])
    )
    const countryNames = new Map<string, Record<string, { name?: string }>>(
      this.translationCodes('countries').map(code => [code, this.readJson(`translations/countries.${code}.json`)])
    )
    const bookText = (id: string, code: string): BookText => bookTexts.get(code)?.[id] ?? {}
    // Names as they exist in the language asked for, '' where there is none:
    // no name is filled from another language (the site falls back at runtime).
    const countryName = (id: string | null, code: string): string =>
      !id ? '' : (countryNames.get(code)?.[id]?.name ?? '')
    const projectName = (id: string | null, code: string): string => {
      const names = id ? manifest.projects?.[id]?.name : undefined
      return names?.[code] ?? ''
    }
    const languageName = (code: string, inLanguage: string = code): string => {
      const entry = languages.find(row => row.code === code)
      return entry?.names?.[inLanguage] ?? ''
    }

    // publications.json
    const outPublications = publications.map(publication => {
      const available = availableLanguages(publication, editionById)
      const byLanguage: Record<string, string[]> = {}
      const tiles: Record<string, Tile> = {}
      const bookViews: Record<string, BookView> = {}
      for (const code of available) {
        byLanguage[code] = editionsByYear(publication, editionById, code).map(edition => edition.id)
        tiles[code] = tileOf(publication, editionById, code, bookText(publication.id, code))
        const view = bookViewOf(publication, editionById, code, bookText(publication.id, code))
        if (view) bookViews[code] = view
      }
      return {
        ...publication,
        category_slug: categorySlugOf(publication),
        available_languages: available,
        default_language: defaultLanguage(publication, editionById),
        edition_ids_by_language: byLanguage,
        tiles,
        book_views: bookViews,
        search: searchValuesOf(
          publication,
          editionById,
          (publication.languages ?? []).map(code => bookText(publication.id, code))
        ),
      }
    })
    await this.writeJson('publications.json', outPublications)

    // editions.json
    const outEditions = editions.map(full => {
      const { texts: _texts, counts_as_written: _counts, ...edition } = full
      return {
        ...edition,
        display: displayText(full.language ? bookText(full.publication_id, full.language) : {}, full),
        ...documentUrls(full),
      }
    })
    await this.writeJson('editions.json', outEditions)

    // translations/publications.<lang>.json
    for (const code of textCodes) {
      const texts = bookTexts.get(code) ?? {}
      const out: Record<string, unknown> = {}
      for (const publication of publications) {
        const own = texts[publication.id]
        const country = countryName(publication.country_id, code)
        const project = projectName(publication.project_id, code)
        out[publication.id] = {
          ...(own ?? {}),
          ...(country ? { country } : {}),
          ...(project ? { project } : {}),
          ...(own ? { display: displayText(own, null) } : {}),
        }
      }
      await this.writeJson(`translations/publications.${code}.json`, out)
    }

    // manifest.json
    const usedLanguages = [
      ...new Set([
        ...outPublications.flatMap(p => p.available_languages),
        ...editions.map(e => e.language).filter((c): c is string => !!c),
      ]),
    ].sort()
    manifest.site = {
      ...manifest.site,
      categories: categoriesOf(publications, id => countryName(id, 'en')),
      search_options: searchOptionsOf(publications, editions, tags, {
        language: code => languageName(code, 'en'),
        country: id => countryName(id, 'en'),
      }),
      // A language's own name where the inventory has it; none is invented.
      language_names: Object.fromEntries(
        usedLanguages.map(code => [code, languageName(code)] as const).filter(([, name]) => name !== '')
      ),
    }
    await this.writeJson('manifest.json', manifest)

    this.logger.success(`site view (${outPublications.length} publications, ${outEditions.length} editions)`)
    return { file: 'publications.json', count: outPublications.length }
  }
}
