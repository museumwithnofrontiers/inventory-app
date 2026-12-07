import { describe, expect, it, vi } from 'vitest'

import { ManifestExporter } from '../../src/exporters/manifest-exporter.js'
import type { ExportContext } from '../../src/core/types.js'
import { contextWith, scopeWith } from './support.js'

/**
 * `manifest.site` is the one thing a website reads before it mounts: the
 * languages it offers, in switcher order with their native labels, and its
 * name per language. Explore's monuments are other databases' records and
 * carry their languages; the site offers the languages Explore's own texts
 * are written in, and its name is the Explore root's title.
 */
function exporterWith(
  rows: Record<string, unknown[]>,
  scope = scopeWith({ collectionIds: ['root', 'theme-1'] }),
  homeSites?: ReadonlyMap<string, string>
) {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => {
    if (sql.startsWith('SELECT id FROM languages'))
      return rows.langCodeMap ?? []
    if (sql.includes('lt.name')) return rows.siteLanguages ?? []
    if (sql.startsWith('SELECT id, backward_compatibility FROM collections')) return rows.legacyKeys ?? []
    if (sql.includes('FROM project_translations')) return rows.projectTitles ?? []
    if (sql.includes('ct.collection_id = ?')) return rows.names ?? []
    if (sql.includes('FROM projects')) return rows.projects ?? []
    if (sql.includes('FROM languages')) return rows.languages ?? []
    throw new Error(`Unexpected query: ${sql}`)
  })
  const context = { ...contextWith({ query } as unknown as ExportContext['db'], '/tmp/none', scope), homeSites }
  const exporter = new ManifestExporter(context)
  const written: unknown[] = []
  vi.spyOn(
    exporter as unknown as { writeJson: (f: string, d: unknown) => Promise<void> },
    'writeJson'
  ).mockImplementation(async (_file, data) => {
    written.push(data)
  })
  return { exporter, written, query }
}

