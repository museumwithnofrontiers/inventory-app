import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import {
  buildDisplay,
  lines,
  NO_SETTINGS,
  type Collection,
  type Item,
  type Language,
  type Names,
  type SiteSettings,
  type Texts,
  withoutLegacyExtra,
} from '../core/display.js'
import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

/** The site's settings, from its instance file's `site_settings`; none when it has none. */
export function loadSiteSettings(
  file: string = resolve(process.cwd(), '..', 'instances', 'travels.json')
): SiteSettings {
  if (!existsSync(file)) return NO_SETTINGS
  const data = JSON.parse(readFileSync(file, 'utf-8')) as Record<string, unknown>
  const settings = (data['site_settings'] ?? {}) as Partial<SiteSettings>
  return {
    hidden_project_ids: [...(settings.hidden_project_ids ?? [])],
    theme_styles: { ...(settings.theme_styles ?? {}) },
    menu_hidden_country_ids: [...(settings.menu_hidden_country_ids ?? [])],
  }
}

interface CreditRow {
  collection_id: string
  contributor_id: string
  category: string
  language_id: string
  context_id: string
  name: string | null
  description: string | null
}

/**
 * The display stage: runs after every other exporter and adds to the files
 * they wrote what the website displays as it is (`core/display.ts`), so that
 * it holds no business knowledge. Additive: nothing already shipped changes.
 */
export class DisplayExporter extends BaseExporter {
  getName(): string {
    return 'Display'
  }

  private read<T>(file: string): T {
    return JSON.parse(readFileSync(resolve(this.context.outputDir, file), 'utf-8')) as T
  }

  private readOptional<T>(file: string, fallback: T): T {
    return existsSync(resolve(this.context.outputDir, file)) ? this.read<T>(file) : fallback
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Adding the display fields...')

    const manifest = this.read<
      Record<string, unknown> & {
        site: { languages: { code: string }[] }
        projects?: Record<string, { name?: Record<string, string> }>
      }
    >('manifest.json')
    const collections = this.read<(Collection & Record<string, unknown>)[]>('collections.json')
    const items = this.readOptional<Item[]>('items.json', [])
    const languages = this.readOptional<Language[]>('languages.json', [])
    const siteLanguages = manifest.site.languages.map(l => l.code)

    const texts: Texts = {}
    const countryNames: Names = {}
    for (const lang of new Set([...siteLanguages, 'en'])) {
      const t = this.readOptional<Record<string, Record<string, unknown>> | null>(
        `translations/collections.${lang}.json`,
        null
      )
      if (t) texts[lang] = t
      const c = this.readOptional<Record<string, { name?: string }> | null>(
        `translations/countries.${lang}.json`,
        null
      )
      if (c)
        countryNames[lang] = Object.fromEntries(
          Object.entries(c).map(([id, v]) => [id, v.name ?? ''])
        )
    }

    const projectNames: Record<string, Record<string, string>> = {}
    for (const [id, project] of Object.entries(manifest.projects ?? {}))
      projectNames[id] = project.name ?? {}
    const projectIds = Object.keys(projectNames)
    const projectSlugs: Record<string, string> = {}
    if (projectIds.length > 0) {
      const rows = await this.db.query<{ id: string; internal_name: string }>(
        `SELECT id, internal_name FROM projects WHERE id IN (${this.placeholders(projectIds.length)}) ORDER BY id`,
        projectIds
      )
      for (const row of rows) projectSlugs[row.id] = row.internal_name
    }

    // The Publications site's address, from its instance file.
    const publications = this.sites.find(site => site.slug === 'publications')
    const booksUrl = publications ? `${publications.origin}/` : null

    const display = buildDisplay({
      collections,
      items,
      languages,
      siteLanguages,
      texts,
      countryNames,
      projectNames,
      projectSlugs,
      credits: await this.loadCredits(collections.map(c => c.id)),
      settings: loadSiteSettings(),
      booksUrl,
    })

    const extended = collections.map(c => ({ ...c, ...(display.collections.get(c.id) ?? {}) }))
    await this.writeJson('collections.json', extended)
    for (const [lang, fields] of Object.entries(display.texts)) {
      const current = texts[lang] ?? {}
      const merged: Record<string, unknown> = {}
      for (const [id, text] of Object.entries(current))
        merged[id] = withoutLegacyExtra({ ...text, ...(fields[id] ?? {}) })
      await this.writeJson(`translations/collections.${lang}.json`, merged)
    }
    await this.writeJson('manifest.json', { ...manifest, travels: display.manifest })

    this.logger.success(
      `display fields (${display.manifest.themes.length} themes, ${display.collections.size} collections)`
    )
    return { file: 'collections.json', count: extended.length }
  }

  /**
   * Each collection's curators and photographers per language: every visible
   * Contributor of the category, in display order, one person a line; a
   * language's text from the site's context first, else any other context.
   */
  private async loadCredits(
    collectionIds: string[]
  ): Promise<Map<string, Record<string, { curators: string[]; photographers: string[] }>>> {
    const result = new Map<
      string,
      Record<string, { curators: string[]; photographers: string[] }>
    >()
    if (collectionIds.length === 0) return result
    const langCodeMap = await this.buildLangCodeMap()
    const siteContext = this.scope.travelsContextId
    const rows: CreditRow[] = []
    for (let start = 0; start < collectionIds.length; start += 500) {
      const ids = collectionIds.slice(start, start + 500)
      rows.push(
        ...(await this.db.query<CreditRow>(
          `SELECT c.collection_id, c.id AS contributor_id, c.category, t.language_id, t.context_id, t.name, t.description
           FROM contributors c
           JOIN contributor_translations t ON t.contributor_id = c.id
           WHERE c.collection_id IN (${this.placeholders(ids.length)})
             AND c.category IN ('curated_by', 'photo_by')
             AND c.visible = 1
           ORDER BY c.collection_id, c.display_order, c.id, t.language_id, t.context_id`,
          ids
        ))
      )
    }
    // contributor + language → the chosen text (the site's context wins).
    const chosen = new Map<string, CreditRow>()
    for (const row of rows) {
      const key = `${row.contributor_id}|${row.language_id}`
      const current = chosen.get(key)
      if (!current || (row.context_id === siteContext && current.context_id !== siteContext))
        chosen.set(key, row)
    }
    for (const row of rows) {
      if (chosen.get(`${row.contributor_id}|${row.language_id}`) !== row) continue
      const lang = langCodeMap.get(row.language_id)
      if (!lang) continue
      const byLang = result.get(row.collection_id) ?? {}
      const credits = (byLang[lang] ??= { curators: [], photographers: [] })
      const people = lines(row.name ?? row.description)
      if (row.category === 'curated_by') credits.curators.push(...people)
      else credits.photographers.push(...people)
      result.set(row.collection_id, byLang)
    }
    return result
  }
}
