import type { Database } from '../core/database.js'
import type { HomeSites } from '../core/instance.js'
import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

interface TimelineRow {
  id: string
  internal_name: string
  backward_compatibility: string | null
  country_id: string | null
  collection_id: string | null
}

/** A timeline the package ships, with the chronology it belongs to. */
export interface ShippedTimeline extends TimelineRow {
  source: TimelineSource
}

export type TimelineSource = 'mwnf3' | 'sharing_history' | 'thg_local' | null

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
 * The gallery timeline is NOT gallery-specific, and it is NOT one table either.
 * `/v2/events` is served by `App\MWNF\DAO\v2\Events`, which **merges two
 * sources** and sorts the result by year:
 *
 *  1. `mwnf3.hcr` — the Discover Islamic Art country chronologies
 *     (`app/MWNF/SQL/mwnf3/Events.blade.php`). Importer keyspace
 *     `mwnf3:hcr:country:<cc>` — 18 timelines, 1,075 events.
 *  2. `mwnf3_sharing_history.sh_hcr` — but only exhibition 2, "Political
 *     Context", pinned by a comment that calls itself a "HARDCODED BUSINESS
 *     DECISION" in `app/MWNF/SQL/sh/Events.blade.php`. Importer keyspace
 *     `mwnf3_sharing_history:sh_hcr:country:<cc>:exhibition:2` — 19 timelines,
 *     315 events.
 *
 * Matching only the first source is a real mistake, not a theoretical one:
 * skipping it ships fewer country chronologies than the live API serves.
 * Widening to a bare `mwnf3:hcr:%` is the opposite mistake — it catches
 * the separate Baroque Art chronology (`mwnf3:hcr:bar:country:*`), which no DXA
 * gallery shows. Two exact families, no wildcard in the middle.
 *
 * The remaining Sharing History chronologies (exhibitions other than 2) stay
 * out for the same reason legacy leaves them out, and a country present only
 * in one of those other exhibitions disappears with them — which is why its
 * live `/events/count` can answer 0 even though the country exists in the
 * source data.
 *
 * Verified against a live DXA instance: per-country totals match on both
 * single-source countries and merged ones, and the merged total for a country
 * present in both sources is the sum of its two per-source counts.
 */
export const GLOBAL_TIMELINE_LIKE_PATTERNS = [
  // `\_` escapes the LIKE single-character wildcard so these match the literal
  // underscores in the keyspace rather than any character.
  'mwnf3:hcr:country:%',
  'mwnf3\\_sharing\\_history:sh\\_hcr:country:%:exhibition:2',
]

/**
 * The exhibition's OWN chronology (`mwnf3_thematic_gallery.hcr`), which a
 * gallery does not have.
 *
 * The exhibition spec said this timeline *replaces* the worldwide one. It does
 * not — the live instance serves both, from two different endpoints:
 * `/thg/timeline` returns the exhibition's own events, while `/events` returns
 * the same worldwide merge every gallery gets. The `hasTimeline` /
 * `hasCountryBasedTimeline` flags are what differ from one exhibition to the
 * next — an exhibition with no own chronology answers false on both — and
 * they gate nav entries rather than the data. So the package ships both sets
 * in one pair of files and each timeline says which chronology it belongs to
 * via `source`.
 *
 * Pass 6: it is the timeline whose `collection_id` is the exhibition's own
 * collection, never a key pattern.
 *
 * Unlike the worldwide timelines this one has no `country_id` — it is a
 * narrative chronology of the exhibition's subject, not of a place — so it
 * contributes nothing to `countries.json`.
 */
const TIMELINE_COLUMNS = 'id, internal_name, backward_compatibility, country_id, collection_id'

/**
 * The worldwide country timelines as the package has always selected them:
 * the two legacy key families of GLOBAL_TIMELINE_LIKE_PATTERNS (pass 6: kept
 * as they are, behind this one function, until the instance files name the
 * timelines' collections in `timeline_collection_ids`; see selectTimelines).
 */
export async function selectLegacyWorldwideTimelines(db: Database): Promise<TimelineRow[]> {
  return db.query<TimelineRow>(
    `SELECT ${TIMELINE_COLUMNS}
     FROM timelines
     WHERE ${GLOBAL_TIMELINE_LIKE_PATTERNS.map(() => 'backward_compatibility LIKE ?').join(' OR ')}
     ORDER BY id`,
    [...GLOBAL_TIMELINE_LIKE_PATTERNS]
  )
}

/**
 * Every timeline the package ships, in the package's order: the exhibition's
 * own (`collection_id` = the exhibition), then the worldwide country
 * timelines — those of the collections the instance file lists in
 * `timeline_collection_ids` when it has the field, else the legacy selection
 * above. Ordered by country (the country-less own chronology first), then
 * chronology (own, Discover Islamic Art's, Sharing History's), internal
 * name and id. CountryExporter names the countries of exactly these.
 *
 * `source` comes from the model: `thg_local` for the exhibition's own,
 * `sharing_history` for a timeline whose collection is in the context of a
 * project the Sharing History site is home to, else `mwnf3`.
 */
