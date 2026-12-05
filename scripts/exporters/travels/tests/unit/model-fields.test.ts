import { describe, expect, it } from 'vitest'
import { dropItemColumnFields, ITEM_COLUMN_FIELDS, itemColumnFields, itemColumnFieldsSelect } from '../../../shared/item-columns.mjs'
import { dropPartnerContacts, partnerContacts, partnerContactsSelect } from '../../../shared/partner-columns.mjs'
import { dropPlacementTexts, PLACEMENT_TEXT_FIELDS, placementTexts, placementTextsSelect } from '../../../shared/placement-translations.mjs'
import { VISIT_INFORMATION_COLUMN, visitInformationFields } from '../../../shared/visit-information.mjs'

describe('model-based fields (pass 6): no legacy key selected or read', () => {
  it('selects no backward_compatibility anywhere', () => {
    for (const sql of [itemColumnFieldsSelect('it'), partnerContactsSelect('pt'), placementTextsSelect('ci')]) {
      expect(sql).not.toMatch(/backward_compatibility/)
    }
    expect(PLACEMENT_TEXT_FIELDS).not.toContain('backward_compatibility')
    expect(ITEM_COLUMN_FIELDS).not.toContain('alternate_name')
  })

  it('itemColumnFields: the columns that hold a text, and the catalogue link', () => {
    const row = {
      short_description: 'Short',
      author_credit: 'A. Author',
      materials: '',
      history: null,
      image_rights: '© X',
      item_columns_catalogue_link: 'https://c.example/1',
      extra: { photographer: 'kept' },
    }
    expect(itemColumnFields(row)).toEqual({
      short_description: 'Short',
      author_credit: 'A. Author',
      image_rights: '© X',
      catalogue_link: 'https://c.example/1',
    })
    expect(row.extra).toEqual({ photographer: 'kept' })
    const [dropped] = dropItemColumnFields([{ ...row, id: 'i1' }])
    expect(dropped).toEqual({ id: 'i1', extra: { photographer: 'kept' } })
  })

  it('visitInformationFields: the model names, no legacy keys', () => {
    const row = { [VISIT_INFORMATION_COLUMN]: JSON.stringify({ how_to_reach: 'Bus 1', practical_information: 'Info', address: 'Street', phone: '', fax: null }) }
    expect(visitInformationFields(row)).toEqual({ how_to_reach: 'Bus 1', practical_information: 'Info', address: 'Street' })
    expect(visitInformationFields({})).toEqual({})
  })

  it('partnerContacts: every contact in display order, only its fields', () => {
    const row = {
      partner_columns_contacts: JSON.stringify([
        { order: 2, name: 'B', title: null, email: 'b@x', phone: null, fax: null },
        { order: 1, name: 'A', title: 'Curator', email: null, phone: '1', fax: null },
        { order: 3, name: null, title: null, email: null, phone: null, fax: null },
      ]),
    }
    expect(partnerContacts(row)).toEqual([{ name: 'A', title: 'Curator', phone: '1' }, { name: 'B', email: 'b@x' }])
    expect(partnerContacts({ partner_columns_contacts: null })).toEqual([])
    expect(dropPartnerContacts([{ ...row, id: 'p' }])).toEqual([{ id: 'p' }])
  })

  it('placementTexts: by language, the model names, no legacy key', () => {
    const row = {
      placement_texts: [
        { lang: 'fra', title: 'T', description: 'Desc', justification: null, caption: '' },
        { lang: 'eng', title: null, description: 'Text', curator_justification: 'Cur' },
        { lang: 'spa', title: null, description: null },
      ],
    }
    const texts = placementTexts(row)
    expect(texts).toEqual({ eng: { description: 'Text', curator_justification: 'Cur' }, fra: { title: 'T', description: 'Desc' } })
    expect(Object.keys(texts)).toEqual(['eng', 'fra'])
    expect(placementTexts({ placement_texts: null })).toEqual({})
    expect(dropPlacementTexts([{ ...row, id: 'x' }])).toEqual([{ id: 'x' }])
  })
})
