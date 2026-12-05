import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { loadSites, type Site } from '../../../shared/sites.mjs'
import { showsCountry } from '../../../shared/no-country.mjs'
import { BaseExporter } from './base-exporter.js'
import type { ExportResult } from '../core/types.js'
import {
  exhibitionLinks,
  exportFilename,
  holderPartnerId,
  itemTextFields,
  listsAbout,
  partnerItemIds,
  partnerLists,
  profileLanguages,
  sortRanks,
  timelineFacts,
  type CollectionRecord,
  type ItemRecord,
  type ItemText,
  type PartnerRecord,
  type PartnerText,
  type TimelineEventRecord,
} from '../core/site-fields.js'

/** The site whose mini-sites the exhibitions link to. */
const SITE_SLUG = 'baroqueart'

/** The partner types the Partners pages list. */
const PARTNER_LIST_TYPES = ['museum', 'institution'] as const

/**
 * The Permanent Collection's period and its steps (legacy's pclist_all.php
 * offered every quarter century from 1500 to 1800); the Timeline's period
 * when a date is left open (hcr_result.php).
 */
export const SITE_PERIOD = { start: 1500, end: 1800, step: 25 }

/**
 * The exhibitions' mini-sites: an exhibition's collection id → the mini-site's
 * origin, from the mini-site instance files whose parent is this site.
 */
export function minisiteOrigins(sites: readonly Site[] = loadSites()): Map<string, string> {
  const out = new Map<string, string>()
  for (const site of sites) {
    if (
      site.kind !== 'minisite' ||
      site.parent !== SITE_SLUG ||
      !site.rule ||
      !('collectionId' in site.rule)
    )
      continue
    out.set(site.rule.collectionId, site.origin)
  }
  return out
}

type PartnerRow = PartnerRecord & {
  languages?: string[]
  country_id?: string | null
  parent_id?: string | null
}

interface Manifest {
  languages?: string[]
  site?: { languages?: { code: string }[]; [key: string]: unknown }
  [key: string]: unknown
}

/**
 * The fields the site used to work out for itself (`core/site-fields.ts`),
 * added to the records the other exporters wrote. Runs after the item,
 * partner, collection and timeline exporters; it adds fields and files, and
 * changes none.
 */
export class SiteFieldsExporter extends BaseExporter {
  getName(): string {
    return 'SiteFieldsExporter'
  }

  private read<T>(file: string): T {
    return JSON.parse(readFileSync(resolve(this.context.outputDir, file), 'utf-8')) as T
  }

  private readOptional<T>(file: string): T | null {
    const path = resolve(this.context.outputDir, file)
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf-8')) as T) : null
  }

