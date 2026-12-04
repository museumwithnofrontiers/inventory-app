import type { ExportResult } from '../core/types.js'
import { BaseExporter } from './base-exporter.js'

/** Legacy key → record id, for one kind of legacy address. */
export type LegacyPathMap = Record<string, string>

export interface LegacyPaths {
  /** `<country>/<museum id>` (legacy's `/partner/<database>/<country>/<museum id>`) → partner id. */
  partners: LegacyPathMap
  /** `<database>/<country>/<museum id>/<number>` (legacy's `/database-item/…`) → item id. */
  items: LegacyPathMap
}

/**
 * The legacy address segments a partner key stands for:
 * `mwnf3:museums:<museum>:<country>` → `<country>/<museum>`. Null for any
 * other key.
 */
export function partnerLegacyPath(key: string | null): string | null {
  const parts = key?.split(':')
  if (!parts || parts.length !== 4 || parts[0] !== 'mwnf3' || parts[1] !== 'museums') return null
  const [, , museum, country] = parts
  return museum && country ? `${country}/${museum}` : null
}

/**
 * The legacy address segments an object key stands for:
 * `mwnf3:objects:<database>:<country>:<museum>:<number>` →
 * `<database>/<country>/<museum>/<number>`. Null for any other key: legacy's
 * hub addressed objects only.
 */
export function itemLegacyPath(key: string | null): string | null {
  const parts = key?.split(':')
  if (!parts || parts.length !== 6 || parts[0] !== 'mwnf3' || parts[1] !== 'objects') return null
  const segments = parts.slice(2)
  return segments.every(Boolean) ? segments.join('/') : null
}

/**
 * `legacy_paths.json` — the hub's legacy addresses, resolved (pass 1, W1).
 *
 * galleries.museumwnf.org addressed a partner and an object by its legacy
 * key's parts. The website resolved those addresses itself by rebuilding the
 * key and matching `backward_compatibility`; it looks them up here instead,
 * so that the records can stop carrying their legacy keys. The legacy
 * knowledge stays in the exporter, read from the imported keys, and only for
 * the records this package ships.
 */
export class LegacyPathsExporter extends BaseExporter {
  getName(): string {
    return 'LegacyPaths'
  }

  async export(): Promise<ExportResult> {
    this.logger.info('Exporting legacy_paths.json...')

    const partnerIds = await this.partnerIds()
    const [partners, items] = await Promise.all([
      partnerIds.length > 0
        ? this.db.query<{ id: string; backward_compatibility: string | null }>(
            `SELECT id, backward_compatibility FROM partners
             WHERE id IN (${this.placeholders(partnerIds.length)}) ORDER BY id`,
            partnerIds
          )
        : Promise.resolve([]),
      this.memberItemIds.length > 0
        ? this.db.query<{ id: string; backward_compatibility: string | null }>(
            `SELECT id, backward_compatibility FROM items
             WHERE id IN (${this.placeholders(this.memberItemIds.length)}) ORDER BY id`,
            this.memberItemIds
          )
        : Promise.resolve([]),
    ])

    const output: LegacyPaths = {
      partners: pathMap(partners, partnerLegacyPath),
      items: pathMap(items, itemLegacyPath),
    }
    await this.writeJson('legacy_paths.json', output)
    const count = Object.keys(output.partners).length + Object.keys(output.items).length
    this.logger.success(
      `legacy_paths.json (${Object.keys(output.partners).length} partners, ${Object.keys(output.items).length} objects)`
    )
    return { file: 'legacy_paths.json', count }
  }
}

function pathMap(
  rows: { id: string; backward_compatibility: string | null }[],
  pathOf: (key: string | null) => string | null
): LegacyPathMap {
  const entries = rows
    .map(row => [pathOf(row.backward_compatibility), row.id] as const)
    .filter((entry): entry is readonly [string, string] => entry[0] !== null)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return Object.fromEntries(entries)
}
