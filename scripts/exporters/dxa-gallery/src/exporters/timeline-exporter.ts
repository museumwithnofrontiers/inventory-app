import type { ExportResult } from '../core/types.js'
import type { Database } from '../core/database.js'
import type { HomeSites } from '../core/instance.js'
import { BaseExporter } from './base-exporter.js'
import { loadDraftCollectionIds } from '../../../shared/drafts.mjs'

export interface TimelineRow {
  id: string
  internal_name: string
  backward_compatibility: string | null
  country_id: string | null
  collection_id: string | null
}

export type TimelineSource = 'mwnf3' | 'sharing_history'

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


/**
 * The worldwide chronology every DXA gallery shows.
 *
 * Legacy's `/v2/events` (dxa-api `App\MWNF\DAO\v2\Events`) merged two sources
 * and sorted them by year: the Discover Islamic Art country chronologies
 * (`mwnf3.hcr`, 18 timelines, 1,075 events) and Sharing History's exhibition 2,
 * "Political Context" (`mwnf3_sharing_history.sh_hcr`, 19 timelines, 315
 * events). The Baroque Art chronology and the other Sharing History
 * exhibitions were not shown.
 *
 * Since the pass 6 re-import every one of those timelines belongs to a
 * collection: the 18 to Discover Islamic Art's top collection, the 19 to
 * Sharing History's exhibition 2. The instance file names those collections
 * (`timeline_collection_ids`, M5), and this exporter ships their timelines. It
 * reads no legacy key.
 *
 * Sharing History's exhibition 2 is a draft collection. A draft whose content
 * legacy shows ships unpublished (the 2026-12-05 rule): legacy's gallery
 * timeline listed exhibition 2's events (dxa-api `SQL/sh/Events.blade.php`
 * hard-codes `exhibition_id = 2`), so its timelines ship with
 * `published: false` and the sites keep showing them, as legacy did. A
 * timeline whose collection is not a draft ships `published: true`.
 */
export async function selectWorldwideTimelines(
  db: Pick<Database, 'query'>,
  collectionIds: readonly string[]
): Promise<TimelineRow[]> {
  if (collectionIds.length === 0) return []
  return db.query<TimelineRow>(
    `SELECT id, internal_name, backward_compatibility, country_id, collection_id
     FROM timelines
     WHERE collection_id IN (${collectionIds.map(() => '?').join(', ')})
     ORDER BY country_id, collection_id, id`,
    [...collectionIds]
  )
}

/**
 * Which of the two merged chronologies each timeline comes from: Sharing
 * History's when its collection is in the context of a project whose home is
 * the Sharing History site (instances/sharinghistory.json `project_ids`),
 * Discover Islamic Art's otherwise. A viewer groups a country's two lists by it,
 * and Sharing History's events print their years only, as legacy did.
 */
export async function timelineSources(
  db: Pick<Database, 'query'>,
  timelines: readonly TimelineRow[],
  homeSites: HomeSites
): Promise<Map<string, TimelineSource>> {
  const sharingHistoryProjects = [...homeSites.byProject]
    .filter(([, slug]) => slug === 'sharinghistory')
    .map(([id]) => id)
  const collectionIds = [...new Set(timelines.map(t => t.collection_id).filter((id): id is string => !!id))].sort()
  const sharingHistoryCollections = new Set<string>()
  if (collectionIds.length > 0 && sharingHistoryProjects.length > 0) {
    const rows = await db.query<{ id: string }>(
      `SELECT c.id FROM collections c
       JOIN projects p ON p.context_id = c.context_id
       WHERE c.id IN (${collectionIds.map(() => '?').join(', ')})
         AND p.id IN (${sharingHistoryProjects.map(() => '?').join(', ')})
       ORDER BY c.id`,
      [...collectionIds, ...sharingHistoryProjects]
    )
    for (const row of rows) sharingHistoryCollections.add(row.id)
  }
  return new Map(
    timelines.map(t => [
      t.id,
      t.collection_id && sharingHistoryCollections.has(t.collection_id) ? 'sharing_history' : 'mwnf3',
    ])
  )
}

export class TimelineExporter extends BaseExporter {
  getName(): string {
    return 'Timelines'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting timelines.json / timeline_events.json...')

    const collectionIds = this.context.timelineCollectionIds ?? []
    const timelines = await selectWorldwideTimelines(this.db, collectionIds)

    if (timelines.length === 0) {
      await this.writeJson('timelines.json', [])
      await this.writeJson('timeline_events.json', [])
      this.logger.warning(
        collectionIds.length === 0
          ? 'timelines.json (0 — the instance file names no timeline_collection_ids)'
          : 'timelines.json (0 — the timeline collections hold no timeline)'
      )
      return { file: 'timelines.json', count: 0 }
    }
    const sourceOfTimeline = await timelineSources(this.db, timelines, this.context.homeSites)
    const drafts = await loadDraftCollectionIds((sql, params) => this.db.query(sql, params))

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
      source: sourceOfTimeline.get(timeline.id) ?? 'mwnf3',
      // False for a timeline of a draft collection legacy showed (above).
      published: !(timeline.collection_id && drafts.has(timeline.collection_id)),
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
