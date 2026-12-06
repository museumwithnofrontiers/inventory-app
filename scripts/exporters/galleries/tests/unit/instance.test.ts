import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { loadSiteCollectionIds, loadTimelineCollections } from '../../src/core/instance.js'

describe('loadSiteCollectionIds', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'instances-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('collects the collection of every gallery and exhibition site, and none for a standalone one', () => {
    writeFileSync(join(dir, 'glass.json'), JSON.stringify({ kind: 'gallery', collection_id: 'glass-uuid' }))
    writeFileSync(join(dir, 'water.json'), JSON.stringify({ kind: 'exhibition', collection_id: 'water-uuid' }))
    writeFileSync(join(dir, 'galleries.json'), JSON.stringify({ kind: 'standalone', exporter: 'galleries' }))
    writeFileSync(join(dir, 'README.md'), '# not an instance')

    expect([...loadSiteCollectionIds(dir)].sort()).toEqual(['glass-uuid', 'water-uuid'])
  })

  it('refuses a directory where no instance names a collection', () => {
    writeFileSync(join(dir, 'galleries.json'), JSON.stringify({ kind: 'standalone', exporter: 'galleries' }))
    expect(() => loadSiteCollectionIds(dir)).toThrow(/names a collection_id/)
  })

  it("reads the repository's instance files", () => {
    const instances = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'instances')
    const ids = loadSiteCollectionIds(instances)
    const carpets = JSON.parse(readFileSync(join(instances, 'carpets.json'), 'utf-8')) as {
      collection_id: string
    }
    expect(ids.has(carpets.collection_id)).toBe(true)
  })
})

describe('loadTimelineCollections (pass 6, M5)', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hub-instances-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const write = (data: unknown) => writeFileSync(join(dir, 'galleries.json'), JSON.stringify(data))
  const SH = '800eafca-271f-5e32-b26c-35205b5d53db'
  const DIA = '0a3c2e9b-1111-5222-8333-944455556666'

  it('is empty when the instance file names no timeline collections', () => {
    write({ slug: 'galleries' })
    expect(loadTimelineCollections('galleries', dir)).toEqual([])
  })

  it('reads the named collections and their source, sorted by UUID', () => {
    write({ timeline_collections: [{ collection_id: SH, source: 'sharing_history' }, { collection_id: DIA, source: 'mwnf3' }] })
    expect(loadTimelineCollections('galleries', dir)).toEqual([
      { collection_id: DIA, source: 'mwnf3' },
      { collection_id: SH, source: 'sharing_history' },
    ])
  })

  it('refuses an entry that is not a UUID with a known source', () => {
    write({ timeline_collections: [{ collection_id: 'mwnf3:hcr', source: 'mwnf3' }] })
    expect(() => loadTimelineCollections('galleries', dir)).toThrow(/timeline_collections/)
    write({ timeline_collections: [{ collection_id: SH, source: 'other' }] })
    expect(() => loadTimelineCollections('galleries', dir)).toThrow(/timeline_collections/)
  })
})
