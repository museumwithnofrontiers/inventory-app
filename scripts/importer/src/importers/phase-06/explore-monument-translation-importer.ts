/**
 * Explore Monument Translation Importer (Story 13.1)
 *
 * Imports 2,061 exploremonumentext rows → ItemTranslation records.
 * Also imports further_reading (74 rows) → ItemTranslation.extra.further_readings[].
 *
 * Mapping:
 * - name → name
 * - description → description (HTML→Markdown via strategy sanitizer)
 * - related_bibliography → bibliography
 * - date → dates
 * - styles → type
 * - prepared_by → extra, always, as written (it becomes `author_credit` in
 *   phase 11), and → author_id via AuthorHelper (the name, or the parsed
 *   author of a structured line). The link is curatorial data; the line as
 *   written is what legacy printed (pass 6 credits rule: Legacy Import keeps
 *   text as written)
 * - Extras: how_to_reach, info, contact, history, note, abstract, further_reading,
 *   url_prog_pdf, pdf_text, url_prog_doc, monument_contact object
 *
 * BC: mwnf3_explore:monument:{monumentId}:translation:{languageId}
 *
 * A monument that resolves to several records gives each of them its text
 * (`…:translation:{languageId}:{source}`), except a complex (pass 10 M2),
 * whose text goes to its own item only: the parts keep their own texts.
 *
 * Dependencies:
 * - ExploreMonumentImporter (monument items must exist)
 * - ExploreContextImporter
 */

import { BaseImporter } from '../../core/base-importer.js';
import type { ImportResult } from '../../core/types.js';
import { AuthorHelper } from '../../helpers/author-helper.js';
import { parseExplorePreparedBy } from '../../helpers/explore-prepared-by-parser.js';
import { sanitizeJsonField } from '../../utils/html-to-markdown.js';
import { jsonValuesEqual } from '../../utils/json-equal.js';
import { ExploreMonumentResolver, ownRecord } from './explore-monument-resolver.js';

interface LegacyMonumentText {
  monumentId: number;
  langId: string;
  name: string | null;
  description: string | null;
  related_bibliography: string | null;
  date: string | null;
  styles: string | null;
  prepared_by: string | null;
  how_to_reach: string | null;
  info: string | null;
  contact: string | null;
  history: string | null;
  note: string | null;
  abstract: string | null;
  further_reading: string | null;
  url_prog_pdf: string | null;
  pdf_text: string | null;
  url_prog_doc: string | null;
  institution: string | null;
  address: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  website: string | null;
}

interface LegacyFurtherReading {
  monumentId: number;
  langId: string;
  title: string | null;
  abstract: string | null;
  file_details: string | null;
  url: string | null;
}

export class ExploreMonumentTranslationImporter extends BaseImporter {
  private exploreContextId!: string;
  private authorHelper!: AuthorHelper;
  private monumentResolver!: ExploreMonumentResolver;

  getName(): string {
    return 'ExploreMonumentTranslationImporter';
  }

