import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

/** Legacy address → record id, for one kind of legacy address. */
export type LegacyPathMap = Record<string, string>

export interface LegacyPaths {
  /** `<country>/<legacy id>` (legacy's `/partner/<country>/<id>`) → partner id. */
  partners: LegacyPathMap
  /** The item's legacy dbUid path, lower case (legacy's `/item/<db>/<…>`) → item id. */
  items: LegacyPathMap
}

/**
 * The address segments a partner's legacy key stands for, as the gallery
 * sites' `/partner/:country/:id` route spells them: `mwnf3:museums:Mus21:ua`
 * → `ua/Mus21`, and Sharing History's `mwnf3_sharing_history:sh_partners:at_01_d`
 * → `at/at_01_d` (the country is the key's own prefix). Null for any other key.
 */
export function partnerLegacyPath(key: string | null | undefined): string | null {
  const parts = String(key ?? '').split(':')
  if (parts[0] === 'mwnf3_sharing_history' && parts.length === 3 && parts[2]) {
    const country = parts[2].split('_')[0]
    return country ? `${country}/${parts[2]}` : null
  }
  if (parts[0] === 'mwnf3' && parts.length === 4 && parts[2] && parts[3]) return `${parts[3]}/${parts[2]}`
  return null
}

/**
 * The dbUid path an item's legacy key stands for: the key's segments joined by
 * `/`, lower case (`mwnf3:objects:ISL:dz:Mus01:24` → `mwnf3/objects/isl/dz/mus01/24`).
 * The gallery sites' item URL kept that path and matched it without regard to
 * case. Null when the item has no key.
 */
export function itemLegacyPath(key: string | null | undefined): string | null {
  const parts = String(key ?? '').split(':')
  return parts.length > 1 && parts.every(Boolean) ? parts.join('/').toLowerCase() : null
}

/**
 * `legacy_paths.json` — a gallery site's legacy addresses, resolved (pass 3, V6).
 *
 * The gallery sites resolved a legacy partner or item address by matching the
 * address against each record's `backward_compatibility`. They look it up here
 * instead, so that no viewer logic reads that field. The map is cut at export,
 * from the keys of the partners and items this package ships (the
 * frozen-at-cutover exception the explore and hub exporters also use): it runs
 * after the partner and item exporters and reads what they wrote.
 */
export class LegacyPathsExporter extends BaseExporter {
  getName(): string {
    return 'LegacyPaths'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting legacy_paths.json...')
    const [partners, items] = await Promise.all([this.written('partners.json'), this.written('items.json')])
    const output: LegacyPaths = {
      partners: pathMap(partners, partnerLegacyPath),
      items: pathMap(items, itemLegacyPath),
    }
    await this.writeJson('legacy_paths.json', output)
    const partnerCount = Object.keys(output.partners).length
    const itemCount = Object.keys(output.items).length
    this.logger.success(`legacy_paths.json (${partnerCount} partners, ${itemCount} items)`)
    return { file: 'legacy_paths.json', count: partnerCount + itemCount }
  }

  private async written(filename: string): Promise<KeyedRecord[]> {
    const text = await readFile(resolve(this.context.outputDir, filename), 'utf-8')
    const rows = JSON.parse(text) as unknown
    return Array.isArray(rows) ? (rows as KeyedRecord[]) : []
  }
}

interface KeyedRecord {
  id: string
  backward_compatibility?: string | null
}

function pathMap(rows: KeyedRecord[], pathOf: (key: string | null | undefined) => string | null): LegacyPathMap {
  const entries = new Map<string, string>()
  for (const row of rows) {
    const path = pathOf(row.backward_compatibility)
    // Two records on one address cannot both be reached; the first by id wins.
    if (path !== null && (!entries.has(path) || row.id < (entries.get(path) as string))) entries.set(path, row.id)
  }
  return Object.fromEntries([...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
