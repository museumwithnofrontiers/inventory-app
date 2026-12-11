import { describe, expect, it } from 'vitest'

import type { TranslationRow } from '../../src/core/documents.js'
import { DESCRIPTION_MAX, capText, descriptionsByItem, plainText } from '../../src/core/summary.js'

const A = 'a1111111-1111-5111-8111-111111111111'
const OWN = 'own00000-0000-5000-8000-000000000000'
const OTHER = 'oth00000-0000-5000-8000-000000000000'

const tr = (
  itemId: string,
  language: string,
  extra: Partial<TranslationRow> = {}
): TranslationRow => ({
  item_id: itemId,
  language,
  context_id: OWN,
  own_context_id: OWN,
  name: null,
  alternate_name: null,
  description: null,
  type: null,
  holder: null,
  owner: null,
  dates: null,
  location: null,
  place_of_production: null,
  provenance: null,
  method_for_datation: null,
  method_for_provenance: null,
  original_name: null,
  short_description: null,
  dynasty: null,
  artist: null,
  workshop: null,
  patrons: null,
  architects: null,
  scribe: null,
  region: null,
  history: null,
  artist_period_of_activity: null,
  keywords: null,
  materials: null,
  ...extra,
})

describe('plainText', () => {
  it('takes out Markdown markers and tags and joins the lines, keeping the words as written', () => {
    expect(plainText('**Mill**  \nA water mill.')).toBe('Mill A water mill.')
    expect(plainText('## Title\n> quoted\n- one\n- two')).toBe('Title quoted one two')
    expect(plainText('See [the minaret](https://x.test/m) and ![a view](v.jpg).')).toBe(
      'See the minaret and a view.'
    )
    expect(plainText('<p>Bowl</p><script>x</script>')).toBe('Bowl x')
    expect(plainText('2\\*3 is __six__')).toBe('2*3 is six')
    expect(plainText('*Mosque of the Sultan, Cairo*')).toBe('Mosque of the Sultan, Cairo')
    expect(plainText('Table and two chairs (*Peškuns*)')).toBe('Table and two chairs (Peškuns)')
    expect(plainText('2 * 3 * 4, snake_case_name, 5*6')).toBe('2 * 3 * 4, snake_case_name, 5*6')
    expect(plainText('  محراب\t\tمن الخشب  ')).toBe('محراب من الخشب')
  })
})

describe('capText', () => {
  it('keeps a text that fits', () => {
    expect(capText('A bowl.')).toBe('A bowl.')
    expect(capText('x'.repeat(DESCRIPTION_MAX))).toBe('x'.repeat(DESCRIPTION_MAX))
  })

  it('cuts a long text at a word, with an ellipsis, within the cap', () => {
    const text = 'word '.repeat(100).trim()
    const capped = capText(text)
    expect(Array.from(capped).length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(capped.endsWith('word…')).toBe(true)
  })

  it('counts characters, not UTF-16 units, and cuts a text with no space where it must', () => {
    const capped = capText('𝔸'.repeat(400))
    expect(Array.from(capped)).toHaveLength(DESCRIPTION_MAX)
    expect(capped.endsWith('𝔸…')).toBe(true)
  })
})

describe('descriptionsByItem', () => {
  it("takes the short description, the item's own context first", () => {
    const rows = [
      tr(A, 'en', { context_id: OTHER, short_description: 'Other site.' }),
      tr(A, 'en', { short_description: '**Own** site.' }),
    ]
    expect(descriptionsByItem(rows).get(A)?.get('en')).toBe('Own site.')
  })

  it('falls back to the start of the description of the same language, never another language', () => {
    const long = 'A long description. '.repeat(30)
    const out = descriptionsByItem([
      tr(A, 'en', { description: long }),
      tr(A, 'fr', { short_description: 'Une coupe.' }),
    ])
    expect(out.get(A)?.get('en')?.startsWith('A long description.')).toBe(true)
    expect(Array.from(out.get(A)?.get('en') ?? '').length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(out.get(A)?.get('fr')).toBe('Une coupe.')
    expect(
      descriptionsByItem([tr(A, 'ar', { name: 'محراب' })])
        .get(A)
        ?.has('ar')
    ).toBe(false)
  })
})
