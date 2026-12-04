import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { loadSites, type Site } from '../../../shared/sites.mjs'
import { BaseExporter } from './base-exporter.js'
import type { ExportResult } from '../core/types.js'
import {
  exhibitionLinks,
  holderPartnerId,
  partnerItemIds,
  profileLanguages,
  sortRanks,
  type CollectionRecord,
  type ItemRecord,
  type PartnerRecord,
} from '../core/site-fields.js'

/** The site whose mini-sites the exhibitions link to. */
const SITE_SLUG = 'baroqueart'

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

/**
 * The fields the site used to work out for itself (`core/site-fields.ts`),
 * added to the records the other exporters wrote. Runs after the item,
 * partner and collection exporters; it adds fields and changes none.
 */
export class SiteFieldsExporter extends BaseExporter {
  getName(): string {
    return 'SiteFieldsExporter'
  }

  private read<T>(file: string): T {
    return JSON.parse(readFileSync(resolve(this.context.outputDir, file), 'utf-8')) as T
  }

  async export(): Promise<ExportResult> {
    const items = this.read<ItemRecord[]>('items.json')
    const collections = this.read<CollectionRecord[]>('collections.json')
    const partners = this.read<(PartnerRecord & { languages?: string[] })[]>('partners.json')

    const ranks = sortRanks(items)
    const partnerMap = new Map(partners.map(p => [p.id, p]))
    const { urls, onDisplayIn } = exhibitionLinks(collections, minisiteOrigins())

    const codes = [...new Set(partners.flatMap(p => p.languages ?? []))]
    const texts = new Map<string, Record<string, { description?: unknown }>>()
    for (const code of codes) {
      const file = resolve(this.context.outputDir, `translations/partners.${code}.json`)
      if (existsSync(file)) texts.set(code, JSON.parse(readFileSync(file, 'utf-8')))
    }

    await this.writeJson(
      'items.json',
      items.map(item => ({
        ...item,
        sort_rank: ranks.get(item.id) ?? null,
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
      partners.map(partner => ({
        ...partner,
        item_ids: partnerItemIds(partner, items, ranks),
        profile_languages: profileLanguages(partner.id, partner.languages ?? [], texts),
      }))
    )

    const linked = [...onDisplayIn.values()].reduce((n, list) => n + list.length, 0)
    this.logger.info(
      `Site fields: ${ranks.size} ranks, ${urls.size} mini-site addresses, ${linked} "on display in" links`
    )
    return {
      file: 'items.json, collections.json, partners.json (site fields)',
      count: items.length,
    }
  }
}
