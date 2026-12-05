import type { ExportResult, ExportScope } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { itemShipped, textShipped } from '../../../shared/drafts.mjs'
import { isoLanguageSql } from '../../../shared/iso-codes.mjs'

/**
 * The language codes every page of a mini-site has a title in. A collection
 * with no title in any language is not a page: legacy listed only titled
 * themes and subthemes. Exported for unit tests.
 */
export function minisiteLanguages(
  titled: { collection_id: string; code: string }[],
  collectionIds: string[]
): string[] {
  const codes = [...new Set(titled.map(row => row.code))].sort()
  const pages = collectionIds.filter(id => titled.some(row => row.collection_id === id))
  return codes.filter(code =>
    pages.every(id => titled.some(row => row.collection_id === id && row.code === code))
  )
}

/** The main site's trees: the product's name for each, and the purpose of its root collection. */
const SECTION_PURPOSES: readonly (readonly [string, string])[] = [
  ['exhibitions', 'exhibitions-root'],
  ['historical_profiles', 'historical-profiles-root'],
  ['historical_background', 'historical-background-root'],
  ['topics', 'topics-root'],
]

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
 * exported items actually carry a translation in, in switcher order, each
 * with its native label, and the name of the primary project per language.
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
            key: 'sharinghistory',
            languages: await this.siteLanguages(),
            names: await this.siteNames(),
          },
      // The main site's trees, by the product's own names (N7, pass 6).
      ...(this.context.scope ? {} : { sections: await this.sections() }),
      languages: langRows.map(r => r.code),
      // Every project referenced by anything this package ships — for a
      // project-scoped exporter that is exactly the exported project(s)
      // themselves (items/partners/collections/timelines never reference a
      // project outside `this.projectIds`). Additive: `projectKeys`/
      // `projectIds` above stay untouched (epic #1727 phase 2).
      projects: await this.buildProjectsSection(this.projectIds),
    }

    await this.writeJson('manifest.json', manifest)
    this.logger.success(`manifest.json (${manifest.site.languages.map(l => l.code).join(', ')})`)

    return { file: 'manifest.json', count: 1 }
  }

  /**
   * The languages at least one exported item is translated in, as the
   * switcher shows them: the code and the language's own name for itself
   * (`language_translations` where the display language is the language), the
   * code in capitals where the table has none. Alphabetical by code, which is
   * the order these websites have always used.
   */
  private async siteLanguages(): Promise<{ code: string; label: string }[]> {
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
   * The roots of the trees the main site shows, under the product's own
   * names, so that the site finds them by id and never by the inventory's
   * `purpose` codes (N7, pass 6): the collection of each purpose in the
   * project's context. A tree the project has none of is left out.
   */
  private async sections(): Promise<Record<string, string>> {
    if (this.projectIds.length === 0) return {}
    const ph = this.placeholders(this.projectIds.length)
    const rows = await this.db.query<{ id: string; purpose: string }>(
      `SELECT c.id, c.purpose
       FROM collections c
       JOIN projects p ON p.context_id = c.context_id
       WHERE p.id IN (${ph}) AND c.purpose IN (${this.placeholders(SECTION_PURPOSES.length)})
       ORDER BY c.purpose, c.id`,
      [...this.projectIds, ...SECTION_PURPOSES.map(([, purpose]) => purpose)]
    )
    const out: Record<string, string> = {}
    for (const [name, purpose] of SECTION_PURPOSES) {
      const row = rows.find(r => r.purpose === purpose)
      if (row) out[name] = row.id
    }
    return out
  }

  /**
   * The parent site's Historical Profiles, which a mini-site's menu lists
   * (N3, pass 6; was a frozen list in each site's minisite.json): each
   * country profile under the profiles' root, in its order, with its first
   * page and its country's name in each language it has one in. The
   * mini-site sorts them by the name it shows and builds the address on the
   * parent site.
   */
  private async historicalProfiles(): Promise<
    { country_id: string; collection_id: string; page_id: string | null; names: Record<string, string> }[]
  > {
    const root = (await this.sections())['historical_profiles']
    if (!root) return []
    const records = await this.db.query<{ id: string; country_id: string }>(
      `SELECT id, country_id FROM collections
       WHERE parent_id = ? AND country_id IS NOT NULL AND draft = 0
       ORDER BY display_order IS NULL, display_order, internal_name, id`,
      [root]
    )
    if (records.length === 0) return []
    const ids = records.map(r => r.id)
    const pages = await this.db.query<{ id: string; parent_id: string }>(
      `SELECT id, parent_id FROM collections
       WHERE parent_id IN (${this.placeholders(ids.length)}) AND draft = 0
       ORDER BY parent_id, display_order IS NULL, display_order, internal_name, id`,
      ids
    )
    const countryIds = [...new Set(records.map(r => r.country_id))]
    const names = await this.db.query<{ country_id: string; code: string; name: string | null }>(
      `SELECT ct.country_id, ${isoLanguageSql('ct.language_id')} AS code, ct.name
       FROM country_translations ct
       WHERE ct.country_id IN (${this.placeholders(countryIds.length)}) AND ${isoLanguageSql('ct.language_id')} IS NOT NULL
       ORDER BY ct.country_id, code`,
      countryIds
    )
    return records.map(record => ({
      country_id: record.country_id,
      collection_id: record.id,
      page_id: pages.find(p => p.parent_id === record.id)?.id ?? null,
      names: Object.fromEntries(
        names.filter(n => n.country_id === record.country_id && n.name?.trim()).map(n => [n.code, n.name as string])
      ),
    }))
  }

  /**
   * A mini-site's `site`: its key, the languages it is shown in, its name per
   * language, the collection it is, and its parent site, named, with the
   * parent's Historical Profiles. It is shown in a language only when every
   * page of the exhibition has a title in it: Sharing History's exhibitions
   * hold a few titles in other languages, but their themes are in English
   * only, and legacy showed them in English.
   */
  private async minisite(scope: ExportScope): Promise<{
    key: string
    languages: { code: string; label: string }[]
    names: Record<string, string>
    root_collection_id: string
    parent: {
      key: string
      names: Record<string, string>
      profiles: { country_id: string; collection_id: string; page_id: string | null; names: Record<string, string> }[]
    }
  }> {
    const rows = await this.db.query<LanguageNameRow & { code: string; collection_id: string; title: string | null }>(
      `SELECT ct.collection_id, l.id AS language_id, ${isoLanguageSql('l.id')} AS code, lt.name, ct.title
       FROM collection_translations ct
       JOIN languages l ON l.id = ct.language_id
       LEFT JOIN language_translations lt
         ON lt.language_id = l.id AND lt.display_language_id = l.id
       WHERE ct.collection_id IN (${this.placeholders(scope.collectionIds.length)})
         AND ${isoLanguageSql('l.id')} IS NOT NULL
       ORDER BY ${isoLanguageSql('l.id')}`,
      scope.collectionIds
    )
    const titled = rows.filter(row => row.title?.trim())
    const shown = minisiteLanguages(titled, scope.collectionIds)
    const root = titled.filter(row => row.collection_id === scope.rootCollectionId && shown.includes(row.code))
    return {
      key: scope.key,
      languages: root.map(row => ({ code: row.code, label: row.name || row.code.toUpperCase() })),
      names: Object.fromEntries(root.map(row => [row.code, row.title as string])),
      root_collection_id: scope.rootCollectionId,
      parent: { key: scope.parentKey, names: await this.siteNames(), profiles: await this.historicalProfiles() },
    }
  }

  /**
   * The name of the primary project per language, read from the site's root
   * collection: the collection of the project's context that has no parent.
   */
  private async siteNames(): Promise<Record<string, string>> {
    const primary = this.projectIds[0]
    if (!primary) return {}
    const rows = await this.db.query<ProjectNameRow>(
      // Row order is unspecified; sorted so `site.names`' key order is
      // byte-identical across two exports of one database.
      `SELECT ${isoLanguageSql('l.id')} AS language_id, ct.title
       FROM collection_translations ct
       JOIN collections c ON c.id = ct.collection_id
       JOIN projects p ON p.context_id = c.context_id
       JOIN languages l ON l.id = ct.language_id
       WHERE p.id = ? AND c.parent_id IS NULL AND ${isoLanguageSql('l.id')} IS NOT NULL
       ORDER BY ${isoLanguageSql('l.id')}`,
      [primary]
    )
    const names: Record<string, string> = {}
    for (const row of rows) {
      if (row.title) names[row.language_id] = row.title
    }
    return names
  }

  /**
   * `manifest.projects` — one entry per referenced project UUID, keyed by
   * that UUID (epic #1727 phase 2). `name` comes from the root collection of the
   * project's context (the one with no parent) — `Project` itself carries no
   * translations. The three URL columns come straight off
   * `projects` (nullable, populated at import time — epic #1727 phase 1,
   * #1753/#1756).
   */
  protected async buildProjectsSection(projectIds: string[]): Promise<Record<string, ProjectEntry>> {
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
