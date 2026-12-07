/**
 * Publications (legacy "books", mwnf3.bookbase + mwnf3.books): the pure
 * mappings phase 12 applies. See the M14 proposal, part 2 and part 4.
 *
 * - bookbase is the work → publications
 * - books is one version (language × publisher × format × edition) → publication_editions
 * - a work's texts in one language come from its reference edition → publication_translations
 */

/** Legacy books_category_names ids → PublicationCategory. 1 ("MWNF BOOKS") is not a kind. */
export const CATEGORY_BY_LEGACY_ID: Record<number, string> = {
  2: 'virtual-museum',
  3: 'exhibition-trail',
  4: 'educational',
  5: 'other',
  6: 'gallery',
};

/**
 * Works legacy files under two categories, given one by Pascal (D-P3, #2517):
 * 48 "MWNF Educational Guide" and 53 "Architectural Guide Tunis".
 */
export const CATEGORY_OVERRIDES: Record<number, string> = {
  48: 'educational',
  53: 'other',
};

export function publicationCategory(bookId: number, legacyCategoryIds: number[]): string | null {
  const override = CATEGORY_OVERRIDES[bookId];
  if (override) return override;
  const kinds = [
    ...new Set(
      legacyCategoryIds
        .map((id) => CATEGORY_BY_LEGACY_ID[Number(id)])
        .filter((kind): kind is string => !!kind)
    ),
  ];
  return kinds.length === 1 ? kinds[0]! : null;
}

/** Legacy books.type → PublicationFormat. */
export const FORMAT_BY_LEGACY_TYPE: Record<string, string> = {
  book: 'print',
  digp: 'print-on-demand',
  ebook: 'ebook',
};

const FORMAT_RANK: Record<string, number> = { book: 0, digp: 1, ebook: 2 };

export function toInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const match = /\d+/.exec(String(value));
  return match ? Number(match[0]) : null;
}

/** The legacy columns of one books row that phase 12 reads. */
export interface LegacyEdition {
  book_id: number;
  lang_id: string;
  type: string;
  edition: string | null;
  publisher_id: number | null;
  publish_year: string | null;
  title: string | null;
  subtitle: string | null;
  description1: string | null;
  description2: string | null;
  author: string | null;
  photographer: string | null;
  local_coordinator: string | null;
  remarks1: string | null;
  remarks2: string | null;
  [column: string]: unknown;
}

export function editionBackwardCompat(row: {
  book_id: number;
  lang_id: string;
  publisher_id: number | null;
  type: string;
  edition: string | null;
}): string {
  return `mwnf3:books:${row.book_id}:${row.lang_id}:${row.publisher_id ?? ''}:${row.type}:${toInt(row.edition) ?? ''}`;
}

/**
 * The edition whose texts a work's translation carries: the most recent
 * publish year in that language; print before print-on-demand before e-book
 * on a tie.
 */
export function pickReferenceEdition<T extends LegacyEdition>(rows: T[]): T | null {
  if (rows.length === 0) return null;
  return [...rows].sort((a, b) => {
    const year = (toInt(b.publish_year) ?? 0) - (toInt(a.publish_year) ?? 0);
    if (year !== 0) return year;
    const rank = (FORMAT_RANK[a.type] ?? 9) - (FORMAT_RANK[b.type] ?? 9);
    if (rank !== 0) return rank;
    return (toInt(b.edition) ?? 0) - (toInt(a.edition) ?? 0);
  })[0]!;
}

/**
 * Translation columns ← legacy books columns: a work's translation reads its
 * reference edition's row, a version's own texts (M6) read its own row.
 */
export const TRANSLATION_FIELDS = {
  title: 'title',
  subtitle: 'subtitle',
  description: 'description2',
  introduction: 'description1',
  author_credit: 'author',
  photography_credit: 'photographer',
  coordination_credit: 'local_coordinator',
  note: 'remarks1',
} as const;

const TEXT_COLUMNS = [
  'title',
  'subtitle',
  'description1',
  'description2',
  'author',
  'photographer',
  'local_coordinator',
  'remarks1',
  'remarks2',
] as const;

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

/** A translation's fields, from one legacy row (the reference edition's, or a version's own). */
export function translationTexts(row: LegacyEdition): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [field, column] of Object.entries(TRANSLATION_FIELDS)) {
    out[field] = text(row[column]);
  }
  return out;
}

/** A translation's residual column (remarks2), under its own key. */
export function translationExtra(row: LegacyEdition): Record<string, string> | null {
  const remarks2 = text(row.remarks2);
  return remarks2 ? { remarks_2: remarks2 } : null;
}

/** A version's own texts (M6): its translation's fields and residual columns. */
export interface EditionTexts {
  texts: Record<string, string | null>;
  extra: Record<string, string> | null;
}

