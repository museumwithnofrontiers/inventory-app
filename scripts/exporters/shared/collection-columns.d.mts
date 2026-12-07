/** Types of `collection-columns.mjs`. */

export const COLLECTION_COLUMN_FIELDS: readonly string[]

export function collectionColumnFieldsSelect(alias: string): string

export function collectionColumnFields(row: Record<string, unknown>): Record<string, string>
