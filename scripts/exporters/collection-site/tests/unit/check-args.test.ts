import { describe, expect, it } from 'vitest'
import { parseCheckArgs } from '../../src/cli/check-args.js'

describe('parseCheckArgs', () => {
  it('reads the package directory with no other argument', () => {
    expect(parseCheckArgs(['output/site'])).toEqual({ dir: 'output/site', languages: undefined })
  })

  it('reads it before or after --languages', () => {
    expect(parseCheckArgs(['output/site', '--languages', 'eng,fra'])).toEqual({ dir: 'output/site', languages: ['eng', 'fra'] })
    expect(parseCheckArgs(['--languages', 'eng', 'output/site'])).toEqual({ dir: 'output/site', languages: ['eng'] })
  })

  it('has no directory when none is given', () => {
    expect(parseCheckArgs(['--languages', 'eng']).dir).toBeUndefined()
  })
})
