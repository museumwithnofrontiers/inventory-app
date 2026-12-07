/**
 * Per-language picture files (M4, pass 10).
 *
 * A legacy picture table keyed by language (Travels' tr_trails_pictures and
 * tr_itineraries_pictures) holds one row per language of a picture. Most
 * pictures repeat one file on every row; Travels' trail covers and maps and
 * its itinerary sketches have a file of their own per language
 * (`trails/iam/it/1/covers/de/1.jpg`, `.../covers/en/1.jpg`), and legacy shows
 * the page language's. The importer used to keep the first row's file only.
 *
 * `pictureVariants` splits a picture's language rows into the images the
 * model keeps: one per distinct file. A file every row shares serves every
 * language (no language). A file of one language keeps that language. A file
 * that several languages share, but not all (no legacy picture does that),
 * keeps the first of them, and `sharedBy` names the others so the importer can
 * say so.
 */

export interface LanguagePictureRow {
  lang: string;
  path: string;
}

export interface PictureVariant<T extends LanguagePictureRow> {
  /** The file, as the first of its rows writes it (the image key is built on it). */
  path: string;
  /** The legacy language code of the file, or null when every row shares it. */
  lang: string | null;
  /** Its language rows (captions, copyright), in the given order. */
  rows: T[];
  /** The other languages whose rows share this file, when it has a language. */
  sharedBy: string[];
}

export function pictureVariants<T extends LanguagePictureRow>(rows: T[]): PictureVariant<T>[] {
  const files = new Map<string, T[]>();
  for (const row of rows) {
    const file = row.path?.trim();
    if (!file) continue;
    const key = file.toLowerCase();
    files.set(key, [...(files.get(key) ?? []), row]);
  }
  if (files.size === 0) return [];
  if (files.size === 1) {
    const only = [...files.values()][0]!;
    return [{ path: only[0]!.path, lang: null, rows: only, sharedBy: [] }];
  }
  return [...files.values()].map((fileRows) => {
    const langs = fileRows.map((r) => r.lang);
    return {
      path: fileRows[0]!.path,
      lang: langs[0]!,
      rows: fileRows,
      sharedBy: langs.slice(1),
    };
  });
}
