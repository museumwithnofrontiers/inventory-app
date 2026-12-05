import { existsSync, readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { loadSites, type Site } from '../../../shared/sites.mjs'
import { exhibitionLinks, introductionLinks, minisiteOrigins } from '../../../shared/minisite-links.mjs'
import { BaseExporter } from './base-exporter.js'
import type { ExportResult } from '../core/types.js'
import {
  dynastyCounts,
  dynastyLine,
  dynastyRanks,
  eventRanks,
  holderPartnerId,
  isFurtherAssociated,
  patronsLine,
  type DynastyRecord,
  type EventRecord,
  type ItemRecord,
} from '../core/site-fields.js'

/** The site whose mini-sites the exhibitions and the introduction link to. */
const SITE_SLUG = 'islamicart'

type Texts = Record<string, Record<string, unknown>>

/**
 * The fields the site used to work out for itself (`core/site-fields.ts`,
 * `shared/minisite-links.mjs`), added to the records the other exporters
 * wrote. Runs last, on the main site's package only; it adds fields and
 * changes none.
 */
export class SiteFieldsExporter extends BaseExporter {
  constructor(
    context: ConstructorParameters<typeof BaseExporter>[0],
    private readonly sites: readonly Site[] = loadSites()
  ) {
    super(context)
  }

  getName(): string {
    return 'SiteFieldsExporter'
  }

  private path(file: string): string {
    return resolve(this.context.outputDir, file)
  }

  private read<T>(file: string): T {
    return JSON.parse(readFileSync(this.path(file), 'utf-8')) as T
  }

  /** Each language's texts of `entity`, by language code. */
  private texts(entity: string): Map<string, Texts> {
    const dir = this.path('translations')
    const out = new Map<string, Texts>()
    if (!existsSync(dir)) return out
    for (const file of readdirSync(dir).sort()) {
      const match = new RegExp(`^${entity}\\.([a-z]{2,3})\\.json$`).exec(file)
      if (match) out.set(match[1]!, this.read<Texts>(`translations/${file}`))
    }
    return out
  }

  async export(): Promise<ExportResult> {
    const items = this.read<ItemRecord[]>('items.json')
    const collections = this.read<Parameters<typeof exhibitionLinks>[0][number][]>('collections.json')
    const partners = this.read<{ id: string; level?: string | null }[]>('partners.json')
    const partnerMap = new Map(partners.map(p => [p.id, p]))
    const dynasties = this.read<DynastyRecord[]>('dynasties.json')
    const events = this.read<EventRecord[]>('timeline_events.json')

    // V33: the mini-sites' addresses and, per item, the exhibition pages that place it.
    const origins = minisiteOrigins(this.sites, SITE_SLUG)
    const { urls, onDisplayIn } = exhibitionLinks(collections, origins)
    for (const [id, url] of introductionLinks(collections, origins)) urls.set(id, url)

    // V15, V19: orders and counts.
    const dynastyRank = dynastyRanks(dynasties)
    const counts = dynastyCounts(items)
    const eventRank = eventRanks(events)

    // V14: by the English name, as legacy's list did.
    const partnerTexts = this.texts('partners')
    const english = partnerTexts.get('en') ?? {}

    await this.writeJson(
      'items.json',
      items.map(item => ({
        ...item,
        holder_partner_id: holderPartnerId(item, partnerMap),
        on_display_in: onDisplayIn.get(item.id) ?? [],
      }))
    )
    await this.writeJson(
      'collections.json',
      collections.map(collection => ({ ...collection, url: urls.get(collection.id) ?? null }))
    )
    await this.writeJson(
      'partners.json',
      partners.map(partner => ({ ...partner, is_further_associated: isFurtherAssociated(english[partner.id]?.['name']) }))
    )
    await this.writeJson(
      'dynasties.json',
      dynasties.map(dynasty => ({
        ...dynasty,
        sort_rank: dynastyRank.get(dynasty.id) ?? null,
        object_count: counts.get(dynasty.id)?.object_count ?? 0,
        monument_count: counts.get(dynasty.id)?.monument_count ?? 0,
      }))
    )
    await this.writeJson(
      'timeline_events.json',
      events.map(event => ({ ...event, sort_rank: eventRank.get(event.id) ?? null }))
    )

    // V26, V27: the sheet's composed lines, in each language's texts.
    const itemById = new Map(items.map(item => [item.id, item]))
    const dynastyTexts = this.texts('dynasties')
    let lines = 0
    for (const [code, texts] of this.texts('items')) {
      const names = dynastyTexts.get(code) ?? {}
      const out: Texts = {}
      for (const [id, text] of Object.entries(texts)) {
        const item = itemById.get(id)
        const extra: Record<string, unknown> = {}
        if (item && (item.type === 'object' || item.type === 'monument')) {
          const line = dynastyLine(text['dynasty'], item.dynasty_ids ?? [], names as Record<string, { name?: unknown }>)
          if (line) extra['dynasty_line'] = line
          if (item.type === 'monument') {
            const patrons = patronsLine(text)
            if (patrons !== null) extra['patrons_line'] = patrons
          }
        }
        lines += Object.keys(extra).length
        out[id] = { ...text, ...extra }
      }
      await this.writeJson(`translations/items.${code}.json`, out)
    }

    const linked = [...onDisplayIn.values()].reduce((n, list) => n + list.length, 0)
    this.logger.info(
      `Site fields: ${urls.size} mini-site addresses, ${linked} "on display in" links, ${dynastyRank.size} dynasty ranks, ${eventRank.size} event ranks, ${lines} composed lines`
    )
    return {
      file: 'items, collections, partners, dynasties, timeline_events (+ item texts): site fields',
      count: items.length,
    }
  }
}
