import { describe, expect, it } from 'vitest'

import { bibliographiesByLanguage, bibliographyEntries } from '../../../shared/bibliography.mjs'
import { collectionTextExtra, withBibliographies } from '../../src/exporters/collection-exporter.js'

/**
 * M3 (pass 10): a collection's bibliography is each language's text's
 * `bibliography` column, the entries a blank line apart. Every text of the
 * collection ships them all under `extra.bibliography`, keyed by language, as
 * the package did when the importer copied the map into each text's `extra`.
 */
describe('collection bibliography', () => {
  const english = 'Hourani, Albert, *A History of the Arab Peoples*.\n\nFeldman, W.  \n  \nWright, O.'

  it('splits the column back into its entries, as written', () => {
    expect(bibliographyEntries(english)).toEqual([
      'Hourani, Albert, *A History of the Arab Peoples*.',
      'Feldman, W.  \n  \nWright, O.',
    ])
    expect(bibliographyEntries(null)).toEqual([])
    expect(bibliographyEntries('')).toEqual([])
  })

  it('ships the map on every text, in the package shape', () => {
    const map = bibliographiesByLanguage([
      { language_id: 'ara', bibliography: null },
      { language_id: 'eng', bibliography: english },
    ])
    const extra = withBibliographies({ disabled_bibliography: { eng: ['Old'] } }, map)
    expect(JSON.stringify(extra)).toBe(
      JSON.stringify({ bibliography: { eng: bibliographyEntries(english) }, disabled_bibliography: { eng: ['Old'] } })
    )
    expect(collectionTextExtra(withBibliographies(null, map), key => (key === 'eng' ? 'en' : key))).toEqual({
      bibliography: { en: bibliographyEntries(english) },
    })
  })

  it('keeps a list the importer left in extra, and leaves extra alone with no bibliography', () => {
    expect(withBibliographies({ bibliography: { fra: ['A'] } }, { eng: ['B'] })).toEqual({
      bibliography: { eng: ['B'], fra: ['A'] },
    })
    expect(withBibliographies(null, undefined)).toBeNull()
  })
})
