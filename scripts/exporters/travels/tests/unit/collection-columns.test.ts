import { describe, expect, it } from 'vitest'
import {
  COLLECTION_COLUMN_FIELDS,
  collectionColumnFields,
  collectionColumnFieldsSelect,
} from '../../../shared/collection-columns.mjs'

describe('collectionColumnFields', () => {
  it('gives each column that holds a text under its own name, extra untouched', () => {
    const row = { extra: { author: 'x' }, subtitle: 'S', introduction: '', duration: null, cover_caption: 'C' }
    expect(collectionColumnFields(row)).toEqual({ subtitle: 'S', cover_caption: 'C' })
    expect(row.extra).toEqual({ author: 'x' })
    expect(collectionColumnFieldsSelect('ct')).toBe('ct.subtitle, ct.introduction, ct.duration, ct.cover_caption')
    expect(COLLECTION_COLUMN_FIELDS).toEqual(['subtitle', 'introduction', 'duration', 'cover_caption'])
  })
})
