import { describe, expect, it } from 'vitest'

import { languageKeyer, rekeyLanguages } from '../../src/core/language-keys.js'
import { contactPerson } from '../../src/exporters/partner-exporter.js'
import { ownLinkContext } from '../../../shared/link-context.mjs'

// Pass 8, N12: only the site's languages ship. A language id the site doesn't
// offer becomes '' and is left out; a key that is no language stays.
describe('the site languages only', () => {
  const key = languageKeyer(new Map([['eng', 'en']]), new Set(['eng', 'hrv', 'heb']))

  it('keys a site language by its ISO code and drops another language', () => {
    expect(key('eng')).toBe('en')
    expect(key('hrv')).toBe('')
    expect(key('map_1')).toBe('map_1')
  })

  it('leaves a dropped language out of a re-keyed map', () => {
    expect(rekeyLanguages({ eng: 'a', heb: 'b', note: 'c' }, key)).toEqual({ en: 'a', note: 'c' })
  })
})

// The link-context rule, shared by every exporter that ships related items.
describe('ownLinkContext', () => {
  it('keeps links with no context, in the site contexts or in the default context', () => {
    const { sql, params } = ownLinkContext('iil.context_id', ['c1', 'c2'])
    expect(sql).toBe(
      '(iil.context_id IS NULL OR iil.context_id IN (?, ?) OR iil.context_id IN (SELECT id FROM contexts WHERE is_default = 1))'
    )
    expect(params).toEqual(['c1', 'c2'])
  })

  it('with no site context, keeps the default context and none', () => {
    expect(ownLinkContext('l.context_id', []).sql).toBe(
      '(l.context_id IS NULL OR l.context_id IN (SELECT id FROM contexts WHERE is_default = 1))'
    )
  })
})

// E3: a contact person's fields in a fixed order, not MySQL's JSON key order.
describe('contactPerson', () => {
  it('lists the fields it has in name, title, email, phone, fax order', () => {
    const person = contactPerson({ name: 'A', title: null, email: 'a@example.org', phone: '1', fax: null } as never)
    expect(Object.keys(person!)).toEqual(['name', 'email', 'phone'])
  })
})
