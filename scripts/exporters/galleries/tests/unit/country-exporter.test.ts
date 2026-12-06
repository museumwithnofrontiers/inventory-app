import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CountryExporter } from '../../src/exporters/country-exporter.js'
import { LANGUAGES, context, fakeDb, tempDir } from './support.js'

describe('CountryExporter', () => {
  let out: ReturnType<typeof tempDir>
  beforeEach(() => {
    out = tempDir()
  })
  afterEach(() => out.cleanup())

  it("ships each country's ISO-2 code, derived from its ISO-3 id, beside the legacy code (pass 1)", async () => {
    const db = fakeDb([
      LANGUAGES,
      [/FROM partners WHERE project_id = \?/, () => [{ id: 'swiss' }, { id: 'jerusalem' }]],
      [/SELECT DISTINCT country_id FROM partners/, () => [{ country_id: 'che' }, { country_id: 'pse' }]],
      [/SELECT DISTINCT country_id FROM timelines/, () => []],
      [
        /FROM countries WHERE id IN/,
        () => [
          { id: 'che', internal_name: 'Switzerland', backward_compatibility: 'sw' },
          { id: 'pse', internal_name: 'Palestine', backward_compatibility: 'pa' },
        ],
      ],
      [/FROM country_translations/, () => []],
    ])

    await new CountryExporter(context(db, out.dir)).export()

    expect(out.read('countries.json')).toEqual([
      { id: 'che', backward_compatibility: 'sw', iso_code: 'ch', internal_name: 'Switzerland' },
      { id: 'pse', backward_compatibility: 'pa', iso_code: 'ps', internal_name: 'Palestine' },
    ])
  })

  it("adds the hub's objects' and the country timelines' countries (pass 3, A3)", async () => {
    const db = fakeDb([
      LANGUAGES,
      [/FROM partners WHERE project_id = \?/, () => [{ id: 'swiss' }]],
      [/SELECT DISTINCT country_id FROM partners/, () => [{ country_id: 'che' }]],
      [/SELECT DISTINCT country_id FROM items/, () => [{ country_id: 'che' }, { country_id: 'aut' }]],
      [/SELECT DISTINCT country_id FROM timelines/, () => [{ country_id: 'egy' }]],
      [
        /FROM countries WHERE id IN/,
        params => (params as string[]).map(id => ({ id, internal_name: id, backward_compatibility: id.slice(0, 2) })),
      ],
      [/FROM country_translations/, () => []],
    ])
    const ctx = { ...context(db, out.dir), memberItemIds: ['bordino'] }

    await new CountryExporter(ctx).export()

    expect((out.read('countries.json') as { id: string; iso_code: string }[]).map(c => [c.id, c.iso_code])).toEqual([
      ['aut', 'at'],
      ['che', 'ch'],
      ['egy', 'eg'],
    ])
  })
})
