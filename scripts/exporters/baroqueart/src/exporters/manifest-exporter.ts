import type { ExportResult, ExportScope } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { itemShipped, textShipped } from '../../../shared/drafts.mjs'
import { isoLanguageSql } from '../../../shared/iso-codes.mjs'

interface LanguageNameRow {
  language_id: string
  name: string
}

interface ProjectNameRow {
  language_id: string
  title: string | null
}

interface ProjectRow {
  id: string
  site_url: string | null
  related_database_url: string | null
  artistic_introduction_url: string | null
}

interface ProjectTitleRow {
  project_id: string
  language_id: string
  title: string | null
}

/** One entry of `manifest.projects` — see `ManifestExporter.buildProjectsSection`. */
export interface ProjectEntry {
  name: Record<string, string>
  site_url: string | null
  related_database_url: string | null
  artistic_introduction_url: string | null
}

/**
 * `manifest.json` — what this package is and when it was made, and the one
 * thing a website reads before it mounts.
 *
 * `languages` lists every language in the database, as it always has. `site`
 * is what the website's `dataset.config.js` needs at boot: the languages the
 * site offers its interface in (its instance file's `languages`), in switcher
 * order, each with its native label; the languages its records are written
 * in (`record_languages`, which the Database search offers, as legacy's
 * search-language list did); and the name of the primary project per
 * language.
 */
export class ManifestExporter extends BaseExporter {
  getName(): string {
    return 'Manifest'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Writing manifest.json...')

    const langRows = await this.db.query<{ code: string }>(
      `SELECT ${isoLanguageSql('id')} AS code FROM languages WHERE ${isoLanguageSql('id')} IS NOT NULL ORDER BY id`
    )

    const manifest = {
      generatedAt: new Date().toISOString(),
      projectIds: this.context.projectIds,
      version: '1.0.0',
      // Keep in sync with scripts/exporters/docs/LICENSE.md.template, the
      // canonical text this quotes (viewer-core#79 reads manifest.rights).
      rights: {
        rights_holder: 'Museum Ohne Grenzen e.V. (Museum With No Frontiers)',
        terms_url: 'https://www.museumwnf.org/about/legal-notice',
        attribution: 'Content © Museum With No Frontiers, used under the MWNF legal notice.',
      },
      site: this.context.scope
        ? await this.minisite(this.context.scope)
        : {
            key: 'baroqueart',
            languages: await this.languageLabels(this.context.siteLanguages),
            record_languages: await this.recordLanguages(),
            names: await this.siteNames(),
          },
      languages: langRows.map(r => r.code),
      // Every project referenced by anything this package ships — for a
      // project-scoped exporter that is exactly the exported project(s)
      // themselves (items/partners/collections/timelines never reference a
      // project outside `this.projectIds`) (epic #1727 phase 2).
      projects: await this.buildProjectsSection(this.projectIds),
    }

    await this.writeJson('manifest.json', manifest)
    this.logger.success(`manifest.json (${manifest.site.languages.map(l => l.code).join(', ')})`)

    return { file: 'manifest.json', count: 1 }
  }

  /**
   * The languages `ids` (ISO 639-3) with their labels, as the switcher shows
   * them: the code and the language's own name for itself, the code in
   * capitals where the table has none; alphabetical by code. An id the
   * database doesn't have is dropped.
   */
  private async languageLabels(ids: string[]): Promise<{ code: string; label: string }[]> {
    if (ids.length === 0) return []
    const rows = await this.db.query<LanguageNameRow & { code: string }>(
      `SELECT l.id AS language_id, ${isoLanguageSql('l.id')} AS code, lt.name
       FROM languages l
       LEFT JOIN language_translations lt
         ON lt.language_id = l.id AND lt.display_language_id = l.id
       WHERE l.id IN (${this.placeholders(ids.length)}) AND ${isoLanguageSql('l.id')} IS NOT NULL`,
      ids
    )
    return rows
      .map(row => ({ code: row.code, label: row.name || row.code.toUpperCase() }))
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  }

  /**
   * The languages at least one exported item is translated in, as the
   * switcher shows them: the code and the language's own name for itself
   * (`language_translations` where the display language is the language), the
   * code in capitals where the table has none. Alphabetical by code, which is
   * the order these websites have always used.
   */
  private async recordLanguages(): Promise<{ code: string; label: string }[]> {
    const ph = this.placeholders(this.projectIds.length)
    const rows = await this.db.query<LanguageNameRow & { code: string }>(
      `SELECT DISTINCT l.id AS language_id, ${isoLanguageSql('l.id')} AS code, lt.name
       FROM item_translations it
       JOIN items i ON i.id = it.item_id
       JOIN languages l ON l.id = it.language_id
       LEFT JOIN language_translations lt
         ON lt.language_id = l.id AND lt.display_language_id = l.id
       WHERE i.project_id IN (${ph}) AND ${isoLanguageSql('l.id')} IS NOT NULL
         AND ${itemShipped('i')} AND ${textShipped('it')}`,
      this.projectIds
    )
    return rows
      .map(row => ({ code: row.code, label: row.name || row.code.toUpperCase() }))
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  }

