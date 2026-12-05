/** Types of `item-columns.mjs`. */

export const ITEM_TRANSLATION_COLUMNS: readonly {
  readonly key: string
  readonly column: string
  readonly values?: Readonly<Record<string, string>>
  readonly sources?: readonly string[]
}[]

export function itemColumnsSelect(alias: string): string

export function withItemTranslationColumns(extra: unknown, row: Record<string, unknown>): unknown

export function restoreItemColumns<T extends { extra?: unknown }>(rows: T[]): T[]

export function pictureCreditsSelect(alias: string): string

export function pictureCredits(row: Record<string, unknown>): { photographer: string | null; copyright: string | null }

export const ITEM_COLUMN_FIELDS: readonly string[]

export function itemColumnFieldsSelect(alias: string): string

export function itemColumnFields(row: Record<string, unknown>): Record<string, string>

export function dropItemColumnFields<T>(rows: T[]): T[]
