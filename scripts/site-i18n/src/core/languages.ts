/**
 * Legacy's language codes, decoded where they are read.
 *
 * Legacy keys a text by its own two-letter code (`translation.lang_id`,
 * `explore_pages_langs.langId`, `projectnames.lang`), which is not ISO for
 * three languages: `se` is Swedish (ISO `sv`), `ch` Chinese (`zh`), `si`
 * Slovenian (`sl`). The websites, their `locales/<lang>.json` files and
 * viewer-i18n key on ISO 639-1 codes, so a code is decoded on the way in —
 * legacy code → the inventory's ISO 639-3 id, as the importer decodes it
 * (`scripts/importer/src/utils/code-mappings.ts`, `LANGUAGE_CODE_MAP`) →
 * ISO 639-1, as the exporters convert it (`scripts/exporters/shared/iso-codes.mjs`)
 * — and nothing after this file sees a legacy code.
 *
 * The tables are copied rather than imported: the tool runs in a container
 * that mounts this directory only.
 */

/** Legacy code → ISO 639-3 id: the importer's `LANGUAGE_CODE_MAP`. */
const LEGACY_LANGUAGE_IDS: Readonly<Record<string, string>> = Object.freeze({
  ar: 'ara',
  ch: 'zho',
  cs: 'ces',
  de: 'deu',
  el: 'ell',
  en: 'eng',
  es: 'spa',
  fa: 'fas',
  fr: 'fra',
  he: 'heb',
  hr: 'hrv',
  hu: 'hun',
  it: 'ita',
  pt: 'por',
  ru: 'rus',
  se: 'swe',
  si: 'slv',
  tr: 'tur',
})

/** ISO 639-3 id → ISO 639-1 code, for the ids above: the exporters' `ISO_LANGUAGE_CODES`. */
const ISO_LANGUAGE_CODES: Readonly<Record<string, string>> = Object.freeze({
  ara: 'ar',
  ces: 'cs',
  deu: 'de',
  ell: 'el',
  eng: 'en',
  fas: 'fa',
  fra: 'fr',
  heb: 'he',
  hrv: 'hr',
  hun: 'hu',
  ita: 'it',
  por: 'pt',
  rus: 'ru',
  slv: 'sl',
  spa: 'es',
  swe: 'sv',
  tur: 'tr',
  zho: 'zh',
})

/**
 * The ISO 639-1 code of a legacy language code (`se` → `sv`). Throws for a
 * code legacy's language table does not hold: a text in an unknown language
 * cannot be filed under any locale, and dropping it would hide it.
 */
export function isoLanguage(legacyCode: string): string {
  const id = LEGACY_LANGUAGE_IDS[legacyCode.toLowerCase()]
  const code = id === undefined ? undefined : ISO_LANGUAGE_CODES[id]
  if (code === undefined) throw new Error(`Legacy language code '${legacyCode}' has no ISO 639-1 code`)
  return code
}
