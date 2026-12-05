import { describe, expect, it } from 'vitest'

import { buildExhibitionReferences } from '../../src/exporters/exhibition-references.js'
import type { Database } from '../../src/core/database.js'
import type { ExhibitionSite } from '../../src/core/instance.js'

const ISL = 'isl-project'
const AWE = 'awe-project'

const sites = new Map<string, ExhibitionSite>([
  ['muslim-west', { slug: 'islamicart-muslim-west', kind: 'minisite', projectId: ISL, exporter: 'islamicart' }],
  ['mamluks', { slug: 'islamicart-the-mamluks', kind: 'minisite', projectId: ISL, exporter: 'islamicart' }],
  ['travelling', { slug: 'sharinghistory-travelling', kind: 'minisite', projectId: AWE, exporter: 'sharinghistory' }],
  ['qalam', { slug: 'with-brush-and-qalam', kind: 'exhibition', projectId: null, exporter: 'dxa-exhibition' }],
  ['artintro', { slug: 'islamicart-artistic-introduction', kind: 'minisite', projectId: ISL, exporter: 'islamicart' }],
])

interface Rows {
  virtual?: unknown[]
  sharingHistory?: unknown[]
  tree?: unknown[]
  exhibition?: unknown[]
  titles?: unknown[]
}

function stubDb(rows: Rows, asked: string[] = []): Database {
  return {
    query: async (sql: string) => {
      asked.push(sql)
      if (sql.includes('SELECT id, type, display_order FROM collections')) {
        return [
          { id: 'artintro', type: 'collection', display_order: 1 },
          { id: 'mamluks', type: 'exhibition', display_order: 2 },
          { id: 'muslim-west', type: 'exhibition', display_order: 5 },
          { id: 'qalam', type: 'exhibition', display_order: null },
          { id: 'travelling', type: 'exhibition', display_order: 11 },
        ]
      }
      if (sql.includes('AS page_order')) return rows.virtual ?? []
      if (sql.includes('ci.curator_selected = 1')) return rows.sharingHistory ?? []
      if (sql.includes('AS titled_en')) return rows.tree ?? []
      if (sql.includes('AS picture_order')) return rows.exhibition ?? []
      if (sql.includes('FROM collection_translations')) return rows.titles ?? []
      if (sql.includes('FROM projects')) {
        return [
          { id: ISL, internal_name: 'Discover Islamic Art' },
          { id: AWE, internal_name: 'Sharing History' },
        ]
      }
      return []
    },
  } as unknown as Database
}

const langs = new Map([
  ['eng', 'en'],
  ['fra', 'fr'],
])
const ph = (n: number) => Array(n).fill('?').join(', ')
const urlOf = (site: string, path: string) => `https://example.test/${site}/#${path}`