export async function selectTimelines(
  db: Database,
  exhibitionId: string,
  homeSites: HomeSites,
  timelineCollectionIds: readonly string[] | undefined
): Promise<ShippedTimeline[]> {
  const own = await db.query<TimelineRow>(
    `SELECT ${TIMELINE_COLUMNS} FROM timelines WHERE collection_id = ? ORDER BY id`,
    [exhibitionId]
  )
  const worldwide =
    timelineCollectionIds === undefined
      ? await selectLegacyWorldwideTimelines(db)
      : timelineCollectionIds.length === 0
        ? []
        : await db.query<TimelineRow>(
            `SELECT ${TIMELINE_COLUMNS} FROM timelines
             WHERE collection_id IN (${timelineCollectionIds.map(() => '?').join(', ')})
             ORDER BY id`,
            [...timelineCollectionIds]
          )

  const sharingHistoryProjects = [...homeSites.byProject].filter(([, slug]) => slug === 'sharinghistory').map(([id]) => id)
  const collectionIds = [...new Set(worldwide.map(t => t.collection_id).filter((id): id is string => !!id))].sort()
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

  const shipped = new Map<string, ShippedTimeline>()
  for (const timeline of own) shipped.set(timeline.id, { ...timeline, source: 'thg_local' })
  for (const timeline of worldwide) {
    if (shipped.has(timeline.id)) continue
    const source: TimelineSource =
      timeline.collection_id && sharingHistoryCollections.has(timeline.collection_id) ? 'sharing_history' : 'mwnf3'
    shipped.set(timeline.id, { ...timeline, source })
  }
  return orderTimelines([...shipped.values()])
}

const SOURCE_RANK: Record<string, number> = { thg_local: 0, mwnf3: 1, sharing_history: 2 }

/** The package's timeline order (see selectTimelines). */
export function orderTimelines<T extends { id: string; internal_name: string; country_id: string | null; source: TimelineSource }>(
  timelines: T[]
): T[] {
  const plain = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
  return [...timelines].sort(
    (a, b) =>
      (a.country_id === null ? 0 : 1) - (b.country_id === null ? 0 : 1) ||
      plain(a.country_id ?? '', b.country_id ?? '') ||
      (SOURCE_RANK[a.source ?? ''] ?? 3) - (SOURCE_RANK[b.source ?? ''] ?? 3) ||
      plain(a.internal_name, b.internal_name) ||
      plain(a.id, b.id)
  )
}

/**
 * The JS mirror of the SQL predicate below, kept next to the patterns it
 * evaluates so a test can pin the rule without a database. Both the query and
 * this function read the same `GLOBAL_TIMELINE_LIKE_PATTERNS`, so they cannot
 * drift apart.
 */
export function isGlobalCountryTimeline(backwardCompatibility: string | null | undefined): boolean {
  if (!backwardCompatibility) return false
  return GLOBAL_TIMELINE_LIKE_PATTERNS.some(pattern =>
    likePatternToRegExp(pattern).test(backwardCompatibility)
  )
}

/** Translates a MySQL LIKE pattern (`%`, `_`, `\_`, `\%`) into an anchored RegExp. */
function likePatternToRegExp(pattern: string): RegExp {
  let source = '^'
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index]!
    if (char === '\\' && index + 1 < pattern.length) {
      index += 1
      source += escapeRegExp(pattern[index]!)
    } else if (char === '%') {
      source += '.*'
    } else if (char === '_') {
      source += '.'
    } else {
      source += escapeRegExp(char)
    }
  }
  return new RegExp(source + '$')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class TimelineExporter extends BaseExporter {
  getName(): string {
    return 'Timelines'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting timelines.json / timeline_events.json...')

    const timelines = await selectTimelines(
      this.db,
      this.exhibition.id,
      this.context.homeSites,
      this.context.timelineCollectionIds
    )

    if (timelines.length === 0) {
      await this.writeJson('timelines.json', [])
      await this.writeJson('timeline_events.json', [])
      this.logger.warning('timelines.json (0 — no timelines found)')
      return { file: 'timelines.json', count: 0 }
    }

    const timelineIds = timelines.map(t => t.id)
    const events = await this.db.query<TimelineEventRow>(
      `SELECT id, timeline_id, year_from, year_to, year_from_ah, year_to_ah,
              date_from, date_to, display_order
       FROM timeline_events
       WHERE timeline_id IN (${this.placeholders(timelineIds.length)})
       ORDER BY timeline_id, display_order`,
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
      source: timeline.source,
    }))

    const countryCount = new Set(timelines.map(t => t.country_id).filter(Boolean)).size
    // Printed separately because conflating the two chronologies is exactly the
    // mistake this exporter exists to avoid: 37 worldwide timelines over 26
    // countries, plus 1 country-less chronology belonging to this exhibition.
    const localCount = timelines.filter(t => t.source === 'thg_local').length

    if (events.length === 0) {
      await this.writeJson('timelines.json', timelineOutput)
      await this.writeJson('timeline_events.json', [])
      this.logger.success(
        `timelines.json (${timelines.length} timelines — ${countryCount} countries + ` +
          `${localCount} exhibition-local, 0 events)`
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
         ORDER BY timeline_event_id, display_order`,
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
             ORDER BY tei.timeline_event_id, tei.display_order`,
            [...eventIds, ...this.memberItemIds]
          )
        : Promise.resolve([]),
    ])

    // dxa-api returns no date text for a Sharing History event (its SQL selects
    // `null eventDate`), so the galleries print its years only. The text stays
    // in the inventory; this site leaves it out, as legacy did.
    const sourceOfTimeline = new Map(timelines.map(t => [t.id, t.source]))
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
      `timelines.json (${timelines.length} timelines — ${countryCount} countries + ` +
        `${localCount} exhibition-local, ${eventOutput.length} events)`
    )

    return { file: 'timelines.json', count: timelines.length }
  }
}


