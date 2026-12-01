import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { PackageData } from './readiness.js'

type Rec = Record<string, unknown> & { id: string }

/** The whole package: every entity file by name, and the texts. */
export interface ModelPackage extends PackageData {
  /** Every `<entity>.json` array, by entity name (`items`, `item_links` …). */
  entities: Record<string, Rec[]>
}

/** Reads an exported collection-site package back from its directory. */
export function loadPackage(dir: string): ModelPackage {
  const read = <T>(file: string, fallback: T): T =>
    existsSync(join(dir, file)) ? (JSON.parse(readFileSync(join(dir, file), 'utf8')) as T) : fallback
  const manifest = read<Record<string, unknown> | null>('manifest.json', null)
  if (!manifest || manifest['format'] !== 'collection-site') throw new Error(`${dir} is not a collection-site package`)
  const texts: PackageData['texts'] = {}
  if (existsSync(join(dir, 'translations'))) {
    for (const file of readdirSync(join(dir, 'translations')).sort()) {
      const match = /^(.+)\.([a-z]{3})\.json$/.exec(file)
      if (!match) continue
      const [, entity, language] = match as unknown as [string, string, string]
      ;(texts[entity] ??= {})[language] = read(join('translations', file), {})
    }
  }
  const entities: Record<string, Rec[]> = {}
  for (const file of readdirSync(dir).sort()) {
    const match = /^(.+)\.json$/.exec(file)
    if (!match || file === 'manifest.json') continue
    const data = read<unknown>(file, [])
    if (Array.isArray(data)) entities[match[1]!] = data as Rec[]
  }
  const entity = (name: string): Rec[] => entities[name] ?? []
  return {
    manifest,
    collections: entity('collections'),
    placements: entity('placements'),
    items: entity('items'),
    partners: entity('partners'),
    timelines: entity('timelines'),
    timeline_events: entity('timeline_events'),
    texts,
    entities,
  }
}
