import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { isoLanguageSql } from '../../../shared/iso-codes.mjs'
import { legacyPaths, type LegacyPaths } from '../core/legacy-paths.js'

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

/** One entry of `manifest.trail_projects` — see `ManifestExporter.buildTrailProjectsSection`. */
export interface TrailProjectEntry {
  name: Record<string, string>
}

interface TrailTitleRow {
  backward_compatibility: string
  language_id: string
  title: string | null
}

// An Exhibition Trails record's key names its project (`mwnf3_travels:monument:IAM:…`).
const TRAIL_PREFIX = 'mwnf3_travels:'

/**
 * `manifest.json` — what this package is and when it was made, and the one
 * thing a website reads before it mounts.
 *
 * `languages` lists every language in the database, as it always has. `site`
 * is what the website's `dataset.config.js` needs at boot: the languages
 * Explore's own texts are written in, in switcher order, each with its native
 * label, and the site's name per language. `kind` names the package's shape
 * (`scripts/exporters/docs/explore-data-package.md`).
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
      kind: 'explore',
      // Keep in sync with scripts/exporters/docs/LICENSE.md.template, the
      // canonical text this quotes (viewer-core#79 reads manifest.rights).
      rights: {
        rights_holder: 'Museum Ohne Grenzen e.V. (Museum With No Frontiers)',
        terms_url: 'https://www.museumwnf.org/about/legal-notice',
        attribution: 'Content © Museum With No Frontiers, used under the MWNF legal notice.',
      },
      site: {
        key: 'explore',
        languages: await this.siteLanguages(),
        names: await this.siteNames(),
      },
      languages: langRows.map(r => r.code),
      // Every project the shipped items belong to: Explore's monuments are
      // other databases' records, and a sheet names the project it comes from.
      projects: await this.buildProjectsSection(this.projectIds),
      // The Exhibition Trails' projects, by the code their records' keys
      // carry: those records belong to no project row of their own, and
      // legacy named each by its project, "In <project> Exhibition Trails".
      trail_projects: await this.buildTrailProjectsSection(),
      // Pass 1 (S14): legacy's address ids, per kind, to the collections that
      // ship, so the site resolves an old address without a legacy key.
      legacy_paths: await this.buildLegacyPaths(),
    }

    await this.writeJson('manifest.json', manifest)
    this.logger.success(`manifest.json (${manifest.site.languages.map(l => l.code).join(', ')})`)

    return { file: 'manifest.json', count: 1 }
  }

  /**
   * The languages Explore's own texts are written in: those of the shipped
   * collections' translations, as the switcher shows them — the code and the
   * language's own name for itself (`language_translations` where the display
   * language is the language), the code in capitals where the table has none.
   * Alphabetical by code. A monument's source record may carry more languages;
   * the site's own are Explore's.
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
      [...ids, this.scope.exploreContextId]
    )
    return rows
      .map(row => ({ code: row.code, label: row.name || row.code.toUpperCase() }))
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  }

  /**
   * `manifest.legacy_paths`: per legacy kind (`thematiccycle`, `country`,
   * `region`, `location`, `itinerary`), each shipped collection's legacy id
   * to its id (core/legacy-paths.ts). Frozen at cutover: a collection made in
   * the panel has no legacy address, and needs none.
   */
  private async buildLegacyPaths(): Promise<LegacyPaths> {
    const ids = this.scope.collectionIds
    if (ids.length === 0) return legacyPaths([])
    const rows = await this.db.query<{ id: string; backward_compatibility: string | null }>(
      `SELECT id, backward_compatibility FROM collections
       WHERE id IN (${this.placeholders(ids.length)}) ORDER BY id`,
      ids
    )
    return legacyPaths(rows)
  }

  /** The site's name per language: the Explore root's title. */
  private async siteNames(): Promise<Record<string, string>> {
    const rows = await this.db.query<ProjectNameRow>(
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
      if (row.title) names[row.language_id] = row.title
    }
    return names
  }

  /**
   * `manifest.projects` — one entry per referenced project UUID, keyed by
   * that UUID (epic #1727 phase 2). `name` comes from the sibling Collection's
   * translations, joined by matching `backward_compatibility` — `Project`
   * itself carries no translations. The three URL columns come straight off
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
        `SELECT id, backward_compatibility, site_url, related_database_url, artistic_introduction_url
         FROM projects
         WHERE id IN (${ph})
         ORDER BY id`,
        projectIds
      ),
      this.db.query<ProjectTitleRow>(
        // Row order is unspecified; sorted so each project's `name` key order
        // is byte-identical across two exports of one database.
        // A project's name is its own translation (`project_translations`).
        `SELECT pt.project_id, pt.language_id, pt.name AS title
         FROM project_translations pt
         WHERE pt.project_id IN (${ph})
         ORDER BY pt.project_id, pt.language_id`,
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

  /**
   * `manifest.trail_projects` — one entry per project code among the shipped
   * Exhibition Trails records (`mwnf3_travels:monument:<code>:…`), its name
   * per language: legacy read it from `mwnf3.projectnames`, which the
   * importer keeps as the translations of the collection named like the
   * project (`mwnf3:projects:<code>`), with or without a project row.
   */
  protected async buildTrailProjectsSection(): Promise<Record<string, TrailProjectEntry>> {
    const ids = this.scope.itemIds
    if (ids.length === 0) return {}
    const keys = await this.db.query<{ backward_compatibility: string }>(
      `SELECT DISTINCT backward_compatibility FROM items
       WHERE id IN (${this.placeholders(ids.length)}) AND backward_compatibility LIKE ?`,
      [...ids, `${TRAIL_PREFIX}%`]
    )
    const codes = [...new Set(keys.map(row => row.backward_compatibility.split(':')[2]).filter(Boolean))].sort()
    if (codes.length === 0) return {}

    const langCodeMap = await this.buildLangCodeMap()
    const titles = await this.db.query<TrailTitleRow>(
      // Row order is unspecified; sorted so the section's key order is
      // byte-identical across two exports of one database.
      // The collection, not the project: some Travels projects (GPA) have
      // their collection and its names but no project row.
      `SELECT c.backward_compatibility, ct.language_id, ct.title
       FROM collections c
       JOIN collection_translations ct ON ct.collection_id = c.id
       WHERE c.backward_compatibility IN (${this.placeholders(codes.length)})
       ORDER BY c.backward_compatibility, ct.language_id`,
      codes.map(code => `mwnf3:projects:${code}`)
    )
    const result: Record<string, TrailProjectEntry> = {}
    for (const code of codes) result[code] = { name: {} }
    for (const row of titles) {
      const code = row.backward_compatibility.split(':')[2]
      const lang = langCodeMap.get(row.language_id)
      if (!code || !lang || !row.title || !result[code]) continue
      result[code].name[lang] = row.title
    }
    return result
  }
}
