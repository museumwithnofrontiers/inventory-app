import { siteOf } from '../../../shared/sites.mjs'
import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { isoLanguageSql } from '../../../shared/iso-codes.mjs'

const SITE_KEY = 'travels'

interface LanguageNameRow {
  language_id: string
  name: string
}

interface ProjectRow {
  id: string
  backward_compatibility: string | null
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
  /** The slug of the project's home site (`loadHomeSites`); null where no site is home to it. */
  home_site: string | null
}

/**
 * `manifest.json` — what this package is and when it was made, and the one
 * thing a website reads before it mounts.
 *
 * `languages` lists every language in the database, as every package does.
 * `site` is what the website needs at boot: the languages of the Travels
 * tree's texts, in switcher order, each with its native label, the site's
 * name per language (the Travels root's title), and its address (`origin`,
 * from its instance file), without which viewer-core keeps legacy's links
 * (#2482). `kind` names the package's shape
 * (`scripts/exporters/docs/travels-data-package.md`).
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
      projectKeys: this.context.projectKeys,
      projectIds: this.context.projectIds,
      version: '1.0.0',
      kind: 'travels',
      // Keep in sync with scripts/exporters/docs/LICENSE.md.template, the
      // canonical text this quotes (viewer-core#79 reads manifest.rights).
      rights: {
        rights_holder: 'Museum Ohne Grenzen e.V. (Museum With No Frontiers)',
        terms_url: 'https://www.museumwnf.org/about/legal-notice',
        attribution: 'Content © Museum With No Frontiers, used under the MWNF legal notice.',
      },
      site: {
        key: SITE_KEY,
        languages: await this.siteLanguages(),
        names: await this.siteNames(),
        origin: siteOf(SITE_KEY, this.sites).origin,
      },
      languages: langRows.map(r => r.code),
      // The projects of the site's monuments (IAM, GPA): a sheet names the
      // project its record belongs to.
      projects: await this.buildProjectsSection(this.projectIds),
    }

    await this.writeJson('manifest.json', manifest)
    this.logger.success(`manifest.json (${manifest.site.languages.map(l => l.code).join(', ')})`)

    return { file: 'manifest.json', count: 1 }
  }

  /**
   * The languages the Travels tree's texts are written in: those of the
   * shipped collections' translations in the Travels context, with the
   * language's own name for itself (`language_translations` where the display
   * language is the language), the code in capitals where the table has
   * none. Alphabetical by code.
   */
  private async siteLanguages(): Promise<{ code: string; label: string }[]> {
    const ids = this.scope.collectionIds
    if (ids.length === 0) return []
    const rows = await this.db.query<LanguageNameRow & { code: string }>(
      `SELECT DISTINCT l.id AS language_id, ${isoLanguageSql('l.id')} AS code, lt.name
       FROM collection_translations ct
       JOIN languages l ON l.id = ct.language_id
       LEFT JOIN language_translations lt
         ON lt.language_id = l.id AND lt.display_language_id = l.id
       WHERE ct.collection_id IN (${this.placeholders(ids.length)})
         AND ct.context_id = ?
         AND ${isoLanguageSql('l.id')} IS NOT NULL`,
      [...ids, this.scope.travelsContextId]
    )
    return rows
      .map(row => ({ code: row.code, label: row.name || row.code.toUpperCase() }))
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  }

  /** The site's name per language: the Travels root's title. */
  private async siteNames(): Promise<Record<string, string>> {
    const rows = await this.db.query<{ language_id: string; title: string | null }>(
      // Row order is unspecified; sorted so `site.names`' key order is
      // byte-identical across two exports of one database.
      `SELECT ${isoLanguageSql('l.id')} AS language_id, ct.title
       FROM collection_translations ct
       JOIN languages l ON l.id = ct.language_id
       WHERE ct.collection_id = ? AND ${isoLanguageSql('l.id')} IS NOT NULL
       ORDER BY ${isoLanguageSql('l.id')}`,
      [this.scope.rootId]
    )
    const names: Record<string, string> = {}
    for (const row of rows) {
      if (row.title && names[row.language_id] === undefined) names[row.language_id] = row.title
    }
    return names
  }

  /**
   * `manifest.projects` — one entry per item project UUID, keyed by
   * that UUID, as in every package (epic #1727 phase 2). `name` comes from the
   * sibling Collection's translations, joined by matching
   * `backward_compatibility` — `Project` itself carries no translations.
   */
  protected async buildProjectsSection(projectIds: string[]): Promise<Record<string, ProjectEntry>> {
    if (projectIds.length === 0) return {}
    const ph = this.placeholders(projectIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const [projects, titles] = await Promise.all([
      this.db.query<ProjectRow>(
        // Row order is unspecified; sorted so `manifest.projects`' key order
        // is byte-identical across two exports of one database.
        `SELECT id, backward_compatibility, site_url, related_database_url, artistic_introduction_url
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
         JOIN collections c ON c.backward_compatibility = p.backward_compatibility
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

    const homes = this.context.homeSites ?? new Map<string, string>()
    const result: Record<string, ProjectEntry> = {}
    for (const p of projects) {
      result[p.id] = {
        name: namesByProject.get(p.id) ?? {},
        site_url: p.site_url,
        related_database_url: p.related_database_url,
        artistic_introduction_url: p.artistic_introduction_url,
        home_site: homes.get(p.id) ?? null,
      }
    }
    return result
  }
}