  /**
   * A mini-site's `site`: its key, the languages it offers its interface in
   * (its instance file's `languages`), its name per language (its collection's
   * titles), the collection it is, its legacy address, and the site that
   * carried it on legacy, named.
   */
  private async minisite(scope: ExportScope): Promise<{
    key: string
    languages: { code: string; label: string }[]
    names: Record<string, string>
    root_collection_id: string
    parent: { key: string; names: Record<string, string> }
  }> {
    const rows = await this.db.query<LanguageNameRow & { code: string; title: string | null }>(
      `SELECT l.id AS language_id, ${isoLanguageSql('l.id')} AS code, lt.name, ct.title
       FROM collection_translations ct
       JOIN languages l ON l.id = ct.language_id
       LEFT JOIN language_translations lt
         ON lt.language_id = l.id AND lt.display_language_id = l.id
       WHERE ct.collection_id = ? AND ${isoLanguageSql('l.id')} IS NOT NULL
       ORDER BY ${isoLanguageSql('l.id')}`,
      [scope.rootCollectionId]
    )
    const titled = rows.filter(row => row.title?.trim())
    return {
      key: scope.key,
      languages: await this.languageLabels(this.context.siteLanguages),
      names: Object.fromEntries(titled.map(row => [row.code, row.title as string])),
      root_collection_id: scope.rootCollectionId,
      parent: { key: scope.parentKey, names: await this.siteNames() },
    }
  }

  /**
   * The name of the primary project per language, read from the collection
   * that represents the project: the one collection of the project's context
   * with no parent (`context.rootCollectionId`).
   */
  private async siteNames(): Promise<Record<string, string>> {
    const root = this.context.rootCollectionId
    if (!root) return {}
    const rows = await this.db.query<ProjectNameRow>(
      // Row order is unspecified; sorted so `site.names`' key order is
      // byte-identical across two exports of one database.
      `SELECT ${isoLanguageSql('l.id')} AS language_id, ct.title
       FROM collection_translations ct
       JOIN languages l ON l.id = ct.language_id
       WHERE ct.collection_id = ? AND ${isoLanguageSql('l.id')} IS NOT NULL
       ORDER BY ${isoLanguageSql('l.id')}`,
      [root]
    )
    const names: Record<string, string> = {}
    for (const row of rows) {
      if (row.title) names[row.language_id] = row.title
    }
    return names
  }

  /**
   * `manifest.projects` — one entry per referenced project UUID, keyed by
   * that UUID (epic #1727 phase 2). `name` comes from the translations of the
   * collection that represents the project — the one collection of the
   * project's context with no parent; `Project` itself carries no translations. The three URL columns come straight off
   * `projects` (nullable, populated at import time — epic #1727 phase 1,
   * #1753/#1756).
   */
  protected async buildProjectsSection(
    projectIds: string[]
  ): Promise<Record<string, ProjectEntry>> {
    if (projectIds.length === 0) return {}
    const ph = this.placeholders(projectIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const [projects, titles] = await Promise.all([
      this.db.query<ProjectRow>(
        // Row order is unspecified; sorted so `manifest.projects`' key order
        // is byte-identical across two exports of one database.
        `SELECT id, site_url, related_database_url, artistic_introduction_url
         FROM projects
         WHERE id IN (${ph})
         ORDER BY id`,
        projectIds
      ),
      this.db.query<ProjectTitleRow>(
        // Row order is unspecified; sorted so each project's `name` key order
        // is byte-identical across two exports of one database.
        `SELECT p.id AS project_id, ct.language_id, ct.title
         FROM projects p
         JOIN collections c ON c.context_id = p.context_id AND c.parent_id IS NULL
         JOIN collection_translations ct ON ct.collection_id = c.id
         WHERE p.id IN (${ph})
         ORDER BY p.id, ct.language_id`,
        projectIds
      ),
    ])

    const namesByProject = new Map<string, Record<string, string>>()
    for (const row of titles) {
      const code = langCodeMap.get(row.language_id)
      if (!code || !row.title) continue
      if (!namesByProject.has(row.project_id)) namesByProject.set(row.project_id, {})
      namesByProject.get(row.project_id)![code] = row.title
    }

    const result: Record<string, ProjectEntry> = {}
    for (const p of projects) {
      result[p.id] = {
        name: namesByProject.get(p.id) ?? {},
        site_url: p.site_url,
        related_database_url: p.related_database_url,
        artistic_introduction_url: p.artistic_introduction_url,
      }
    }
    return result
  }
}
