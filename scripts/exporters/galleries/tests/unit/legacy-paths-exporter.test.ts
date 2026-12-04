import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  LegacyPathsExporter,
  itemLegacyPath,
  partnerLegacyPath,
} from '../../src/exporters/legacy-paths-exporter.js'
import { context, fakeDb, tempDir } from './support.js'

describe('legacy address segments', () => {
  it("cuts a partner's address out of its key", () => {
    expect(partnerLegacyPath('mwnf3:museums:Mus07:be')).toBe('be/Mus07')
    expect(partnerLegacyPath('mwnf3_sharing_history:sh_partners:12')).toBeNull()
    expect(partnerLegacyPath(null)).toBeNull()
  })

  it("cuts an object's address out of its key, and only an object's", () => {
    expect(itemLegacyPath('mwnf3:objects:GALLERIES:sw:Mus01:14')).toBe('GALLERIES/sw/Mus01/14')
    expect(itemLegacyPath('mwnf3:monuments:ISL:jo:Mon01:3')).toBeNull()
    expect(itemLegacyPath('mwnf3:objects:GALLERIES:sw:Mus01')).toBeNull()
    expect(itemLegacyPath(null)).toBeNull()
  })
})

describe('LegacyPathsExporter', () => {
  let out: ReturnType<typeof tempDir>
  beforeEach(() => {
    out = tempDir()
  })
  afterEach(() => out.cleanup())

  it("maps the package's partners and objects by their legacy addresses", async () => {
    const db = fakeDb([
      [/FROM partners WHERE project_id = \?/, () => [{ id: 'swiss' }, { id: 'panel-made' }]],
      [
        /FROM partners\s+WHERE id IN/,
        () => [
          { id: 'swiss', backward_compatibility: 'mwnf3:museums:Mus07:ch' },
          { id: 'panel-made', backward_compatibility: null },
        ],
      ],
      [
        /FROM items\s+WHERE id IN/,
        () => [
          { id: 'item-1', backward_compatibility: 'mwnf3:objects:GALLERIES:ch:Mus07:2' },
          { id: 'item-2', backward_compatibility: 'mwnf3:objects:GALLERIES:ch:Mus07:10' },
        ],
      ],
    ])
    const result = await new LegacyPathsExporter({
      ...context(db, out.dir),
      memberItemIds: ['item-1', 'item-2'],
    }).export()

    expect(result).toEqual({ file: 'legacy_paths.json', count: 3 })
    expect(out.read('legacy_paths.json')).toEqual({
      partners: { 'ch/Mus07': 'swiss' },
      items: { 'GALLERIES/ch/Mus07/10': 'item-2', 'GALLERIES/ch/Mus07/2': 'item-1' },
    })
  })
})
