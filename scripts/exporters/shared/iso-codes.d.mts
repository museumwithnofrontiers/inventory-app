/** Types of `iso-codes.mjs`. */

export const ISO_LANGUAGE_CODES: Readonly<Record<string, string>>

export const ISO_COUNTRY_CODES: Readonly<Record<string, string>>

export function isoLanguageCode(id: string): string

export function isoCountryCode(id: string): string | null

export const PUBLISHED_LANGUAGES: readonly string[]

export function publishedLanguageCodes(): Map<string, string>

export function isoLanguageSql(column: string): string
