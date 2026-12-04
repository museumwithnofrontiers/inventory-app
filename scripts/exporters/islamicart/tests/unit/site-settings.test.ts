import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

import { parseSiteSettings } from '../../src/core/site-instance.js'
import { siteCollectionIds } from '../../src/core/site-tree.js'
import type { Database } from '../../src/core/database.js'

const ISL = '61c122ac-ea86-5462-8bab-6b86138c49b2'
const ROOT = '0227731c-df1e-5f3e-8a97-45ca3e10bf2a'

/**
 * Pass 1 of the legacy-free exporter: the site is named by inventory ids in
 * its instance file (scripts/exporters/instances/islamicart.json), and its
 * collections are the tree below the roots that file names.
 */
describe('site settings (instance file)', () => {
  const valid = {
    kind: 'standalone',
    slug: 'islamicart',
    name: 'Discover Islamic Art',
    exporter: 'islamicart',
    package_name: '@museumwnf/islamicart-data',
    project_ids: [ISL],
    root_collection_ids: [ROOT],
    languages: ['eng', 'fra'],
  }

  it('reads a minimal instance, with the optional settings off', () => {
    expect(parseSiteSettings(valid)).toEqual({
      slug: 'islamicart',
      name: 'Discover Islamic Art',
      packageName: '@museumwnf/islamicart-data',
      projectIds: [ISL],
      rootCollectionIds: [ROOT],
      languages: ['eng', 'fra'],
      thematicGalleryRootIds: [],
      travelBooksProjectId: null,
      unlinkedTimelines: false,
      dynastyGlossary: false,
    })
  })

  it('names every problem: a legacy key, a two-letter language, a non-boolean flag', () => {
    const bad = { ...valid, project_ids: ['ISL'], languages: ['en'], unlinked_timelines: 'yes' }
    expect(() => parseSiteSettings(bad)).toThrow(/project_ids[\s\S]*languages[\s\S]*unlinked_timelines/)
  })

  it('accepts the checked-in islamicart.json', () => {
    const path = resolve(__dirname, '..', '..', '..', 'instances', 'islamicart.json')
    const site = parseSiteSettings(JSON.parse(readFileSync(path, 'utf-8')) as Record<string, unknown>, path)
    expect(site.slug).toBe('islamicart')
    expect(site.projectIds).toHaveLength(site.rootCollectionIds.length)
    expect(site.languages.every(l => /^[a-z]{3}$/.test(l))).toBe(true)
  })
})

describe('siteCollectionIds', () => {
  const tree: Record<string, string | null> = {
    root: null,
    a: 'root',
    b: 'root',
    'a-1': 'a',
    'a-1-x': 'a-1',
    other: null,
  }
  const db = {
    query: async (sql: string, params: string[]) => {
      if (sql.includes('WHERE id IN')) return params.filter(id => id in tree).map(id => ({ id }))
      return Object.entries(tree)
        .filter(([, parent]) => parent !== null && params.includes(parent))
        .map(([id]) => ({ id }))
    },
  } as unknown as Database

  it('walks every level below the roots, and nothing outside them', async () => {
    expect(await siteCollectionIds(db, ['root'])).toEqual(['a', 'a-1', 'a-1-x', 'b', 'root'])
  })

  it('refuses a root that is not in the database', async () => {
    await expect(siteCollectionIds(db, ['root', 'gone'])).rejects.toThrow('Root collections not found: gone')
  })
})