  async import(): Promise<ImportResult> {
    const result = this.createResult();

    try {
      // Resolve Explore context
      const exploreContextBC = 'mwnf3_explore:context';
      const exploreContextId = await this.getEntityUuidAsync(exploreContextBC, 'context');
      if (!exploreContextId) {
        throw new Error(`Explore context not found (${exploreContextBC}).`);
      }
      this.exploreContextId = exploreContextId;

      this.authorHelper = new AuthorHelper(
        this.context.strategy,
        this.context.tracker,
        this.logger
      );
      this.monumentResolver = new ExploreMonumentResolver({
        legacyDb: this.context.legacyDb,
        tracker: this.context.tracker,
        getEntityUuid: (backwardCompatibility, entityType) =>
          this.getEntityUuidAsync(backwardCompatibility, entityType),
      });

      this.logInfo('Importing Explore monument translations...');

      // Query all monument texts
      const texts = await this.context.legacyDb.query<LegacyMonumentText>(
        `SELECT monumentId, langId, name, description, related_bibliography, date, styles,
                prepared_by, how_to_reach, info, contact, history, note,
                abstratc AS abstract,
                furtherreading AS further_reading,
                url_prog_pdf, pdf_text, url_prog_doc,
                institution,
                CONCAT_WS(', ', NULLIF(street, ''), CONCAT_WS(' ', NULLIF(zip, ''), NULLIF(city, ''))) AS address,
                phone, fax, email, url AS website
         FROM mwnf3_explore.exploremonumentext
         ORDER BY monumentId, langId`
      );
      this.logInfo(`Found ${texts.length} monument text rows`);

      // Pre-fetch further_reading
      // DDL columns: monumentId, langId, number, text, abstratc, file_details, url, lastupdate, type
      const furtherReadings = await this.context.legacyDb.query<LegacyFurtherReading>(
        `SELECT monumentId, langId, text AS title, abstratc AS abstract, file_details, url
         FROM mwnf3_explore.exploremonument_further_reading
         ORDER BY monumentId, langId`
      );
      this.logInfo(`Found ${furtherReadings.length} further_reading entries`);

      // Group further readings by monument+lang
      const frByKey = new Map<string, LegacyFurtherReading[]>();
      for (const fr of furtherReadings) {
        const key = `${fr.monumentId}:${fr.langId}`;
        const list = frByKey.get(key) ?? [];
        list.push(fr);
        frByKey.set(key, list);
      }

      for (const text of texts) {
        try {
          // Must have at least a name
          if (!text.name || !text.name.trim()) {
            result.skipped++;
            this.showSkipped();
            continue;
          }

          // A complex's text is its own item's, never its parts' (pass 10 M2).
          const monumentResolution = ownRecord(
            await this.monumentResolver.resolve(text.monumentId)
          );
          if (monumentResolution.mode === 'resolvedCandidates') {
            // Write the translation for each resolved candidate
            const languageId2 = await this.getLanguageIdByLegacyCodeAsync(text.langId);
            if (!languageId2) {
              this.logWarning(
                `Unknown language code '${text.langId}' for monument ${text.monumentId}, skipping`
              );
              result.skipped++;
              this.showSkipped();
              continue;
            }
            for (const candidate of monumentResolution.resolvedCandidates ?? []) {
              const candidateTranslationBC = `mwnf3_explore:monument:${text.monumentId}:translation:${languageId2}:${candidate.source}`;
              if (await this.entityExistsAsync(candidateTranslationBC, 'item_translation'))
                continue;
              // Same reasoning as the single-target path above: the database's
              // real uniqueness constraint is (item, language, context), not
              // this candidate's own BC, and a candidate item can be shared
              // with another monumentId's (or another candidate's) resolution.
              if (
                await this.context.strategy.itemTranslationExistsForContext(
                  candidate.itemId,
                  languageId2,
                  this.exploreContextId
                )
              ) {
                continue;
              }
              if (!this.isDryRun && !this.isSampleOnlyMode) {
                await this.context.strategy.writeItemTranslation({
                  item_id: candidate.itemId,
                  language_id: languageId2,
                  context_id: this.exploreContextId,
                  backward_compatibility: candidateTranslationBC,
                  name: text.name.trim(),
                  description: text.description ?? '',
                  bibliography: text.related_bibliography ?? null,
                  dates: text.date ?? null,
                  type: text.styles ?? null,
                  author_id: null,
                  text_copy_editor_id: null,
                  translator_id: null,
                  translation_copy_editor_id: null,
                  extra: null,
                });
              }
            }
            result.imported++;
            this.showProgress();
            continue;
          }
          if (!monumentResolution.itemId || !monumentResolution.itemBackwardCompatibility) {
            this.logWarning(
              `${monumentResolution.message ?? `Explore monument mwnf3_explore:monument:${text.monumentId} did not resolve to an item`}, skipping translation`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }

          const languageId = await this.getLanguageIdByLegacyCodeAsync(text.langId);
          if (!languageId) {
            this.logWarning(
              `Unknown language code '${text.langId}' for monument ${text.monumentId}, skipping`
            );
            result.skipped++;
            this.showSkipped();
            continue;
          }

          const translationBC = `mwnf3_explore:monument:${text.monumentId}:translation:${languageId}`;
          const alreadyExists = await this.entityExistsAsync(translationBC, 'item_translation');

          const parsedPreparedBy = parseExplorePreparedBy(text.prepared_by);

          // Build extra JSON — needed whether the row is new or already
          // exists. writeItemTranslation is a plain INSERT (no upsert), so a
          // re-run cannot call it a second time for the same row; an
          // existing row instead gets its extra refreshed directly below,
          // rather than skipped unconditionally regardless of whether the
          // legacy row is now converted differently (e.g. HTML→Markdown).
          const extra: Record<string, unknown> = {};
          // Always as written, also when it is a plain name the translation
          // links as its author (pass 6).
          if (text.prepared_by?.trim()) {
            extra.prepared_by = text.prepared_by;
          }
          if (text.how_to_reach) extra.how_to_reach = text.how_to_reach;
          if (text.info) extra.info = text.info;
          if (text.contact) extra.contact = text.contact;
          if (text.history) extra.history = text.history;
          if (text.note) extra.note = text.note;
          if (text.abstract) extra.abstract = text.abstract;
          if (text.further_reading) extra.further_reading = text.further_reading;
          if (text.url_prog_pdf) extra.url_prog_pdf = text.url_prog_pdf;
          if (text.pdf_text) extra.pdf_text = text.pdf_text;
          if (text.url_prog_doc) extra.url_prog_doc = text.url_prog_doc;

          // Monument contact object
          const contactFields: Record<string, string> = {};
          if (text.institution) contactFields.institution = text.institution;
          if (text.address) contactFields.address = text.address;
          if (text.phone) contactFields.phone = text.phone;
          if (text.fax) contactFields.fax = text.fax;
          if (text.email) contactFields.email = text.email;
          if (text.website) contactFields.website = text.website;
          if (Object.keys(contactFields).length > 0) {
            extra.monument_contact = contactFields;
          }

          // Further readings
          const frKey = `${text.monumentId}:${text.langId}`;
          const frEntries = frByKey.get(frKey);
          if (frEntries && frEntries.length > 0) {
            extra.further_readings = frEntries.map((fr) => {
              const entry: Record<string, string> = {};
              if (fr.title) entry.title = fr.title;
              if (fr.abstract) entry.abstract = fr.abstract;
              if (fr.file_details) entry.file_details = fr.file_details;
              if (fr.url) entry.url = fr.url;
              return entry;
            });
          }

          if (alreadyExists) {
            if (this.isDryRun || this.isSampleOnlyMode) {
              this.logInfo(
                `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would refresh extra for monument translation ${translationBC}`
              );
              result.imported++;
              this.showProgress();
              continue;
            }
            // Legacy is this importer's sole source for THIS context's
            // extra, so the freshly-built object fully replaces it — not a
            // merge — exactly like a first-time write would.
            //
            // Scoped by context: the resolved item can carry translations
            // under other contexts too (a monument's own project context, or
            // its EPM context) for the very same language — the unscoped
            // getItemTranslationExtra/setItemTranslationExtra match ANY row
            // for (item, language), so using them here silently overwrote a
            // sibling context's extra with this importer's own (sometimes
            // empty) value. Caught by re-verifying published output against
            // staging before publishing, not by a passing test suite.
            //
            // setItemTranslationExtraByContext sanitises its own `extra`
            // argument, like every set*Extra* strategy method — a safety net
            // for callers that don't. `merged` sanitises too, but only to
            // know what the write will actually persist so it can be
            // compared against what's already there; the call itself is
            // given the *unsanitised* JSON, or every write double-converts
            // and mangles a little further each run instead of converging.
            const existingExtra = await this.context.strategy.getItemTranslationExtraByContext(
              monumentResolution.itemId,
              languageId,
              this.exploreContextId
            );
            const merged = sanitizeJsonField(extra);
            if (jsonValuesEqual(existingExtra ?? {}, merged)) {
              result.skipped++;
              this.showSkipped();
              continue;
            }
            await this.context.strategy.setItemTranslationExtraByContext(
              monumentResolution.itemId,
              languageId,
              this.exploreContextId,
              JSON.stringify(extra)
            );
            result.imported++;
            this.showProgress();
            continue;
          }

          // A different legacy monumentId can legitimately resolve, via
          // ExploreMonumentResolver's vm/travels/sharing-history
          // cross-references, to the very same target item — so the
          // (item, language, context) triple this row would occupy may
          // already be taken even though this monumentId's own BC never
          // existed. writeItemTranslation is a plain INSERT, so without this
          // check that collides on the database's real uniqueness
          // constraint instead of skipping cleanly. There is deliberately no
          // attempt to prefer one monumentId's text over another's here —
          // that is a content-authority decision, not a mechanical fix.
          const targetAlreadyCovered = await this.context.strategy.itemTranslationExistsForContext(
            monumentResolution.itemId,
            languageId,
            this.exploreContextId
          );
          if (targetAlreadyCovered) {
            result.skipped++;
            this.showSkipped();
            continue;
          }

          const authorName = parsedPreparedBy?.authorName ?? text.prepared_by?.trim() ?? null;

          // Resolve author roles
          let authorId: string | null = null;
          if (authorName) {
            authorId = await this.authorHelper.findOrCreate(authorName);
          }

          let textCopyEditorId: string | null = null;
          if (parsedPreparedBy?.textCopyEditorName) {
            textCopyEditorId = await this.authorHelper.findOrCreate(
              parsedPreparedBy.textCopyEditorName
            );
          }

          let translatorId: string | null = null;
          if (parsedPreparedBy?.translatorName) {
            translatorId = await this.authorHelper.findOrCreate(parsedPreparedBy.translatorName);
          }

          let translationCopyEditorId: string | null = null;
          if (parsedPreparedBy?.translationCopyEditorName) {
            translationCopyEditorId = await this.authorHelper.findOrCreate(
              parsedPreparedBy.translationCopyEditorName
            );
          }

          const extraJson = Object.keys(extra).length > 0 ? JSON.stringify(extra) : null;

          if (this.isDryRun || this.isSampleOnlyMode) {
            this.logInfo(
              `[${this.isSampleOnlyMode ? 'SAMPLE' : 'DRY-RUN'}] Would create monument translation: monument ${text.monumentId} / ${languageId}`
            );
            result.imported++;
            this.showProgress();
            continue;
          }

          await this.context.strategy.writeItemTranslation({
            item_id: monumentResolution.itemId,
            language_id: languageId,
            context_id: this.exploreContextId,
            backward_compatibility: translationBC,
            name: text.name.trim(),
            description: text.description ?? '',
            bibliography: text.related_bibliography ?? null,
            dates: text.date ?? null,
            type: text.styles ?? null,
            author_id: authorId,
            text_copy_editor_id: textCopyEditorId,
            translator_id: translatorId,
            translation_copy_editor_id: translationCopyEditorId,
            extra: extraJson,
          });

          result.imported++;
          this.showProgress();
        } catch (error) {
          result.success = false;
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(`Monument text ${text.monumentId}/${text.langId}: ${errorMessage}`);
          this.logError('ExploreMonumentTranslationImporter', errorMessage, {
            monumentId: text.monumentId,
            langId: text.langId,
          });
          this.showError();
        }
      }
    } catch (error) {
      result.success = false;
      const errorMessage = error instanceof Error ? error.message : String(error);
      result.errors.push(`Error in monument translation import: ${errorMessage}`);
      this.logError('ExploreMonumentTranslationImporter', errorMessage);
      this.showError();
    }

    return result;
  }
}
