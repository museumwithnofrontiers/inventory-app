import { describe, expect, it } from 'vitest'

import { compareCatalogue, type CatalogueOrderKey } from '../../src/core/order.js'
import { exportFilename } from '../../src/core/site-rules.js'

describe('site rules moved from the website (pass 1, site pillar)', () => {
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
