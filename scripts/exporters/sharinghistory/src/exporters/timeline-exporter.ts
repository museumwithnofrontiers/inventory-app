import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { type LanguageKey, languageKeyer, rekeyIfMap } from '../core/language-keys.js'
import { itemShipped } from '../../../shared/drafts.mjs'
import { bibliographiesByLanguage } from '../../../shared/bibliography.mjs'

interface TimelineRow {
  id: string
  internal_name: string
  country_id: string | null
  collection_id: string | null
  /** The bound collection's `draft`: 1, 0 (mysql2 gives a number). */
  collection_draft: number | boolean | null
}

/** A timeline's texts in one language (B5, pass 10). */
export interface TimelineTextRow {
  timeline_id: string
  language_id: string
  title: string | null
  subtitle: string | null
  bibliography: string | null
}

interface TimelineEventRow {
  id: string
  timeline_id: string
  year_from: number | null
  year_to: number | null
  year_from_ah: number | null
  year_to_ah: number | null
  date_from: string | null
  date_to: string | null
  display_order: number
}

interface TimelineEventTranslationRow {
  timeline_event_id: string
  language_id: string
  name: string | null
  description: string | null
  date_from_description: string | null
  date_to_description: string | null
  date_from_ah_description: string | null
  extra: unknown
}

interface TimelineEventImageRow {
  timeline_event_id: string
  path: string
  alt_text: string | null
  display_order: number
}

interface TimelineEventItemRow {
  timeline_event_id: string
  item_id: string
  display_order: number
}

/**
 * The `extra` keys the site reads (N11), an event text's: the chronology
 * activity's other legacy columns. Nothing else in `extra` reaches the
 * package: an event's `ongoing` and an event picture's caption texts are read
 * by neither the site nor legacy's pages. A timeline's texts (its title,
 * subtitle and bibliography) are its translations (B5, pass 10), which the
 * package still ships under the timeline's `extra` (`timelineExtra`).
 */
export const EVENT_TEXT_EXTRA_KEYS = ['subtitle', 'organisers', 'coorganisers', 'sponsors', 'remarks', 'rea_cities', 'rea_countries'] as const

