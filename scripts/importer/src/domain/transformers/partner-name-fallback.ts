/**
 * Partner name fallback (#2790).
 *
 * Some legacy partners have no name rows at all, only the name on their base
 * row (museums, institutions, sh_partners). Without a translation the partner
 * has no name anywhere a site reads it. The base row's name is legacy data, so
 * it is written as the partner's translation in English, the language every
 * importer treats as the default ('en' → 'eng').
 *
 * Name rows that exist always win: the fallback is used only when none of them
 * carries a name. A base row without a name gives nothing (a data issue, #2339).
 */
export const BASE_NAME_LANG = 'en';

export function namesOrBaseName<T extends { lang: string; name?: string | null }>(
  rows: readonly T[],
  baseName: string | null | undefined,
  fromBase: (lang: string, name: string) => T
): T[] {
  if (rows.some((row) => row.name?.trim())) return [...rows];
  const name = baseName?.trim();
  return name ? [fromBase(BASE_NAME_LANG, name)] : [...rows];
}
