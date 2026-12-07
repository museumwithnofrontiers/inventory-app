/** Types of `item-columns.mjs`. */

export function pictureCreditsSelect(alias: string): string

export function pictureCredits(row: Record<string, unknown>): { photographer: string | null; copyright: string | null }

export const ITEM_COLUMN_FIELDS: readonly string[]

export function itemColumnFieldsSelect(alias: string): string

export function itemColumnFields(row: Record<string, unknown>): Record<string, string>

export function dropItemColumnFields<T>(rows: T[]): T[]
