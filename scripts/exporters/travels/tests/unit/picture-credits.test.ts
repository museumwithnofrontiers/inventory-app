import { describe, expect, it } from 'vitest'
import { pictureCredits, pictureCreditsSelect } from '../../../shared/item-columns.mjs'

describe("a picture's photographer and credit (F1)", () => {
  const picture = (fields: Record<string, unknown>) => ({
    item_id: 'pic-1',
    extra: null,
    image_rights: null,
    item_columns_picture_photographer: null,
    item_columns_picture_credit: null,
    item_columns_picture_copyright: null,
    item_columns_picture_photographer_kept: 0,
    item_columns_picture_copyright_kept: 0,
    ...fields,
  })

  it("come from the image, the copyright without the importer's mark", () => {
    expect(
      pictureCredits(picture({ item_columns_picture_photographer: 'Ana', item_columns_picture_copyright: '© Museo X' }))
    ).toEqual({ photographer: 'Ana', copyright: 'Museo X' })
  })

  it("take the image's credit before its copyright", () => {
    expect(
      pictureCredits(picture({ item_columns_picture_credit: 'Wikimedia Commons', item_columns_picture_copyright: '© Museo X' }))
    ).toEqual({ photographer: null, copyright: 'Wikimedia Commons' })
  })

  it('keep the texts a row still holds when the picture keeps its own', () => {
    expect(
      pictureCredits(
        picture({
          extra: '{"photographer": "Anna", "copyright": "Museo Y"}',
          item_columns_picture_photographer: 'Ana',
          item_columns_picture_copyright: '© Museo X',
          item_columns_picture_photographer_kept: 1,
          item_columns_picture_copyright_kept: 1,
        })
      )
    ).toEqual({ photographer: 'Anna', copyright: 'Museo Y' })
  })

  it("take the row's own rights line first", () => {
    expect(
      pictureCredits(picture({ image_rights: 'Copyright image: Museo X.', item_columns_picture_copyright: '© Museo Z' }))
    ).toEqual({ photographer: null, copyright: 'Copyright image: Museo X.' })
  })

  it('select the image fields and the rights line, no legacy key', () => {
    const select = pictureCreditsSelect('it')
    expect(select).toContain("JSON_CONTAINS_PATH(ic_t.extra, 'one', '$.photographer')) AS item_columns_picture_photographer_kept")
    expect(select).toContain('it.image_rights')
    expect(select).not.toContain('backward_compatibility')
  })
})

describe("a picture's per-language credits (B7)", () => {
  const picture = (fields: Record<string, unknown>) => ({
    item_id: 'pic-1',
    extra: null,
    image_rights: null,
    item_columns_picture_photographer: 'Ana',
    item_columns_picture_credit: null,
    item_columns_picture_copyright: '© Benaki Museum',
    item_columns_picture_photographer_kept: 0,
    item_columns_picture_copyright_kept: 0,
    item_columns_picture_photographer_own: null,
    item_columns_picture_copyright_own: null,
    item_columns_picture_photographer_per_language: 0,
    item_columns_picture_copyright_per_language: 0,
    ...fields,
  })

  it("give each language only its own text, as written, not the image's", () => {
    expect(
      pictureCredits(picture({ item_columns_picture_copyright_per_language: 1, item_columns_picture_copyright_own: 'Μουσείο Μπενάκη' }))
    ).toEqual({ photographer: 'Ana', copyright: 'Μουσείο Μπενάκη' })
  })

  it('leave a language legacy left empty without a credit', () => {
    expect(pictureCredits(picture({ item_columns_picture_copyright_per_language: 1 }))).toEqual({
      photographer: 'Ana',
      copyright: null,
    })
  })

  it("keep F1's rule for a picture without per-language texts", () => {
    expect(pictureCredits(picture({}))).toEqual({ photographer: 'Ana', copyright: 'Benaki Museum' })
  })
})
