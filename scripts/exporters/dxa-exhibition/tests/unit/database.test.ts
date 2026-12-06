import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setSiteProjects } from '../../../shared/site-configuration.mjs'
import { Database } from '../../src/core/database.js'

describe('Database.resolveExhibition', () => {
  // The exhibition's own project is its instance file's `project_id` (pass 6).
  beforeEach(() => setSiteProjects(new Map([['exhibition-uuid', 'project-exhcolour-uuid']])))
  afterEach(() => setSiteProjects(null))

  const exhibitionRow = {
    id: 'exhibition-uuid',
    backward_compatibility: 'mwnf3_thematic_gallery:thg_gallery:47',
    type: 'exhibition',
    extra: {
      thg_gallery: {
        slug: 'the_use_of_colours_in_art',
        host: 'https://exhibitions.museumwnf.org',
        mwnf3_project_id: 'EXHCOLOUR',
      },
    },
  }

  it('queries collections by id, not by backward_compatibility', async () => {
    const db = new Database()
    const querySpy = vi
      .spyOn(db, 'query')
      .mockResolvedValueOnce([exhibitionRow])

    await db.resolveExhibition('exhibition-uuid')

    const [sql, params] = querySpy.mock.calls[0] as [string, unknown[]]
    expect(sql).toMatch(/WHERE\s+id\s*=\s*\?/)
    expect(params).toEqual(['exhibition-uuid'])
  })

  it('reads no site setting: the instance file holds them (pass 8, E2a)', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query').mockResolvedValueOnce([exhibitionRow])

    const exhibition = await db.resolveExhibition('exhibition-uuid')

    // The project is the instance file's project_id; the legacy thg_gallery
    // block in the row's extra is not read, and the translations are not queried.
    expect(exhibition.projectId).toBe('project-exhcolour-uuid')
    expect(exhibition).not.toHaveProperty('slug')
    expect(exhibition).not.toHaveProperty('host')
    expect(exhibition).not.toHaveProperty('mwnf3ProjectId')
    expect(querySpy).toHaveBeenCalledTimes(1)
  })

  it('leaves projectId null when the instance file names no project', async () => {
    setSiteProjects(new Map())
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValueOnce([exhibitionRow])

    const exhibition = await db.resolveExhibition('exhibition-uuid')

    expect(exhibition.projectId).toBeNull()
  })

  it('fails loudly when the exhibition is absent', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([])

    await expect(db.resolveExhibition('exhibition-uuid')).rejects.toThrow(
      'Exhibition collection not found'
    )
    await expect(db.resolveExhibition('exhibition-uuid')).rejects.toThrow(
      'importer:find-collection'
    )
  })

  /**
   * Galleries live in the same table. Exporting one through this exporter would
   * produce an exhibition package with an empty theme tree and no sign that
   * anything is missing, so refusing is the only safe answer — the mirror of
   * the guard the carpets exporter has against exhibitions.
   */
  it('refuses a gallery collection', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([
      {
        ...exhibitionRow,
        type: 'gallery',
        backward_compatibility: 'mwnf3_thematic_gallery:thg_gallery:9',
      },
    ])

    await expect(db.resolveExhibition('gallery-uuid')).rejects.toThrow(
      "is a 'gallery', not an 'exhibition'"
    )
    await expect(db.resolveExhibition('gallery-uuid')).rejects.toThrow(
      'scripts/exporters/dxa-gallery'
    )
  })
})

describe('Database.resolveThemes', () => {
  /**
   * The tree is two levels and both are `type = 'theme'`: a top-level theme's
   * parent is the exhibition collection, a sub-theme's parent is a theme. The
   * query therefore asks for children of the exhibition UNION children of those
   * children, and binds the exhibition id twice.
   */
  it('collects both levels by parent_id, not by collection type', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query').mockResolvedValue([
      {
        id: 'theme-11',
        internal_name: 'theme_47_11',
        backward_compatibility: 'mwnf3_thematic_gallery:theme:47:11',
        display_order: 5,
        parent_id: 'exhibition-uuid',
        extra: null,
      },
      {
        id: 'theme-12',
        internal_name: 'theme_47_12',
        backward_compatibility: 'mwnf3_thematic_gallery:theme:47:12',
        display_order: 1,
        parent_id: 'theme-11',
        cover_item_id: 'cover-uuid',
      },
    ])

    const themes = await db.resolveThemes('exhibition-uuid')

    expect(themes).toHaveLength(2)
    expect(themes[0]?.parentId).toBe('exhibition-uuid')
    expect(themes[1]?.parentId).toBe('theme-11')
    expect(themes[1]?.coverPictureItemId).toBe('cover-uuid')
    expect(querySpy.mock.calls[0]?.[1]).toEqual(['exhibition-uuid', 'exhibition-uuid'])
    expect(querySpy.mock.calls[0]?.[0]).toContain("c.type = 'theme'")
  })

  /**
   * The keyspace id and the display order are different numbers: theme 11 is
   * displayed fifth and theme 4 second. Ordering by the id would reorder the
   * whole exhibition.
   */
  it('orders by display_order rather than by the id in the key', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query').mockResolvedValue([])

    await db.resolveThemes('exhibition-uuid')

    expect(querySpy.mock.calls[0]?.[0]).toContain('ORDER BY c.display_order')
  })

  it('defaults a missing display_order to 0 rather than dropping the theme', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([
      {
        id: 'theme-0',
        internal_name: 'theme_47_0',
        backward_compatibility: 'mwnf3_thematic_gallery:theme:47:0',
        display_order: null,
        parent_id: 'exhibition-uuid',
        extra: null,
      },
    ])

    const themes = await db.resolveThemes('exhibition-uuid')

    expect(themes).toHaveLength(1)
    expect(themes[0]?.displayOrder).toBe(0)
  })
})

describe('Database.resolveItemProjects', () => {
  it('maps each member item to its own project name and context, never a legacy code', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query').mockResolvedValue([
      { id: 'p-exh', internal_name: 'The Use of Colours in Art', context_id: 'ctx-exh' },
      { id: 'p-epm', internal_name: 'Explore Islamic Art Collections', context_id: 'ctx-epm' },
      { id: 'p-awe', internal_name: 'Sharing History', context_id: 'ctx-awe' },
    ])

    const { projectKeys, ownContextIds } = await db.resolveItemProjects([
      // A native member and two borrowed ones side by side — the case that
      // makes the per-item resolution load-bearing rather than decorative.
      { item_id: 'item-0', project_id: 'p-exh' },
      { item_id: 'item-1', project_id: 'p-epm' },
      { item_id: 'item-2', project_id: 'p-awe' },
      { item_id: 'item-3', project_id: null },
    ])

    expect(projectKeys.get('item-0')).toBe('The Use of Colours in Art')
    expect(projectKeys.get('item-1')).toBe('Explore Islamic Art Collections')
    expect(projectKeys.get('item-2')).toBe('Sharing History')
    expect(querySpy.mock.calls[0]?.[0]).not.toContain('backward_compatibility')
    expect(projectKeys.has('item-3')).toBe(false)
    expect(ownContextIds.get('item-0')).toBe('ctx-exh')
    expect(ownContextIds.get('item-1')).toBe('ctx-epm')
    expect(ownContextIds.get('item-2')).toBe('ctx-awe')
  })

  it('does not query when no member has a project', async () => {
    const db = new Database()
    const querySpy = vi.spyOn(db, 'query')

    const { projectKeys } = await db.resolveItemProjects([{ item_id: 'item-1', project_id: null }])

    expect(projectKeys.size).toBe(0)
    expect(querySpy).not.toHaveBeenCalled()
  })
})
