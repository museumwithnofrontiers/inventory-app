/** Types of `placement-translations.mjs`. */

export const PLACEMENT_TEXT_FIELDS: readonly string[]

export function placementTextsSelect(alias: string): string

export function placementTexts(row: Record<string, unknown>): Record<string, Record<string, string>>

export function dropPlacementTexts<T>(rows: T[]): T[]