describe('buildExhibitionReferences', () => {
  it('lists a virtual exhibition once, on its first page placing the item in its own order', async () => {
    const db = stubDb({
      // The query sorts by the theme's, then the page's Display order.
      virtual: [
        { item_id: 'item', root_id: 'muslim-west', theme_id: 't6', theme_order: 6, page_id: 'p3', page_order: 3 },
        { item_id: 'item', root_id: 'muslim-west', theme_id: 't6', theme_order: 6, page_id: 'p4', page_order: 4 },
      ],
      titles: [
        { collection_id: 'muslim-west', language_id: 'eng', title: 'The Muslim West' },
        { collection_id: 't6', language_id: 'eng', title: 'Settlements and Domestic Life' },
        { collection_id: 't6', language_id: 'fra', title: 'Habitat et vie domestique' },
      ],
    })
    const refs = await buildExhibitionReferences(db, ['item'], sites, langs, ph, urlOf)
    expect(refs.get('item')).toEqual([
      {
        list: 'virtual',
        site: 'islamicart-muslim-west',
        path: '/exhibition/6/3',
        url: 'https://example.test/islamicart-muslim-west/#/exhibition/6/3',
        project: { id: ISL, name: 'Discover Islamic Art' },
        exhibition: { id: 'muslim-west', titles: { en: 'The Muslim West' } },
        theme: { id: 't6', titles: { en: 'Settlements and Domestic Life', fr: 'Habitat et vie domestique' } },
        subtheme: null,
        order: 1,
      },
    ])
  })

  it("orders the virtual exhibitions by their Display order, never by a legacy key", async () => {
    const asked: string[] = []
    const db = stubDb({
      virtual: [
        { item_id: 'item', root_id: 'muslim-west', theme_id: 'tw', theme_order: 1, page_id: 'pw', page_order: 1 },
        { item_id: 'item', root_id: 'mamluks', theme_id: 'tm', theme_order: 2, page_id: 'pm', page_order: 1 },
      ],
    }, asked)
    const refs = (await buildExhibitionReferences(db, ['item'], sites, langs, ph, urlOf)).get('item') ?? []
    expect(refs.map(r => [r.site, r.order])).toEqual([
      ['islamicart-the-mamluks', 1],
      ['islamicart-muslim-west', 2],
    ])
    expect(asked.some(sql => sql.includes('backward_compatibility'))).toBe(false)
  })

  it("numbers Sharing History's themes and subthemes among those with an English title, theme first", async () => {
    const db = stubDb({
      sharingHistory: [
        { item_id: 'item', collection_id: 'sub-b' },
        { item_id: 'item', collection_id: 'theme-2' },
        { item_id: 'item', collection_id: 'untitled' },
      ],
      tree: [
        { id: 'untitled', parent_id: 'travelling', type: 'theme', display_order: 1, titled_en: 0 },
        { id: 'theme-1', parent_id: 'travelling', type: 'theme', display_order: 2, titled_en: 1 },
        { id: 'theme-2', parent_id: 'travelling', type: 'theme', display_order: 3, titled_en: 1 },
        { id: 'sub-a', parent_id: 'theme-2', type: 'subtheme', display_order: 1, titled_en: 1 },
        { id: 'sub-b', parent_id: 'theme-2', type: 'subtheme', display_order: 2, titled_en: 1 },
      ],
    })
    const refs = (await buildExhibitionReferences(db, ['item'], sites, langs, ph, urlOf)).get('item') ?? []
    expect(refs.map(r => [r.list, r.site, r.path, r.subtheme?.id ?? null, r.project?.name, r.order])).toEqual([
      ['sharing_history', 'sharinghistory-travelling', '/theme/2', null, 'Sharing History', 1],
      ['sharing_history', 'sharinghistory-travelling', '/theme/2/2', 'sub-b', 'Sharing History', 2],
    ])
  })

  it("links an online exhibition's sub-theme pictures, never its first (About) theme's", async () => {
    const db = stubDb({
      exhibition: [
        {
          item_id: 'item', root_id: 'qalam', theme_id: 'about', theme_order: 1, first_theme_order: 1,
          subtheme_id: 'about-sub', subtheme_order: 1, picture_order: 1,
        },
        {
          item_id: 'item', root_id: 'qalam', theme_id: 'th', theme_order: 3, first_theme_order: 1,
          subtheme_id: 'sub', subtheme_order: 2, picture_order: 5,
        },
      ],
    })
    const refs = (await buildExhibitionReferences(db, ['item'], sites, langs, ph, urlOf)).get('item') ?? []
    expect(refs.map(r => [r.list, r.site, r.path, r.theme.id, r.subtheme?.id, r.project, r.order])).toEqual([
      ['exhibition', 'with-brush-and-qalam', '/theme/2/2/5', 'th', 'sub', null, 1],
    ])
  })

  it('lists no art introduction: its root is no exhibition', async () => {
    const asked: string[] = []
    const db = stubDb({}, asked)
    await buildExhibitionReferences(
      db, ['item'], new Map([['artintro', sites.get('artintro')!]]), langs, ph, urlOf
    )
    expect(asked.some(sql => sql.includes('AS page_order'))).toBe(false)
  })

  it('asks nothing of the database when no exhibition has a site', async () => {
    let asked = 0
    const db = { query: async () => (asked++, []) } as unknown as Database
    expect((await buildExhibitionReferences(db, ['item'], new Map(), langs, ph, urlOf)).size).toBe(0)
    expect(asked).toBe(0)
  })
})