  async export(): Promise<ExportResult> {
    const items = this.read<ItemRecord[]>('items.json')
    const collections = this.read<CollectionRecord[]>('collections.json')
    const partners = this.read<PartnerRow[]>('partners.json')
    const countries = this.read<{ id: string; internal_name?: string | null }[]>('countries.json')
    const events = this.readOptional<TimelineEventRecord[]>('timeline_events.json') ?? []
    const manifest = this.read<Manifest>('manifest.json')

    const ranks = sortRanks(items)
    const partnerMap = new Map(partners.map(p => [p.id, p]))
    const { urls, onDisplayIn } = exhibitionLinks(collections, minisiteOrigins())

    const codes = [...new Set(partners.flatMap(p => p.languages ?? []))]
    const texts = new Map<string, Record<string, { description?: unknown }>>()
    for (const code of codes) {
      const byId = this.readOptional<Record<string, { description?: unknown }>>(`translations/partners.${code}.json`)
      if (byId) texts.set(code, byId)
    }

    // A country's name in a language, as the site's label read it: that
    // language's, else English, else the country's internal name, else its id.
    const countryTexts = (code: string): Record<string, { name?: string }> =>
      this.readOptional<Record<string, { name?: string }>>(`translations/countries.${code}.json`) ?? {}
    const englishCountries = countryTexts('en')
    const countryInternal = new Map(countries.map(c => [c.id, c.internal_name ?? null]))
    const countryNameIn = (code: string): ((id: string | null | undefined) => string) => {
      const own = code === 'en' ? englishCountries : countryTexts(code)
      return id => (id ? own[id]?.name || englishCountries[id]?.name || countryInternal.get(id) || id : '')
    }

    const englishItems = this.readOptional<Record<string, ItemText>>('translations/items.en.json') ?? {}
    const eventCountries = new Set(events.map(e => e.country_id).filter(Boolean))
    const englishText = (value: unknown): string | null =>
      typeof value === 'string' && value !== '' ? value : null
    const countryOf = (item: ItemRecord): string | null =>
      typeof item.country_id === 'string' ? item.country_id : null

    await this.writeJson(
      'items.json',
      items.map(item => ({
        ...item,
        sort_rank: ranks.get(item.id) ?? null,
        holder_partner_id: holderPartnerId(item, partnerMap),
        on_display_in: onDisplayIn.get(item.id) ?? [],
        export_filename: exportFilename(item),
        show_country: showsCountry(item),
        has_timeline: eventCountries.has(countryOf(item)),
        facet_province: englishText(englishItems[item.id]?.province),
        citation_writers: englishText(englishItems[item.id]?.author),
      }))
    )

    // Each language's item texts gain their ready lines (`itemTextFields`).
    const itemById = new Map(items.map(item => [item.id, item]))
    let lines = 0
    for (const code of manifest.languages ?? []) {
      const file = `translations/items.${code}.json`
      const byId = this.readOptional<Record<string, ItemText>>(file)
      if (!byId) continue
      const countryName = countryNameIn(code)
      const out: Record<string, ItemText> = {}
      for (const [id, text] of Object.entries(byId)) {
        const item = itemById.get(id)
        const fields = item ? itemTextFields(text, countryName(countryOf(item)), showsCountry(item)) : {}
        lines += Object.keys(fields).length
        out[id] = { ...text, ...fields }
      }
      await this.writeJson(file, out)
    }

    await this.writeJson(
      'collections.json',
      collections.map(collection => ({ ...collection, url: urls.get(collection.id) ?? null }))
    )

    const englishPartners = new Map(
      Object.entries(this.readOptional<Record<string, PartnerText>>('translations/partners.en.json') ?? {})
    )
    await this.writeJson(
      'partners.json',
      partners.map(partner => ({
        ...partner,
        item_ids: partnerItemIds(partner, items, ranks),
        profile_languages: profileLanguages(partner.id, partner.languages ?? [], texts),
        lists_about: listsAbout(englishPartners.get(partner.id)),
      }))
    )

    // The partner lists per type and page language: the labels are English,
    // a group's region is the page language's.
    const siteLanguages = (manifest.site?.languages ?? []).map(l => l.code)
    const lists: Record<string, Record<string, unknown>> = {}
    for (const type of PARTNER_LIST_TYPES) {
      const byLanguage: Record<string, unknown> = {}
      for (const code of siteLanguages) {
        const local = new Map(
          Object.entries(
            this.readOptional<Record<string, PartnerText>>(`translations/partners.${code}.json`) ?? {}
          )
        )
        byLanguage[code] = partnerLists(partners, type, englishPartners, local, countryNameIn('en'))
      }
      lists[type] = byLanguage
    }
    await this.writeJson('partner_lists.json', lists)

    await this.writeJson('manifest.json', {
      ...manifest,
      site: { ...manifest.site, period: SITE_PERIOD, timeline: timelineFacts(events, items) },
    })

    const linked = [...onDisplayIn.values()].reduce((n, list) => n + list.length, 0)
    this.logger.info(
      `Site fields: ${ranks.size} ranks, ${urls.size} mini-site addresses, ${linked} "on display in" links, ${lines} text lines`
    )
    return {
      file: 'items.json, collections.json, partners.json, partner_lists.json, manifest.json, translations/items.* (site fields)',
      count: items.length,
    }
  }
}