describe('ManifestExporter', () => {
  it("offers the languages of Explore's own texts, with native labels, and the root's name", async () => {
    const { exporter, written, query } = exporterWith({
      languages: [{ code: 'en' }, { code: 'fr' }],
      siteLanguages: [
        { language_id: 'ita', code: 'it', name: 'Italiano' },
        { language_id: 'eng', code: 'en', name: 'English' },
        { language_id: 'deu', code: 'de', name: null },
      ],
      names: [{ language_id: 'en', title: 'Explore' }],
    })

    await exporter.export()

    const manifest = written[0] as {
      kind: string
      site: { key: string; languages: unknown[]; names: unknown }
      languages: string[]
    }
    expect(manifest.kind).toBe('explore')
    expect(manifest.site.key).toBe('explore')
    expect(manifest.site.languages).toEqual([
      { code: 'de', label: 'DE' },
      { code: 'en', label: 'English' },
      { code: 'it', label: 'Italiano' },
    ])
    expect(manifest.site.names).toEqual({ en: 'Explore' })
    expect(manifest.languages).toEqual(['en', 'fr'])

    const languagesQuery = query.mock.calls.find(([sql]) => String(sql).includes('lt.name'))!
    expect(languagesQuery[1]).toEqual(['root', 'theme-1', 'explore-context'])
  })

  it('builds manifest.projects for the projects the shipped items belong to', async () => {
    const { exporter, written } = exporterWith(
      {
        langCodeMap: [{ id: 'eng' }],
        projects: [
          {
            id: 'bar-uuid',
            backward_compatibility: 'mwnf3:projects:BAR',
            site_url: 'https://baroqueart.museumwnf.org',
            related_database_url: null,
            artistic_introduction_url: null,
          },
        ],
        projectTitles: [
          { project_id: 'bar-uuid', language_id: 'eng', title: 'Discover Baroque Art' },
        ],
      },
      scopeWith({ projectIds: ['bar-uuid'] })
    )

    await exporter.export()

    const manifest = written[0] as { projects: Record<string, unknown> }
    expect(manifest.projects).toEqual({
      'bar-uuid': {
        name: { en: 'Discover Baroque Art' },
        site_url: 'https://baroqueart.museumwnf.org',
        related_database_url: null,
        artistic_introduction_url: null,
        home_site: null,
      },
    })
  })

  // Story #1690: the site's "Source: <origin><path>" credit is composed from
  // this block, so the field names are a contract with viewer-core#79 — not
  // free to rename.
  it('carries the MWNF rights block', async () => {
    const { exporter, written } = exporterWith({})

    await exporter.export()

    const manifest = written[0] as {
      rights: { rights_holder: string; terms_url: string; attribution: string }
    }
    expect(manifest.rights).toEqual({
      rights_holder: 'Museum Ohne Grenzen e.V. (Museum With No Frontiers)',
      terms_url: 'https://www.museumwnf.org/about/legal-notice',
      attribution: 'Content © Museum With No Frontiers, used under the MWNF legal notice.',
    })
  })
  // Explore's "MWNF Database Search" opens a Virtual Museum or Sharing
  // History record on its home site, as legacy opened it on its own
  // (inventory-app#2424).
  it("names each project's home site, from the instance files", async () => {
    const { exporter, written } = exporterWith(
      {
        projects: [
          { id: 'isl-uuid', backward_compatibility: 'mwnf3:projects:ISL', site_url: null, related_database_url: null, artistic_introduction_url: null },
          { id: 'orphan-uuid', backward_compatibility: 'mwnf3:projects:ZZZ', site_url: null, related_database_url: null, artistic_introduction_url: null },
        ],
      },
      scopeWith({ projectIds: ['isl-uuid', 'orphan-uuid'] }),
      new Map([['isl-uuid', 'islamicart']])
    )

    await exporter.export()

    const manifest = written[0] as { projects: Record<string, { home_site: string | null }> }
    expect(manifest.projects['isl-uuid'].home_site).toBe('islamicart')
    expect(manifest.projects['orphan-uuid'].home_site).toBeNull()
  })

  // Pass 1 (S14): the old addresses resolve through the manifest, by id.
  it("ships no legacy address lookup: the old addresses are the site's own list (pass 6, E1)", async () => {
    const { exporter, written } = exporterWith({
      legacyKeys: [
        { id: 'root', backward_compatibility: 'mwnf3_explore:root' },
        { id: 'theme-1', backward_compatibility: 'mwnf3_explore:thematiccycle:1' },
      ],
    })

    await exporter.export()

    // The Exhibition Trails' project names went with pass 1: a record names its
    // project by `project_id`, in `projects`.
    expect(written[0]).not.toHaveProperty('trail_projects')
    expect(written[0]).not.toHaveProperty('legacy_paths')
  })

  it('writes the manifest project addresses on the new sites (pass 12, item 2)', async () => {
    const { mkdtempSync, readFileSync, rmSync } = await import('fs')
    const { tmpdir } = await import('os')
    const { join } = await import('path')
    const { withNewSiteLinks } = await import('../../../shared/new-site-links.mjs')
    const { legacyAddressTarget } = await import('@museumwnf/viewer-core/legacy-addresses')
    const sites = [
      { slug: 'islamicart', origin: 'https://islamicart.example' },
      { slug: 'sharinghistory', origin: 'https://sharinghistory.example' },
    ]
    const dir = mkdtempSync(join(tmpdir(), 'explore-links-'))
    try {
      const context = contextWith({} as ExportContext['db'], dir, scopeWith({ collectionIds: ['root'] }))
      context.newSiteLinks = value => withNewSiteLinks(value, sites, legacyAddressTarget)
      const exporter = new ManifestExporter(context) as unknown as { writeJson: (f: string, d: unknown) => Promise<void> }
      await exporter.writeJson('manifest.json', {
        projects: {
          'isl-uuid': { related_database_url: 'https://islamicart.museumwnf.org/database.php' },
          'sh-uuid': { related_database_url: 'https://sharinghistory.museumwnf.org/database.php' },
          // No new page for it: it stays as it is.
          'epm-uuid': { site_url: 'https://www.museumwnf.org/' },
        },
      })
      expect(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))).toEqual({
        projects: {
          'isl-uuid': { related_database_url: 'https://islamicart.example/#/database' },
          'sh-uuid': { related_database_url: 'https://sharinghistory.example/#/database' },
          'epm-uuid': { site_url: 'https://www.museumwnf.org/' },
        },
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
