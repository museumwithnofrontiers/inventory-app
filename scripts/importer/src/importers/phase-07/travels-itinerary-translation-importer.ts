/**
 * Travels Itinerary Translation Importer
 *
 * Creates CollectionTranslation records for each itinerary in all available languages.
 *
 * Legacy schema:
 * - mwnf3_travels.tr_itineraries (project_id, country, number, lang, trail_id, title, description, days)
 *   - One row per language
 *
 * New schema:
 * - collection_translations (collection_id, language_id, context_id, title, description, extra, ...)
 *
 * Mapping (pass 6, N4; Doc Q7 and Q8): legacy kept an itinerary's full text in
 * `description2` and showed only `description`, a shorter text, on the
 * itinerary page (233 of 421 texts have both or the full one only).
 * - The full text is the description: `description2` where it is set, else
 *   `description`. The itinerary's days are stored once, on the collection's
 *   extra.days, by TravelsItineraryImporter.
 * - The introduction: when `description2` is set, `description` (the text
 *   legacy showed); else legacy's own `introduction` column (the GPA texts).
 *   It goes to `extra.introduction`, which phase 11 moves to the
 *   `introduction` column. An introduction that repeats the full text (the
 *   same letters and digits once markup, spacing and damaged characters are
 *   set aside: 2 IAM texts, 12 of the 14 GPA texts) is no introduction and is
 *   not stored (Q8).
 * - A text with both a shorter `description` and its own `introduction`
 *   would have two introductions: nothing is merged, the text keeps the old
 *   mapping (`description` → description, `description2` → extra.description_2,
 *   `introduction` → extra.introduction) and is reported. Legacy has none.
 * - author, prepared_by → extra (author, prepared_by), each only when set.
 *
 * Dependencies:
 * - TravelsContextImporter
 * - TravelsItineraryImporter (must run first)
 * - LanguageImporter (for language lookup)
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';

/**
 * Legacy itinerary translation structure
 */
interface LegacyItineraryTranslation {
  project_id: string;
  country: string;
  number: string;
  lang: string;
  trail_id: number;
  title: string;
  description: string | null;
  description2: string | null;
  author: string | null;
  introduction: string | null;
  prepared_by: string | null;
}

type ItineraryTextColumns = Pick<
  LegacyItineraryTranslation,
  'description' | 'description2' | 'author' | 'introduction' | 'prepared_by'
>;

/** A text as stored: trimmed, null when empty. */
const textOf = (raw: string | null | undefined): string | null => raw?.trim() || null;

/**
 * The letters and digits of a text, lower-cased, once its markup, spacing,
 * punctuation and any character outside ASCII are set aside: what is left of
 * legacy's copies of one text after its encoding damage (`â` for `’`,
 * dropped accented letters) and its different line breaks.
 */
function lettersOf(text: string): string {
  // Read only to compare two texts, never stored: the letters outside markup.
  let letters = '';
  let inTag = false;
  for (const char of text) {
    if (char === '<') inTag = true;
    else if (char === '>') inTag = false;
    else if (!inTag && /[A-Za-z0-9]/.test(char)) letters += char.toLowerCase();
  }
  return letters;
}

/**
 * Whether `introduction` repeats `full` (Q8): their letters and digits are the
 * same, or one holds the other's and differs by at most 2 % of its length (one
 * copy lost a letter, as GPA itinerary VIII's `description2` lost the "T" of
 * "The").
 */
export function repeatsFullText(introduction: string, full: string): boolean {
  const a = lettersOf(introduction);
  const b = lettersOf(full);
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length > 0 && shorter.length >= longer.length * 0.98 && longer.includes(shorter);
}

export interface ItineraryTexts {
  description: string | null;
  extra: Record<string, string> | null;
  /** Set when the text has two introductions and kept the old mapping. */
  conflict?: string;
}

/**
 * The itinerary text's description and `extra` (see the mapping above): the
 * full text as the description, the text legacy showed (or its own
 * introduction) as the introduction unless it repeats the full text, the
 * credits as written.
 */
export function itineraryTexts(legacy: ItineraryTextColumns): ItineraryTexts {
  const shown = textOf(legacy.description);
  const full = textOf(legacy.description2);
  const ownIntroduction = textOf(legacy.introduction);
  const extra: Record<string, string> = {};
  const finish = (description: string | null, conflict?: string): ItineraryTexts => {
    const author = textOf(legacy.author);
    const preparedBy = textOf(legacy.prepared_by);
    if (author) extra.author = author;
    if (preparedBy) extra.prepared_by = preparedBy;
    return {
      description,
      extra: Object.keys(extra).length > 0 ? extra : null,
      ...(conflict ? { conflict } : {}),
    };
  };

  if (full && shown && ownIntroduction && !repeatsFullText(shown, full) && !repeatsFullText(ownIntroduction, full)) {
    extra.description_2 = full;
    extra.introduction = ownIntroduction;
    return finish(shown, 'two introductions (description and introduction): old mapping kept');
  }
  const description = full ?? shown;
  const introduction = full ? (shown ?? ownIntroduction) : ownIntroduction;
  if (introduction && description && !repeatsFullText(introduction, description)) {
    extra.introduction = introduction;
  } else if (introduction && !description) {
    extra.introduction = introduction;
  }
  return finish(description);
}