/**
 * A version's own texts (M6, pass 10), as its legacy row has them, when any
 * of its text columns differs from its book's reference edition; null for
 * the reference edition and for a version whose texts are its book's. They
 * are written whole, not as a difference: a field the row leaves empty is
 * null, and that version's page shows nothing there.
 */
export function editionTexts(edition: LegacyEdition, reference: LegacyEdition): EditionTexts | null {
  if (edition === reference) return null;
  const differs = TEXT_COLUMNS.some((column) => text(edition[column]) !== text(reference[column]));
  if (!differs) return null;
  return { texts: translationTexts(edition), extra: translationExtra(edition) };
}

/**
 * What legacy wrote after a count's number (pass 11, decided 2026-12-07):
 * "868 + a DVD with 55,000 supplementary digital images" (3 versions) →
 * "A DVD with 55,000 supplementary digital images". The count column keeps
 * the number (toInt); the rest is a sentence of the version's note, as legacy
 * writes it, its first letter capitalised as a sentence starts. Nothing for a
 * count that is only a number.
 */
export function countRemainders(edition: LegacyEdition): string[] {
  const out: string[] = [];
  for (const column of ['count_pages', 'count_images', 'count_plans']) {
    const raw = text(edition[column]);
    if (raw === null || /^\d+$/.test(raw)) continue;
    const rest = raw.replace(/^\d+\s*\+?\s*/, '').trim();
    if (rest !== '') out.push(rest.charAt(0).toUpperCase() + rest.slice(1));
  }
  return out;
}

/** A note with these sentences after it, each a paragraph of its own. */
export function noteWith(note: string | null, sentences: string[]): string | null {
  const paragraphs = [note, ...sentences].filter((p): p is string => !!p);
  return paragraphs.length > 0 ? paragraphs.join('\n\n') : null;
}

/**
 * A version's own texts (M6) with what legacy wrote after its counts in its
 * note (countRemainders): a version whose texts are its book's gets its own,
 * as its row has them (the same as its book's), for that note to be its own.
 * Null for a version with neither.
 */
export function editionOwnTexts(edition: LegacyEdition, reference: LegacyEdition): EditionTexts | null {
  const remainders = countRemainders(edition);
  const own =
    editionTexts(edition, reference) ??
    (remainders.length > 0
      ? { texts: translationTexts(edition), extra: translationExtra(edition) }
      : null);
  if (!own || remainders.length === 0) return own;
  return { ...own, texts: { ...own.texts, note: noteWith(own.texts.note ?? null, remainders) } };
}

/** The "get it from" shop links (D-P8: kept in extra.shop_links, not modelled). */
export function shopLinks(
  row: Record<string, unknown>
): Array<{ name: string | null; url: string }> | null {
  const links: Array<{ name: string | null; url: string }> = [];
  for (let n = 1; n <= 10; n++) {
    const suffix = String(n).padStart(2, '0');
    const url = text(row[`get_from_url_${suffix}`]);
    if (url) links.push({ name: text(row[`get_from_name_${suffix}`]), url });
  }
  return links.length > 0 ? links : null;
}

/** bookbase.ref_trail "IAM;pt;1" → the Travels trail key. */
export function refTrailBackwardCompat(refTrail: string | null | undefined): string | null {
  const value = text(refTrail);
  if (!value) return null;
  const [project, country, number] = value.split(';').map((p) => p.trim());
  if (!project || !country || !number || !/^\d+$/.test(number)) return null;
  return `mwnf3_travels:trail:${project}:${country.toLowerCase()}:${Number(number)}`;
}

/** A catalogue code: one trail book in one language ("IAM_JO_EN_001"). */
export interface CatalogueCode {
  code: string;
  trailBackwardCompat: string;
  language: string;
}

/**
 * Parses an object's or monument's `linkcatalogs`: up to three codes separated
 * by ";", with legacy's typos (O for 0, a trailing "."). Free-text citations
 * are not codes and are left alone.
 */
export function parseCatalogueCodes(value: string | null | undefined): {
  codes: CatalogueCode[];
  unparsed: string[];
} {
  const codes: CatalogueCode[] = [];
  const unparsed: string[] = [];
  const raw = text(value);
  if (!raw) return { codes, unparsed };
  for (const part of raw.split(';')) {
    const candidate = part.trim().replace(/\.+$/, '');
    if (!candidate) continue;
    const match = /^([A-Za-z]{3})_([A-Za-z]{2})_([A-Za-z]{2})_([0-9Oo]{1,3})$/.exec(candidate);
    if (!match) {
      if (/^[A-Za-z]{3}_/.test(candidate)) unparsed.push(candidate);
      continue;
    }
    const [, project, country, language, numberText] = match;
    const number = Number(numberText!.replace(/[Oo]/g, '0'));
    codes.push({
      code: candidate.toUpperCase(),
      trailBackwardCompat: `mwnf3_travels:trail:${project!.toUpperCase()}:${country!.toLowerCase()}:${number}`,
      language: language!.toLowerCase(),
    });
  }
  return { codes, unparsed };
}
