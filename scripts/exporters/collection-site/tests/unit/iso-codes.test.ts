import { describe, expect, it } from 'vitest'
import { ISO_COUNTRY_CODES, ISO_LANGUAGE_CODES, isoCountryCode, isoLanguageCode } from '../../../shared/iso-codes.mjs'
import { COUNTRY_CODE_MAP } from '../../../shared/country-codes.mjs'

describe('ISO code tables', () => {
  it.each([
    ['ISO 639', ISO_LANGUAGE_CODES],
    ['ISO 3166-1', ISO_COUNTRY_CODES],
  ])('%s: three-letter keys, two-letter values, one to one', (_name, table) => {
    for (const [id, code] of Object.entries(table)) {
      expect(id).toMatch(/^[a-z]{3}$/)
      expect(code).toMatch(/^[a-z]{2}$/)
    }
    const codes = Object.values(table)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('converts the languages whose legacy code is not ISO to their ISO code', () => {
    expect(isoLanguageCode('eng')).toBe('en')
    expect(isoLanguageCode('swe')).toBe('sv')
    expect(isoLanguageCode('slv')).toBe('sl')
    expect(isoLanguageCode('zho')).toBe('zh')
  })

  it('refuses a language with no ISO 639-1 code', () => {
    expect(() => isoLanguageCode('xyz')).toThrow(/no ISO 639-1 code/)
  })

  it('converts the countries whose legacy code is not ISO to their ISO code', () => {
    expect(isoCountryCode('jor')).toBe('jo')
    expect(isoCountryCode('aus')).toBe('au')
    expect(isoCountryCode('alb')).toBe('al')
    expect(isoCountryCode('gbr')).toBe('gb')
    expect(isoCountryCode('pse')).toBe('ps')
  })

  it("gives no code for the inventory's ids that are no ISO country", () => {
    expect(isoCountryCode('xxx')).toBeNull()
    expect(isoCountryCode('zzz')).toBeNull()
  })

  it('holds every ISO country the legacy map names', () => {
    const iso = Object.values(COUNTRY_CODE_MAP).filter(id => id !== 'xxx' && id !== 'zzz')
    for (const id of iso) expect(isoCountryCode(id), id).not.toBeNull()
  })
})
