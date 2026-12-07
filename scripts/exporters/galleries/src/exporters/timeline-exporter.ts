import type { ExportContext, ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

interface TimelineRow {
  id: string
  internal_name: string
  backward_compatibility: string | null
  country_id: string | null
  collection_id: string | null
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

type TimelineCollections = ExportContext['timelineCollections']

/**
 * Which timelines the hub ships: the worldwide country chronology every DXA
 * gallery shows, read from the model alone (pass 6, M5).
 *
 * Legacy's `/v2/events` merged two sources: the Discover Islamic Art country
 * chronologies (18 timelines) and Sharing History's exhibition 2, "Political
 * Context" (19 timelines). Since the pass-6 re-import both are attached to a
 * collection: the first to Discover Islamic Art's root collection (D6), the
 * second to Sharing History exhibition 2. The hub's instance file names those
 * collections (`timeline_collections`), and the hub ships the timelines
 * attached to them. No legacy key is read. A file that names none ships none.
 *
 * Sharing History exhibition 2 is a draft collection. Its timelines still ship
 * (rule of 2026-12-05: a draft whose content legacy shows ships): legacy's
 * `/v2/events` read exhibition 2's chronologies whatever the exhibition's
 * `show` flag said (dxa-api `SQL/sh/Events.blade.php`, `exhibition_id = 2`).
 * The hub ships the timelines only, never the exhibition record.
 */
export function hubTimelineScope(collections: TimelineCollections): { where: string; params: string[] } {
  if (collections.length === 0) return { where: '1 = 0', params: [] }
  return {
    where: `collection_id IN (${collections.map(() => '?').join(', ')})`,
    params: collections.map(c => c.collection_id),
  }
}

/** A shipped timeline's `source`: its collection's, as the instance file names it. */
export function hubTimelineSource(
  collections: TimelineCollections,
  timeline: { collection_id: string | null }
): 'mwnf3' | 'sharing_history' | null {
  return collections.find(c => c.collection_id === timeline.collection_id)?.source ?? null
}

export class TimelineExporter extends BaseExporter {
  getName(): string {
    return 'Timelines'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting timelines.json / timeline_events.json...')

    const scope = hubTimelineScope(this.context.timelineCollections)
    const timelines = await this.db.query<TimelineRow>(
      `SELECT id, internal_name, backward_compatibility, country_id, collection_id
       FROM timelines
       WHERE ${scope.where}
       ORDER BY country_id, collection_id, id`,
      scope.params
    )
    const sourceOf = (timeline: TimelineRow) => hubTimelineSource(this.context.timelineCollections, timeline)

    if (timelines.length === 0) {
      await this.writeJson('timelines.json', [])
      await this.writeJson('timeline_events.json', [])
      this.logger.warning('timelines.json (0 — the instance file names no timeline_collections)')
      return { file: 'timelines.json', count: 0 }
    }

    const timelineIds = timelines.map(t => t.id)
    const events = await this.db.query<TimelineEventRow>(
      `SELECT id, timeline_id, year_from, year_to, year_from_ah, year_to_ah,
              date_from, date_to, display_order
       FROM timeline_events
       WHERE timeline_id IN (${this.placeholders(timelineIds.length)})
       ORDER BY timeline_id, display_order, id`,
      timelineIds
    )

    // A country can now carry two timelines (a DIA one and a Sharing History
    // one), which legacy merged into a single per-country list. `source` lets a
    // viewer group them the same way without re-parsing keyspaces.
    const timelineOutput = timelines.map(timeline => ({
      id: timeline.id,
      backward_compatibility: timeline.backward_compatibility,
      internal_name: timeline.internal_name,
      country_id: timeline.country_id,
      source: sourceOf(timeline),
    }))

    const countryCount = new Set(timelines.map(t => t.country_id).filter(Boolean)).size

    if (events.length === 0) {
      await this.writeJson('timelines.json', timelineOutput)
      await this.writeJson('timeline_events.json', [])
      this.logger.success(
        `timelines.json (${timelines.length} timelines, ${countryCount} countries, 0 events)`
      )
      return { file: 'timelines.json', count: timelines.length }
    }

    const eventIds = events.map(e => e.id)
    const eventPh = this.placeholders(eventIds.length)
    const langCodeMap = await this.buildLangCodeMap()

    const [translations, images, itemLinks] = await Promise.all([
      this.db.query<TimelineEventTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT timeline_event_id, language_id, name, description,
                date_from_description, date_to_description, date_from_ah_description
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
      // Only members: an event may name items from any project, but this site
      // can only open the ones it ships.
      this.memberItemIds.length > 0
        ? this.db.query<TimelineEventItemRow>(
            `SELECT tei.timeline_event_id, tei.item_id, tei.display_order
             FROM timeline_event_item tei
             WHERE tei.timeline_event_id IN (${eventPh})
               AND tei.item_id IN (${this.placeholders(this.memberItemIds.length)})
             ORDER BY tei.timeline_event_id, tei.display_order, tei.item_id`,
            [...eventIds, ...this.memberItemIds]
          )
        : Promise.resolve([]),
    ])

    // dxa-api returns no date text for a Sharing History event (its SQL selects
    // `null eventDate`), so the galleries print its years only. The text stays
    // in the inventory; this site leaves it out, as legacy did.
    const sourceOfTimeline = new Map(timelines.map(t => [t.id, sourceOf(t)]))
    const sharingHistoryEvents = new Set(
      events.filter(e => sourceOfTimeline.get(e.timeline_id) === 'sharing_history').map(e => e.id)
    )

    const byLang = new Map<string, Record<string, unknown>>()
    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      const bucket = byLang.get(code) ?? {}
      const dated = !sharingHistoryEvents.has(row.timeline_event_id)
      bucket[row.timeline_event_id] = this.stripNulls({
        name: row.name,
        description: row.description,
        date_from_description: dated ? row.date_from_description : null,
        date_to_description: dated ? row.date_to_description : null,
        date_from_ah_description: dated ? row.date_from_ah_description : null,
      })
      byLang.set(code, bucket)
    }
    await this.writeTranslationFiles('timeline_events', byLang)

    const imageMap = new Map<string, unknown[]>()
    for (const image of images) {
      const entry = {
        url: this.imageUrl(image.path),
        alt_text: image.alt_text,
        display_order: image.display_order,
      }
      const bucket = imageMap.get(image.timeline_event_id)
      if (bucket) bucket.push(entry)
      else imageMap.set(image.timeline_event_id, [entry])
    }

    const itemMap = new Map<string, string[]>()
    for (const link of itemLinks) {
      const bucket = itemMap.get(link.timeline_event_id)
      if (bucket) bucket.push(link.item_id)
      else itemMap.set(link.timeline_event_id, [link.item_id])
    }

    const countryByTimeline = new Map(timelines.map(t => [t.id, t.country_id]))

    const eventOutput = events.map(event => ({
      id: event.id,
      timeline_id: event.timeline_id,
      country_id: countryByTimeline.get(event.timeline_id) ?? null,
      year_from: event.year_from,
      year_to: event.year_to,
      year_from_ah: event.year_from_ah,
      year_to_ah: event.year_to_ah,
      date_from: event.date_from,
      date_to: event.date_to,
      display_order: event.display_order,
      images: imageMap.get(event.id) ?? [],
      item_ids: itemMap.get(event.id) ?? [],
    }))

    await this.writeJson('timelines.json', timelineOutput)
    await this.writeJson('timeline_events.json', eventOutput)
    this.logger.success(
      `timelines.json (${timelines.length} timelines, ${countryCount} countries, ` +
        `${eventOutput.length} events)`
    )

    return { file: 'timelines.json', count: timelines.length }
  }
}
