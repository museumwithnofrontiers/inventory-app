/** Types of `bibliography.mjs`. */

export const BIBLIOGRAPHY_SEPARATOR: string

export function bibliographyEntries(text: unknown): string[]

export function bibliographiesByLanguage(
  texts: ReadonlyArray<{ language_id: string; bibliography?: unknown }>
): Record<string, string[]>
