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
      { id: 'che', code: 'sw', iso_code: 'ch', internal_name: 'Switzerland' },
      { id: 'pse', code: 'pa', iso_code: 'ps', internal_name: 'Palestine' },
    ])
  })
})
