import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setSiteConfiguration, setSiteProjects } from '../../../shared/site-configuration.mjs'
import { Database } from '../../src/core/database.js'

describe('Database.resolveGallery', () => {
  const collectionId = '743fd119-f663-54ae-b92a-933fc1fdbfd8'
  // The anchor comes from the row here, not from the instance files.
  beforeEach(() => {
    setSiteConfiguration(new Map())
    setSiteProjects(new Map([[collectionId, 'project-dca-uuid']]))
  })
  afterEach(() => {
    setSiteConfiguration(null)
    setSiteProjects(null)
  })

  const galleryRow = {
    id: collectionId,
    backward_compatibility: 'mwnf3_thematic_gallery:thg_gallery:9',
    type: 'gallery',
    extra: {
      thg_gallery: {
        slug: 'carpets',
        host: 'https://carpets.museumwnf.org',
        mwnf3_project_id: 'DCA',
      },
    },
  }

  it('resolves by collections.id, not by backward_compatibility', async () => {
    const db = new Database()
    const querySpy = vi
      .spyOn(db, 'query')
      .mockResolvedValueOnce([galleryRow])
      .mockResolvedValueOnce([{ extra: { thg_gallery: { featured: 'A', status: 'A' } } }])

    await db.resolveGallery(collectionId)

    // The instance file supplies the collection UUID directly — the query
    // must key on `id`, never fall back to the legacy backward_compatibility
    // lookup the single-site forks used.
    expect(querySpy.mock.calls[0]?.[0]).toMatch(/WHERE\s+id\s*=\s*\?/)
    expect(querySpy.mock.calls[0]?.[1]).toEqual([collectionId])
  })

  it('reads the anchor the importer wrote to collections.extra', async () => {
    const db = new Database()
    const querySpy = vi
      .spyOn(db, 'query')
      .mockResolvedValueOnce([galleryRow])
      // loadGalleryChrome
      .mockResolvedValueOnce([{ extra: { thg_gallery: { featured: 'A', status: 'A' } } }])

    const gallery = await db.resolveGallery(collectionId)

    // The DB slug still comes from the data, never from the instance file's
    // own (site-facing) slug.
    expect(gallery.slug).toBe('carpets')
    expect(gallery.host).toBe('https://carpets.museumwnf.org')
    expect(gallery.mwnf3ProjectId).toBe('DCA')
    expect(gallery.chrome.featured).toBe('A')

    // The project UUID is the instance file's project_id: no lookup by the
    // legacy code, so the gallery row and the chrome are the only queries.
    expect(gallery.projectId).toBe('project-dca-uuid')
    expect(querySpy).toHaveBeenCalledTimes(2)
  })

  it('leaves projectId null when the instance file names no project', async () => {
    setSiteProjects(new Map())
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValueOnce([galleryRow]).mockResolvedValueOnce([])

    const gallery = await db.resolveGallery(collectionId)

    // The legacy code still ships, but no longer decides the project.
    expect(gallery.mwnf3ProjectId).toBe('DCA')
    expect(gallery.projectId).toBeNull()
  })

  it('skips language rows with no thg_gallery chrome rather than returning empty', async () => {
    const db = new Database()
    vi.spyOn(db, 'query')
      .mockResolvedValueOnce([galleryRow])
      .mockResolvedValueOnce([
        { extra: { something_else: true } },
        { extra: { thg_gallery: { banner_item: 'mwnf#obj#DCA;uk;Mus31;19' } } },
      ])

    const gallery = await db.resolveGallery(collectionId)

    expect(gallery.chrome.banner_item).toBe('mwnf#obj#DCA;uk;Mus31;19')
  })

  it('fails loudly when the gallery is absent', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([])

    await expect(db.resolveGallery(collectionId)).rejects.toThrow('Gallery collection not found')
  })

  /**
   * Exhibitions live in the same table and would otherwise export as a
   * half-empty gallery package — no themes, no curated texts, no sign anything
   * is missing. Refusing is the only safe answer.
   */
  it('refuses an exhibition collection, pointing at dxa-exhibition', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([{ ...galleryRow, type: 'exhibition' }])

    await expect(db.resolveGallery(collectionId)).rejects.toThrow(
      "is a 'exhibition', not a 'gallery'"
    )
    vi.spyOn(db, 'query').mockResolvedValue([{ ...galleryRow, type: 'exhibition' }])
    await expect(db.resolveGallery(collectionId)).rejects.toThrow('dxa-exhibition')
  })
})

describe('Database.resolveItemProjects', () => {
  it('maps each member item to its own project name and context', async () => {
    const db = new Database()
    vi.spyOn(db, 'query').mockResolvedValue([
      { id: 'p-dca', internal_name: 'Discover Carpet Art', context_id: 'ctx-dca' },
      { id: 'p-epm', internal_name: 'Explore Islamic Art Collections', context_id: 'ctx-epm' },
      { id: 'p-awe', internal_name: 'Sharing History', context_id: 'ctx-awe' },
    ])

    const { projectKeys, ownContextIds } = await db.resolveItemProjects([
      // A native member and a borrowed one side by side — the hybrid case that
      // makes the per-item resolution load-bearing rather than decorative.
      { item_id: 'item-0', project_id: 'p-dca' },
      { item_id: 'item-1', project_id: 'p-epm' },
      { item_id: 'item-2', project_id: 'p-awe' },
      { item_id: 'item-3', project_id: null },
    ])

    expect(projectKeys.get('item-0')).toBe('Discover Carpet Art')
    expect(projectKeys.get('item-1')).toBe('Explore Islamic Art Collections')
    expect(projectKeys.get('item-2')).toBe('Sharing History')
    expect(projectKeys.has('item-3')).toBe(false)
    expect(ownContextIds.get('item-0')).toBe('ctx-dca')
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
