/** Types of `placement-translations.mjs`. */

export function placementTranslationsSelect(alias: string): string

export function descriptionKey(source: unknown): string

export function placementTextKeys(value: unknown, source: unknown): Record<string, unknown>

export function withPlacementTranslations(extra: unknown, row: Record<string, unknown>): unknown

export function restorePlacementTranslations<T extends { extra?: unknown }>(rows: T[]): T[]

export const PLACEMENT_TEXT_FIELDS: readonly string[]

export function placementTextsSelect(alias: string): string

export function placementTexts(row: Record<string, unknown>): Record<string, Record<string, string>>

export function dropPlacementTexts<T>(rows: T[]): T[]