export class TravelsItineraryTranslationImporter extends BaseImporter {
  private travelsContextId!: string;

  getName(): string {
    return 'TravelsItineraryTranslationImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      this.logInfo('Looking up Travels context...');

      // Get the Travels context ID
      const travelsContextBackwardCompat = 'mwnf3_travels:context';
      const travelsContextId = await this.getEntityUuidAsync(
        travelsContextBackwardCompat,
        'context'
      );

      if (!travelsContextId) {
        throw new Error(
          `Travels context not found (${travelsContextBackwardCompat}). Run TravelsContextImporter first.`
        );
      }
      this.travelsContextId = travelsContextId;

      this.logInfo('Importing itinerary translations...');

      // Query all itinerary translations
      const translations = await this.context.legacyDb.query<LegacyItineraryTranslation>(
        `SELECT project_id, country, number, lang, trail_id, title, description,
                description2, author, introduction, prepared_by
        FROM mwnf3_travels.tr_itineraries 
         ORDER BY project_id, country, trail_id, number, lang`
      );

      this.logInfo(`Found ${translations.length} itinerary translations to import`);

      for (const legacy of translations) {
        try {
          const itineraryBackwardCompat = `mwnf3_travels:itinerary:${legacy.project_id}:${legacy.country}:${legacy.trail_id}:${legacy.number}`;
          const translationBackwardCompat = `${itineraryBackwardCompat}:translation:${legacy.lang}`;

          // Get parent itinerary collection ID
          const itineraryId = await this.getEntityUuidAsync(itineraryBackwardCompat, 'collection');
          if (!itineraryId) {
            this.logWarning(`Itinerary not found for translation: ${itineraryBackwardCompat}`, {
              lang: legacy.lang,
            });
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // Get language ID from legacy code
          const languageId = await this.getLanguageIdByLegacyCodeAsync(legacy.lang);
          if (!languageId) {
            this.logWarning(`Language not found: ${legacy.lang}`, { itineraryBackwardCompat });
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // Check if translation already exists
          const existsCheck = await this.context.strategy.findByBackwardCompatibility(
            'collection_translations',
            translationBackwardCompat
          );
          if (existsCheck) {
            result.skipped++;
            this.showSkipped();
            continue;
          }

          const texts = itineraryTexts(legacy);
          if (texts.conflict) {
            this.logWarning(`Itinerary text ${translationBackwardCompat}: ${texts.conflict}`);
          }

          // Collect sample
          this.collectSample(
            'itinerary_translation',
            legacy as unknown as Record<string, unknown>,
            'success',
            `Itinerary translation ${legacy.project_id}/${legacy.country}/${legacy.trail_id}/${legacy.number}:${legacy.lang}`,
            legacy.lang
          );

          if (this.isDryRun || this.isSampleOnlyMode) {
            this.logInfo(
              `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would create itinerary translation: ${translationBackwardCompat}`
            );
            result.imported++;
            this.showProgress();
            continue;
          }

          // Write translation
          await this.context.strategy.writeCollectionTranslation({
            collection_id: itineraryId,
            language_id: languageId,
            context_id: this.travelsContextId,
            backward_compatibility: translationBackwardCompat,
            title: legacy.title || '',
            description: texts.description,
            extra: texts.extra ? JSON.stringify(texts.extra) : null,
          });

          result.imported++;
          this.showProgress();
        } catch (error) {
          result.success = false;
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(
            `Error importing itinerary translation ${legacy.project_id}/${legacy.country}/${legacy.trail_id}/${legacy.number}:${legacy.lang}: ${errorMessage}`
          );
          this.logError('TravelsItineraryTranslationImporter', errorMessage, {
            project_id: legacy.project_id,
            country: legacy.country,
            trail_id: legacy.trail_id,
            number: legacy.number,
            lang: legacy.lang,
          });
          this.showError();
        }
      }
    } catch (error) {
      result.success = false;
      const errorMessage = error instanceof Error ? error.message : String(error);
      result.errors.push(`Error in itinerary translation import: ${errorMessage}`);
      this.logError('TravelsItineraryTranslationImporter', errorMessage);
      this.showError();
    }

    return result;
  }
}
