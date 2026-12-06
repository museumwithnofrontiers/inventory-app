import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'
import { isoCountryCode } from '../../../shared/iso-codes.mjs'
import { hubTimelineScope } from './timeline-exporter.js'

interface CountryRow {
  id: string
  internal_name: string
  backward_compatibility: string
}

interface CountryTranslationRow {
  country_id: string
  language_id: string
  name: string
}

/**
 * `countries.json` — every country the package names: the partners'
 * (the partners page groups the directory by country name), the hub's
 * objects' and the country timelines' (pass 3, A3: the shared viewer names a
 * timeline's country and puts its `iso_code` in URLs from this file, instead
 * of reading it out of the timeline's legacy key). The shape is dxa-gallery's.
 */
export class CountryExporter extends BaseExporter {
  getName(): string {
    return 'Countries'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting countries.json...')

    const partnerIds = await this.partnerIds()
    const [byPartners, byItems, byTimelines] = await Promise.all([
      partnerIds.length === 0
        ? Promise.resolve([] as { country_id: string }[])
        : this.db.query<{ country_id: string }>(
            `SELECT DISTINCT country_id FROM partners
             WHERE id IN (${this.placeholders(partnerIds.length)}) AND country_id IS NOT NULL`,
            partnerIds
          ),
      this.memberItemIds.length === 0
        ? Promise.resolve([] as { country_id: string }[])
        : this.db.query<{ country_id: string }>(
            `SELECT DISTINCT country_id FROM items
             WHERE id IN (${this.placeholders(this.memberItemIds.length)}) AND country_id IS NOT NULL`,
            this.memberItemIds
          ),
      // The same timelines as timelines.json (TimelineExporter).
      (scope => this.db.query<{ country_id: string }>(
        `SELECT DISTINCT country_id FROM timelines
         WHERE ${scope.where}
           AND country_id IS NOT NULL`,
        scope.params
      ))(hubTimelineScope(this.context.timelineCollections)),
    ])

    const countryIds = [...new Set([...byPartners, ...byItems, ...byTimelines].map(row => row.country_id))].sort()
    if (countryIds.length === 0) {
      await this.writeJson('countries.json', [])
      this.logger.warning('countries.json (0 countries referenced)')
      return { file: 'countries.json', count: 0 }
    }

    const countryPh = this.placeholders(countryIds.length)
    const [countries, translations] = await Promise.all([
      this.db.query<CountryRow>(
        `SELECT id, internal_name, backward_compatibility
         FROM countries WHERE id IN (${countryPh}) ORDER BY id`,
        countryIds
      ),
      this.db.query<CountryTranslationRow>(
        // Row order is unspecified; sorted so two exports of one database are byte-identical.
        `SELECT country_id, language_id, name
         FROM country_translations WHERE country_id IN (${countryPh})
         ORDER BY country_id, language_id`,
        countryIds
      ),
    ])

    const langCodeMap = await this.buildLangCodeMap()
    const byLang = new Map<string, Record<string, unknown>>()
    for (const row of translations) {
      const code = langCodeMap.get(row.language_id)
      if (!code) continue
      const bucket = byLang.get(code) ?? {}
      bucket[row.country_id] = { name: row.name }
      byLang.set(code, bucket)
    }
    await this.writeTranslationFiles('countries', byLang)

    const output = countries.map(country => ({
      id: country.id,
      // The imported key, kept for comparison only: no logic reads it. It used
      // to ship as `code` for the shared viewer's fallback (pass 8, W1r).
      backward_compatibility: country.backward_compatibility,
      // ISO 3166-1 alpha-2, derived from the inventory's ISO-3 id: what the
      // shared viewer puts in URLs instead of the legacy code (pass 1, I11).
      iso_code: isoCountryCode(country.id),
      internal_name: country.internal_name,
    }))

    await this.writeJson('countries.json', output)
    this.logger.success(`countries.json (${output.length} countries)`)

    return { file: 'countries.json', count: output.length }
  }
}
