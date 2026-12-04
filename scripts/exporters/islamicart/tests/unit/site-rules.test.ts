import { describe, expect, it } from 'vitest'

import { compareCatalogue, type CatalogueOrderKey } from '../../src/core/order.js'
import { exportFilename, showsCountry } from '../../src/core/site-rules.js'

describe('site rules moved from the website (pass 1, site pillar)', () => {
  const record = (type: string, country_id: string | null, partner_id: string | null, mwnf_reference: string | null) => ({
    type,
    country_id,
    partner_id,
    mwnf_reference,
  })

  it('names the country, except for the Palestinian museum’s objects and the listed Palestinian monuments', () => {
    expect(showsCountry(record('object', 'pse', '325b7505-1527-5442-99ea-6a40f8c43d3f', null))).toBe(false)
    expect(showsCountry(record('object', 'pse', 'another-partner', null))).toBe(true)
    expect(showsCountry(record('monument', 'pse', null, 'PA 05'))).toBe(false)
    expect(showsCountry(record('monument', 'pse', null, 'PA 12'))).toBe(true)
    expect(showsCountry(record('object', 'jor', '325b7505-1527-5442-99ea-6a40f8c43d3f', null))).toBe(true)
  })

  it('names the Word export by the record’s type and id', () => {
    expect(exportFilename({ type: 'object', id: 'abc' })).toBe('object_abc')
  })

  it('orders the catalogue by start date (none first), project, country, holder and name', () => {
    const key = (id: string, start: number | null, rank: number, country: string, partner: string, name: string): CatalogueOrderKey => ({
      id,
      start_date: start,
      project_rank: rank,
      country_id: country,
      partner_name: partner,
      internal_name: name,
    })
    const keys = [
      key('late', 1500, 0, 'egy', 'A', 'x'),
      key('epm', 900, 1, 'egy', 'A', 'x'),
      key('isl-tun', 900, 0, 'tun', 'A', 'x'),
      key('undated', null, 1, 'zzz', 'Z', 'z'),
      key('isl-egy', 900, 0, 'egy', 'B', 'x'),
    ]
    expect([...keys].sort(compareCatalogue).map(k => k.id)).toEqual(['undated', 'isl-egy', 'isl-tun', 'epm', 'late'])
  })
})
