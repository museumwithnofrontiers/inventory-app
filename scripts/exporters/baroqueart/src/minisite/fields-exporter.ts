import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { loadSites, type Site } from '../../../shared/sites.mjs'
import { showsCountry } from '../../../shared/no-country.mjs'
import { BaseExporter } from '../exporters/base-exporter.js'
import type { ExportResult } from '../core/types.js'
import { exportFilename, type ItemRecord } from '../core/site-fields.js'

/**
 * The importer's title for a page or theme legacy had none for in a language
 * ("Theme 5"; the Artistic Introduction's "Artintro Page 15"): legacy printed
 * none, so the package flags it (`title_placeholder`).
 */
export const PLACEHOLDER_TITLE = /^(Artintro )?(Theme|Page) \d+$/

/** The texts of an exhibition the mini-site reads from the translation's `extra`, shipped under their own names. */
export const NAMED_EXTRA_TEXTS = ['intro_text', 'intro_header', 'exhibition_credits'] as const

type CollectionText = { title?: unknown; extra?: unknown; [key: string]: unknown }

/** One language's text of a collection with its named texts and its placeholder flag added. */
export function collectionTextFields(text: CollectionText): Record<string, unknown> {
  const extra =
    text.extra && typeof text.extra === 'object' && !Array.isArray(text.extra)
      ? (text.extra as Record<string, unknown>)
      : {}
  const fields: Record<string, unknown> = {}
  for (const key of NAMED_EXTRA_TEXTS) {
    const value = extra[key]
    if (typeof value === 'string' && value !== '') fields[key] = value
  }
  if (typeof text.title === 'string' && PLACEHOLDER_TITLE.test(text.title))
    fields.title_placeholder = true
  return fields
}

/**
 * A collection text without its `extra`: once its named texts are lifted out,
 * what is left there is the instance file's legacy settings
 * (`legacy_exhibition`: the old address, status, project code, portal image
 * path and order), which no site reads and no package ships.
 */
export function withoutExtra(text: CollectionText): Record<string, unknown> {
  const { extra: _extra, ...rest } = text
  return rest
}

/** The parent site's origin, from the sites list; null when it has no entry. */
export function parentOrigin(
  parentKey: string,
  sites: readonly Site[] = loadSites()
): string | null {
  return sites.find(site => site.slug === parentKey && site.kind !== 'minisite')?.origin ?? null
}

/**
 * A mini-site's ready fields, added to what the other exporters wrote (S19,
 * S26, S28, S29, S30): each item's `export_filename` and `show_country`;
 * each collection text's named exhibition texts and `title_placeholder`, in
 * place of its `extra` (A12); and
 * in `manifest.site`, the parent site's address (`parent.url`) and the
 * curators, each with the address of its partner page there.
 */
export class MinisiteFieldsExporter extends BaseExporter {
  getName(): string {
    return 'MinisiteFieldsExporter'
  }

  private readOptional<T>(file: string): T | null {
    const path = resolve(this.context.outputDir, file)
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf-8')) as T) : null
  }

  async export(): Promise<ExportResult> {
    const scope = this.context.scope
    if (!scope) throw new Error('MinisiteFieldsExporter runs for a mini-site only')

    const items = this.readOptional<ItemRecord[]>('items.json') ?? []
    await this.writeJson(
      'items.json',
      items.map(item => ({
        ...item,
        export_filename: exportFilename(item),
        show_country: showsCountry(item),
      }))
    )

    const manifest = this.readOptional<{
      languages?: string[]
      site?: { parent?: Record<string, unknown>; [key: string]: unknown }
      [key: string]: unknown
    }>('manifest.json')
    if (!manifest) throw new Error('manifest.json is missing')

    let flagged = 0
    for (const code of manifest.languages ?? []) {
      const file = `translations/collections.${code}.json`
      const byId = this.readOptional<Record<string, CollectionText>>(file)
      if (!byId) continue
      const out: Record<string, unknown> = {}
      for (const [id, text] of Object.entries(byId)) {
        const fields = collectionTextFields(text)
        if (fields.title_placeholder) flagged++
        out[id] = { ...withoutExtra(text), ...fields }
      }
      await this.writeJson(file, out)
    }

    const origin = parentOrigin(scope.parentKey)
    const parentUrl = origin ? `${origin}/#/` : null
    await this.writeJson('manifest.json', {
      ...manifest,
      site: {
        ...manifest.site,
        parent: { ...manifest.site?.parent, url: parentUrl },
        curators: scope.partnerIds.map(id => ({
          partner_id: id,
          url: origin ? `${origin}/#/partner/${encodeURIComponent(id)}` : null,
        })),
      },
    })

    this.logger.info(
      `Mini-site fields: ${items.length} items, ${scope.partnerIds.length} curators, ${flagged} placeholder titles`
    )
    return {
      file: 'items.json, manifest.json, translations/collections.* (mini-site fields)',
      count: items.length,
    }
  }
}
