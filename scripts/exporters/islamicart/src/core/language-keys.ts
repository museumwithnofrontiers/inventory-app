/**
 * Language keys inside `extra` JSON as the package writes them
 * (inventory-app#2394).
 *
 * The package keys every language by its ISO 639-1 code (`en`, `sv`,
 * `zh`), converted from the inventory's language id (`eng`, `swe`,
 * `zho`) through shared/iso-codes.mjs. #2394 moved the importers to write
 * the id into `extra`: an id becomes its ISO code, anything else (a key
 * that is no language id) stays as it is.
 */
export type LanguageKey = (key: string) => string

/**
 * `codes`: language id → ISO 639-1 code, as `buildLangCodeMap()` returns it
 * (the site's languages only). A language id the site doesn't offer becomes
 * `''`: its text isn't shipped (pass 8, N12). `languageIds`: every language id
 * the inventory knows, to tell such an id from a key that is no language.
 */
export function languageKeyer(codes: Map<string, string>, languageIds: ReadonlySet<string> = new Set()): LanguageKey {
  return key => codes.get(key) ?? (languageIds.has(key) ? '' : key)
}

/**
 * A language-keyed map with its keys as the package writes them, in their
 * order. Should a record hold one language under both spellings, the first
 * stays.
 */
export function rekeyLanguages<T>(map: Record<string, T>, key: LanguageKey): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [lang, value] of Object.entries(map)) {
    const code = key(lang)
    if (code === '') continue
    if (!(code in out)) out[code] = value
  }
  return out
}

/** `value` re-keyed when it is a language-keyed map (a plain object), else as it is. */
export function rekeyIfMap(value: unknown, key: LanguageKey): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  return rekeyLanguages(value as Record<string, unknown>, key)
}

/**
 * A map whose values are language-keyed maps (`image_captions.{image}.{lang}`,
 * `map_descriptions.map_{id}.{lang}`): each inner map re-keyed.
 */
export function rekeyNested(value: unknown, key: LanguageKey): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const out: Record<string, unknown> = {}
  for (const [name, inner] of Object.entries(value as Record<string, unknown>))
    out[name] = rekeyIfMap(inner, key)
  return out
}
