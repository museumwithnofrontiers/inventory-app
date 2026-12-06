/**
 * An itinerary's main picture as its cover (pass 8, D5).
 *
 * Legacy's `tr_itineraries.path` is the picture its itinerary list shows for
 * each itinerary. Most often it is the file of one of the itinerary's own
 * monument pictures (`tr_monuments_pictures.path`). The importer then points
 * the itinerary's `cover_item_id` at that picture item instead of copying the
 * file into the itinerary's images, where the gallery showed it a second time.
 * A main picture that is no monument picture of the itinerary stays an image
 * of the itinerary, as before.
 */

/** A language row of tr_itineraries that carries a main picture. */
export interface MainPictureRow {
  project_id: string;
  country: string;
  trail_id: number;
  number: string;
  lang: string;
  path: string;
}

/** One picture of tr_monuments_pictures (a language row, or one per picture). */
export interface MonumentPictureRow {
  project_id: string;
  country: string;
  trail_id: number;
  itinerary_id: string;
  location_id: string;
  number: string;
  type: string;
  image_number: number;
  path: string;
}

const itineraryKeyOf = (project: string, country: string, trail: number, itinerary: string) =>
  `${project}:${country}:${trail}:${itinerary}`.toLowerCase();

/** The legacy key of an itinerary, as the itinerary importer writes it. */
export function itineraryBackwardCompatibility(main: MainPictureRow): string {
  return `mwnf3_travels:itinerary:${main.project_id}:${main.country}:${main.trail_id}:${main.number}`;
}

/** The legacy key of a monument picture item, as the monument picture importer writes it. */
export function monumentPictureBackwardCompatibility(picture: MonumentPictureRow): string {
  return `mwnf3_travels:monument_picture:${picture.project_id}:${picture.country}:${picture.trail_id}:${picture.itinerary_id}:${picture.location_id}:${picture.number}:${picture.type || '_'}:${picture.image_number}`;
}

/**
 * One main picture per distinct (itinerary, path): the language rows repeat
 * the same file, so each file is taken once, in the rows' order.
 */
export function itineraryMainPictures(rows: MainPictureRow[]): MainPictureRow[] {
  const seen = new Set<string>();
  const out: MainPictureRow[] = [];
  for (const row of rows) {
    const trimmed = row.path?.trim();
    if (!trimmed) continue;
    const key = `${row.project_id}:${row.country}:${row.trail_id}:${row.number}:${trimmed.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...row, path: trimmed });
  }
  return out;
}

export interface ItineraryCover {
  main: MainPictureRow;
  picture: MonumentPictureRow;
}

/**
 * Each itinerary's cover: its first main picture (in the rows' order) whose
 * file is one of the itinerary's monument pictures, with the first such
 * picture in the given order. Keyed by `itineraryBackwardCompatibility`.
 * Files are compared trimmed and case-insensitively, like the image keys.
 */
export function itineraryCovers(
  mains: MainPictureRow[],
  pictures: MonumentPictureRow[]
): Map<string, ItineraryCover> {
  const byFile = new Map<string, MonumentPictureRow>();
  for (const picture of pictures) {
    const file = picture.path?.trim().toLowerCase();
    if (!file) continue;
    const key = `${itineraryKeyOf(picture.project_id, picture.country, picture.trail_id, picture.itinerary_id)}:${file}`;
    if (!byFile.has(key)) byFile.set(key, picture);
  }
  const covers = new Map<string, ItineraryCover>();
  for (const main of itineraryMainPictures(mains)) {
    const itinerary = itineraryBackwardCompatibility(main);
    if (covers.has(itinerary)) continue;
    const picture = byFile.get(
      `${itineraryKeyOf(main.project_id, main.country, main.trail_id, main.number)}:${main.path.toLowerCase()}`
    );
    if (picture) covers.set(itinerary, { main, picture });
  }
  return covers;
}

/** True when `main` is the picture its itinerary takes as cover (so it is not copied). */
export function isItineraryCover(
  main: MainPictureRow,
  covers: Map<string, ItineraryCover>
): boolean {
  const cover = covers.get(itineraryBackwardCompatibility(main));
  return cover !== undefined && cover.main.path.toLowerCase() === main.path.trim().toLowerCase();
}

/** The SQL of the main picture rows. */
export const MAIN_PICTURES_SQL = `SELECT project_id, country, trail_id, number, lang, path
   FROM mwnf3_travels.tr_itineraries
  WHERE path IS NOT NULL AND TRIM(path) <> ''
  ORDER BY project_id, country, trail_id, number, lang`;

/** The SQL of the monument pictures, one row per picture, in legacy's order. */
export const MONUMENT_PICTURES_SQL = `SELECT DISTINCT project_id, country, trail_id, itinerary_id, location_id, number, type, image_number, path
   FROM mwnf3_travels.tr_monuments_pictures
  WHERE path IS NOT NULL AND TRIM(path) <> ''
  ORDER BY project_id, country, trail_id, itinerary_id, location_id, number, type, image_number, path`;
