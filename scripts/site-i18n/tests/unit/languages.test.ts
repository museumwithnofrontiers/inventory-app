import { describe, expect, it } from 'vitest'

import { isoLanguage } from '../../src/core/languages.js'

describe('legacy language codes', () => {
  it('come out as ISO 639-1 codes', () => {
    expect(isoLanguage('en')).toBe('en')
    expect(isoLanguage('ar')).toBe('ar')
    expect(isoLanguage('se')).toBe('sv')
    expect(isoLanguage('ch')).toBe('zh')
    expect(isoLanguage('si')).toBe('sl')
    expect(isoLanguage('SE')).toBe('sv')
  })

  it('an unknown code is refused rather than filed under a locale', () => {
    expect(() => isoLanguage('xx')).toThrow(/no ISO 639-1 code/)
  })
})