export class TimelineExporter extends BaseExporter {
  getName(): string {
    return 'Timelines'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting timelines.json / timeline_events.json...')

    const ph = this.placeholders(this.projectIds.length)

    // Timelines are scoped to a project the same way collections are: via the
    // collection's context_id chain to the project. SH timelines are per
    // (country × exhibition), each bound to its exhibition collection.
    //
    // A timeline bound to a draft exhibition (the political context) is public
    // all the same: it is the site's "Permanent Collection" timeline. It ships
    // with collection_id: null, so it never dangles on a collection that
    // collections.json does not ship whole.
    //
    const timelines = await this.db.query<TimelineRow>(
      `SELECT t.id, t.internal_name, t.country_id, t.collection_id,
              (SELECT c2.draft FROM collections c2 WHERE c2.id = t.collection_id) AS collection_draft
       FROM timelines t
       WHERE t.collection_id IN (
         SELECT c.id FROM collections c
         WHERE c.context_id IN (
           SELECT p.context_id FROM projects p WHERE p.id IN (${ph})
         )
       )
       ORDER BY t.country_id, t.internal_name`,
      this.projectIds
    )

    if (timelines.length === 0) {
      await this.writeJson('timelines.json', [])
      await this.writeJson('timeline_events.json', [])
      this.logger.warning('timelines.json (0 — no timelines in project scope)')
      return { file: 'timelines.json', count: 0 }
    }

    const timelineIds = timelines.map(t => t.id)
    const timelinePh = this.placeholders(timelineIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    // The timelines' texts (B5, pass 10): the chronology's title, the
    // country timelines' bibliographies.
    const timelineTexts = await this.db.query<TimelineTextRow>(
      `SELECT timeline_id, language_id, title, subtitle, bibliography
       FROM timeline_translations
       WHERE timeline_id IN (${timelinePh})
       ORDER BY timeline_id, language_id`,
      timelineIds
    )

    const events = await this.db.query<TimelineEventRow>(
      `SELECT id, timeline_id, year_from, year_to, year_from_ah, year_to_ah,
              date_from, date_to, display_order
       FROM timeline_events
       WHERE timeline_id IN (${timelinePh})
       ORDER BY timeline_id, display_order, id`,
      timelineIds
    )

    const countryMap = new Map(timelines.map(t => [t.id, t.country_id]))

    if (events.length === 0) {
      await this.writeJson('timelines.json', this.buildTimelineOutput(timelines, timelineTexts, languageKeyer(langCodeMap)))
      await this.writeJson('timeline_events.json', [])
      this.logger.success(`timelines.json (${timelines.length} timelines, 0 events)`)
      return { file: 'timelines.json', count: timelines.length }
    }

    const eventIds = events.map(e => e.id)
    const eventPh = this.placeholders(eventIds.length)

    const [translations, images, itemLinks] = await Promise.all([
      this.db.query<TimelineEventTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT timeline_event_id, language_id, name, description,
                date_from_description, date_to_description, date_from_ah_description, extra
         FROM timeline_event_translations
         WHERE timeline_event_id IN (${eventPh})
         ORDER BY timeline_event_id, language_id`,
        eventIds
      ),
      this.db.query<TimelineEventImageRow>(
        `SELECT timeline_event_id, path, alt_text, display_order
         FROM timeline_event_images
         WHERE timeline_event_id IN (${eventPh})
         ORDER BY timeline_event_id, display_order, id`,
        eventIds
      ),
      // Items linked to these events, restricted to non-picture items from
      // the project. The pivot's extra (legacy's sh_hcr_image_texts captions)
      // is not exported: legacy's pages never showed it, nor does the site.
      this.db.query<TimelineEventItemRow>(
        `SELECT tei.timeline_event_id, tei.item_id, tei.display_order
         FROM timeline_event_item tei
         JOIN items i ON i.id = tei.item_id
         WHERE tei.timeline_event_id IN (${eventPh})
           AND i.project_id IN (${ph})
           AND i.type IN ('object', 'monument', 'detail')
           AND ${itemShipped('i')}
         ORDER BY tei.timeline_event_id, tei.display_order, tei.item_id`,
        [...eventIds, ...this.projectIds]
      ),
    ])

    // event_id -> lang_code -> fields
    const translationMap = new Map<string, Record<string, Record<string, unknown>>>()
    for (const t of translations) {
      if (!translationMap.has(t.timeline_event_id)) translationMap.set(t.timeline_event_id, {})
      const code = langCodeMap.get(t.language_id)
      if (!code) continue
      translationMap.get(t.timeline_event_id)![code] = {
        name: t.name,
        description: t.description,
        date_from_description: t.date_from_description,
        date_to_description: t.date_to_description,
        date_from_ah_description: t.date_from_ah_description,
        extra: pickKeys(parseJson(t.extra), EVENT_TEXT_EXTRA_KEYS),
      }
    }

    // Write one translations/timeline_events.{lang}.json per language (null fields omitted)
    const byLang = new Map<string, Record<string, unknown>>()
    for (const [eventId, langMap] of translationMap) {
      for (const [langCode, fields] of Object.entries(langMap)) {
        if (!byLang.has(langCode)) byLang.set(langCode, {})
        byLang.get(langCode)![eventId] = this.stripNulls(fields)
      }
    }
    await this.writeTranslationFiles('timeline_events', byLang)

    // event_id -> images[]
    const imageMap = new Map<string, { url: string; alt_text: string | null; display_order: number }[]>()
    for (const img of images) {
      if (!imageMap.has(img.timeline_event_id)) imageMap.set(img.timeline_event_id, [])
      imageMap.get(img.timeline_event_id)!.push({
        url: this.imageUrl(img.path),
        alt_text: img.alt_text,
        display_order: img.display_order,
      })
    }

    // event_id -> item_ids[]
    const itemMap = new Map<string, string[]>()
    for (const link of itemLinks) {
      if (!itemMap.has(link.timeline_event_id)) itemMap.set(link.timeline_event_id, [])
      itemMap.get(link.timeline_event_id)!.push(link.item_id)
    }

    const eventOutput = events.map(e => ({
      id: e.id,
      timeline_id: e.timeline_id,
      country_id: countryMap.get(e.timeline_id) ?? null,
      year_from: e.year_from,
      year_to: e.year_to,
      year_from_ah: e.year_from_ah,
      year_to_ah: e.year_to_ah,
      date_from: e.date_from,
      date_to: e.date_to,
      display_order: e.display_order,
      images: imageMap.get(e.id) ?? [],
      item_ids: itemMap.get(e.id) ?? [],
    }))

    await this.writeJson('timelines.json', this.buildTimelineOutput(timelines, timelineTexts, languageKeyer(langCodeMap)))
    await this.writeJson('timeline_events.json', eventOutput)
    this.logger.success(`timelines.json (${timelines.length} timelines, ${eventOutput.length} events)`)

    return { file: 'timelines.json', count: timelines.length }
  }

  private buildTimelineOutput(timelines: TimelineRow[], texts: TimelineTextRow[], languageKey: LanguageKey): unknown[] {
    return timelines.map(t => {
      const extra = timelineExtra(
        texts.filter(text => text.timeline_id === t.id),
        languageKey
      )
      // Unpublished-exhibition timelines become project-level ("Permanent
      // Collection") timelines: collection_id null (see the scoping comment
      // in export()).
      const isPermanentCollection = Number(t.collection_draft) === 1
      return {
        id: t.id,
        internal_name: t.internal_name,
        country_id: t.country_id,
        collection_id: isPermanentCollection ? null : t.collection_id,
        // The exhibition the timeline belongs to, also when legacy did not
        // list it (collections.json's `published: false`): the political
        // context's records make its gallery.
        exhibition_id: t.collection_id,
        ...(extra && Object.keys(extra).length > 0 ? { extra } : {}),
      }
    })
  }
}

/**
 * Parses a MySQL JSON column value. mysql2 auto-decodes native JSON columns
 * into JS objects already, so `raw` is usually an object/array, not a string
 * — only fall back to JSON.parse for the (defensive) string case.
 */
function parseJson(raw: unknown): unknown | null {
  if (raw == null) return null
  if (typeof raw === 'object') return raw
  try {
    return JSON.parse(raw as string) as unknown
  } catch {
    return null
  }
}

/**
 * The given keys of an `extra` object, in that order, when present and not
 * null; null when none is.
 */
export function pickKeys(value: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  const picked: Record<string, unknown> = {}
  for (const key of keys) {
    if (key in source && source[key] != null) picked[key] = source[key]
  }
  return Object.keys(picked).length > 0 ? picked : null
}

/** The language of a timeline's `title` and `subtitle`: legacy's chronology is English only. */
export const TIMELINE_TITLE_LANGUAGE = 'eng'

/**
 * A timeline's texts (B5, pass 10) as the package ships them, under the
 * timeline's `extra`, as before: `title` and `subtitle`, from its English
 * text (the package gives them no language), and `bibliography`, each
 * language's entries keyed by language code, as the package keys an item's
 * and a collection's (pass 3, W24). Null when it has none of them.
 */
export function timelineExtra(texts: readonly TimelineTextRow[], languageKey: LanguageKey): Record<string, unknown> | null {
  const english = texts.find(text => text.language_id === TIMELINE_TITLE_LANGUAGE)
  const out: Record<string, unknown> = {}
  if (english?.title) out['title'] = english.title
  if (english?.subtitle) out['subtitle'] = english.subtitle
  const bibliography = bibliographiesByLanguage(texts)
  if (Object.keys(bibliography).length > 0) out['bibliography'] = rekeyIfMap(bibliography, languageKey)
  return Object.keys(out).length > 0 ? out : null
}
