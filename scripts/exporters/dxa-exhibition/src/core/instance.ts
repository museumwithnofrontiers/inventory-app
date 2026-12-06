import { existsSync, readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'

/**
 * The resolved contents of one `scripts/exporters/instances/<slug>.json` file
 * — the per-site scope this exporter takes instead of a hardcoded legacy id.
 * `kind` is always `'exhibition'` here; a `dxa-gallery` instance file (`kind:
 * 'gallery'`) is refused rather than silently accepted, because an exhibition
 * exporter would otherwise run against a collection with no curated theme
 * tree and produce an empty `themes.json`/`related_content.json` with nothing
 * to say why.
 */
export interface Instance {
  kind: 'exhibition'
  /** Kebab-case site slug — the output directory and `manifest.site.key`. */
  slug: string
  /** Display name — the banner and log lines. */
  name: string
  /** `collections.id` this exporter is pinned to for this run. */
  collectionId: string
  /** The npm package this instance publishes as. */
  packageName: string
  /**
   * The languages the site publishes (`languages_enabled`, 2-char codes):
   * `exhibition.json`'s `languages_enabled` and `manifest.site.languages`.
   * Required (pass 8, E2a): legacy's per-language `enabled` flag is not read.
   */
  languagesEnabled: string[]
  /** The site's own settings (pass 8, E2a), named fields of its instance file. */
  site: ExhibitionSiteSettings
  /**
   * The projects whose records' sheets carry legacy's Explore-partner notice
   * (`notice_project_ids`, project UUIDs, read as the dxa-gallery exporter
   * reads it; pass 6). Empty when the file names none.
   */
  noticeProjectIds: string[]
  /**
   * The collections whose timelines the package ships as the worldwide
   * country timelines (`timeline_collection_ids`, collection UUIDs; pass 6).
   * Absent: the timeline exporter keeps its current selection.
   */
  timelineCollectionIds?: string[]
  /**
   * Contexts an item's text may come from after the exhibition's and its
   * project's (`text_context_ids`, context UUIDs, in the file's order; pass 6,
   * decision C). Empty when the file names none.
   */
  textContextIds: string[]
  /**
   * The item the home page banner links to, when it is not the exhibition's
   * cover item (`homepage_item_id`, an item UUID; pass 6). Absent: the cover item.
   */
  homepageItemId?: string
}

/**
 * An exhibition site's own settings, written once into its instance file
 * from legacy's `thg_gallery` and `exhibition_i18n` rows (pass 8, E2a) and
 * kept there by hand: the exporter reads these names only, never the
 * importer-written `collections` blocks.
 */
export interface ExhibitionSiteSettings {
  /** Partners the site never lists or links (`hidden_partner_ids`, partner UUIDs). */
  hiddenPartnerIds: string[]
  /** The site's own chronology (`has_timeline`). */
  hasTimeline: boolean
  /** The worldwide country chronology (`has_country_timeline`). */
  hasCountryTimeline: boolean
  /** The banner and home page pictures, the site's chrome files by their legacy media path. */
  bannerImagePath: string | null
  homepageImagePath: string | null
  /** The welcome pop-up, by language code: its text and whether it opens (`popup`). */
  popup: Record<string, { text: string; show: boolean }>
}

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PACKAGE_NAME_PATTERN = /^@museumwnf\/[a-z0-9-]+-data$/

const KNOWN_FIELDS = new Set([
  'kind',
  'slug',
  'name',
  'collection_id',
  'package_name',
  'languages_enabled',
  // The site's own project (shared/site-configuration.mjs `siteProjectId`).
  'project_id',
  'notice_project_ids',
  'timeline_collection_ids',
  'text_context_ids',
  'homepage_item_id',
  'hidden_partner_ids',
  'has_timeline',
  'has_country_timeline',
  'banner_image_path',
  'homepage_image_path',
  'popup',
  'collections',
])

/**
 * Resolves the `--instance` CLI value to a file path.
 *
 * A bare name (no `/`, no `\`, no `.json` suffix) is looked up in the shared
 * `scripts/exporters/instances/` directory next to every exporter package —
 * `resolve(process.cwd(), '..', 'instances', '<ref>.json')` — so `--instance
 * water-in-islam` finds `../instances/water-in-islam.json` regardless of
 * which exporter directory is the cwd. Anything else (a path containing `/`
 * or `\`, or already ending in `.json`) is treated as a path relative to
 * `process.cwd()` instead, so a one-off or test fixture instance file does
 * not have to live in the shared directory.
 */
export function resolveInstancePath(ref: string): string {
  const looksLikePath = ref.includes('/') || ref.includes('\\') || ref.endsWith('.json')
  if (looksLikePath) {
    return resolve(process.cwd(), ref)
  }
  return resolve(process.cwd(), '..', 'instances', `${ref}.json`)
}

/**
 * The collection UUIDs of every website, read from all the instance files:
 * galleries and exhibitions alike, whichever exporter builds them. A
 * standalone site names no collection and adds none.
 */
export function loadSiteCollectionIds(
  dir: string = resolve(process.cwd(), '..', 'instances')
): Set<string> {
  const ids = new Set<string>()
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
    const path = resolve(dir, file)
    let data: unknown
    try {
      data = JSON.parse(readFileSync(path, 'utf-8'))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Invalid JSON in instance file ${path}: ${message}`, { cause: err })
    }
    const collectionId = (data as Record<string, unknown> | null)?.['collection_id']
    // A site made in the panel (kind "collection", #2727) has no legacy host
    // to link to from a legacy site's lists: left out until sites list each
    // other (#2727 D7).
    if ((data as Record<string, unknown> | null)?.['kind'] === 'collection') continue
    if (typeof collectionId === 'string') ids.add(collectionId)
  }
  if (ids.size === 0) {
    throw new Error(`No instance file in ${dir} names a collection_id.`)
  }
  return ids
}

/**
 * Where each project's records live in the new estate, as the instance files
 * say it: a standalone site lists the projects it is home to (`project_ids`),
 * and a gallery or exhibition site is home to its collection's own project,
 * which the exporter reads from the database (`bySiteCollection`). The
 * dxa-gallery exporter's `loadHomeSites` reads the same files the same way.
 */
export interface HomeSites {
  /** Project UUID → slug of the standalone site that is its home. */
  byProject: ReadonlyMap<string, string>
  /** Collection UUID → slug of the gallery or exhibition site built from it. */
  bySiteCollection: ReadonlyMap<string, string>
}

export function loadHomeSites(dir: string = resolve(process.cwd(), '..', 'instances')): HomeSites {
  const byProject = new Map<string, string>()
  const bySiteCollection = new Map<string, string>()
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
    const path = resolve(dir, file)
    let data: Record<string, unknown>
    try {
      data = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, unknown>
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Invalid JSON in instance file ${path}: ${message}`, { cause: err })
    }
    const slug = data['slug']
    if (typeof slug !== 'string') continue
    const projectIds = data['project_ids']
    if (projectIds !== undefined) {
      if (!Array.isArray(projectIds) || projectIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
        throw new Error(`Instance file ${path}: "project_ids" must be an array of lowercase UUIDs.`)
      }
      for (const id of projectIds as string[]) {
        const other = byProject.get(id)
        if (other && other !== slug) {
          throw new Error(`Instance file ${path}: project ${id} is already the home of "${other}".`)
        }
        byProject.set(id, slug)
      }
    }
    const kind = data['kind']
    const collectionId = data['collection_id']
    if ((kind === 'gallery' || kind === 'exhibition') && typeof collectionId === 'string') {
      bySiteCollection.set(collectionId, slug)
    }
  }
  return { byProject, bySiteCollection }
}

/** An exhibition that has a site of its own, an online exhibition's or a mini-site's. */
export interface ExhibitionSite {
  slug: string
  kind: 'exhibition' | 'minisite'
  /** A mini-site's project: the first its parent site lists; null for an online exhibition. */
  projectId: string | null
  /** A mini-site's parent site slug (`parent` in its instance file); null for an online exhibition. */
  parent?: string | null
}

/**
 * The root collection of every exhibition that has a site of its own, read
 * from all the instance files, with the project a mini-site's parent site is
 * home to first (legacy named the exhibition's project above its lines). The
 * dxa-gallery exporter's `loadHomeSites` reads the same files the same way.
 */
export function loadExhibitionSites(
  dir: string = resolve(process.cwd(), '..', 'instances')
): Map<string, ExhibitionSite> {
  const firstProjectBySlug = new Map<string, string>()
  const exhibitions: { collectionId: string; slug: string; kind: 'exhibition' | 'minisite'; parent: string | null }[] = []
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
    const path = resolve(dir, file)
    let data: Record<string, unknown>
    try {
      data = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, unknown>
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Invalid JSON in instance file ${path}: ${message}`, { cause: err })
    }
    const slug = data['slug']
    if (typeof slug !== 'string') continue
    const projectIds = data['project_ids']
    if (projectIds !== undefined) {
      if (!Array.isArray(projectIds) || projectIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
        throw new Error(`Instance file ${path}: "project_ids" must be an array of lowercase UUIDs.`)
      }
      if (projectIds.length > 0) firstProjectBySlug.set(slug, projectIds[0] as string)
    }
    const kind = data['kind']
    const collectionId = data['collection_id']
    if ((kind === 'exhibition' || kind === 'minisite') && typeof collectionId === 'string') {
      const parent = data['parent']
      exhibitions.push({ collectionId, slug, kind, parent: typeof parent === 'string' ? parent : null })
    }
  }
  const sites = new Map<string, ExhibitionSite>()
  for (const { collectionId, slug, kind, parent } of exhibitions) {
    sites.set(collectionId, {
      slug,
      kind,
      projectId: kind === 'minisite' && parent ? (firstProjectBySlug.get(parent) ?? null) : null,
      parent: kind === 'minisite' ? parent : null,
    })
  }
  return sites
}

/**
 * Loads and validates an instance file. Every failure — missing file,
 * malformed JSON, wrong kind, a field that fails its shape check, an unknown
 * field — throws with a message that says exactly what is wrong and, for a
 * missing file, where this looked.
 */
export function loadInstance(ref: string): Instance {
  const path = resolveInstancePath(ref)

  if (!existsSync(path)) {
    throw new Error(`Instance file not found: ${path} (looked for '${ref}')`)
  }

  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf-8'))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Instance file is not valid JSON: ${path} (${message})`, { cause: err })
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`Instance file must contain a JSON object: ${path}`)
  }

  const data = raw as Record<string, unknown>

  const unknownFields = Object.keys(data).filter(key => !KNOWN_FIELDS.has(key))
  if (unknownFields.length > 0) {
    throw new Error(
      `Instance file has unknown field(s): ${unknownFields.join(', ')} (${path}). ` +
        `Known fields are: ${[...KNOWN_FIELDS].join(', ')}.`
    )
  }

  const kind = data['kind']
  if (kind === 'gallery') {
    throw new Error(
      `Instance file '${path}' is a gallery instance (kind: 'gallery') — ` +
        `use scripts/exporters/dxa-gallery for it instead.`
    )
  }
  if (kind !== 'exhibition') {
    throw new Error(`Instance file must have kind: 'exhibition' (got ${JSON.stringify(kind)}): ${path}`)
  }

  const slug = data['slug']
  if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) {
    throw new Error(
      `Instance file 'slug' must be lowercase kebab-case (got ${JSON.stringify(slug)}): ${path}`
    )
  }

  const name = data['name']
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error(`Instance file 'name' must be a non-empty string (got ${JSON.stringify(name)}): ${path}`)
  }

  const collectionId = data['collection_id']
  if (typeof collectionId !== 'string' || !UUID_PATTERN.test(collectionId)) {
    throw new Error(
      `Instance file 'collection_id' must be a lowercase UUID (got ${JSON.stringify(collectionId)}): ${path}`
    )
  }

  const packageName = data['package_name']
  if (typeof packageName !== 'string' || !PACKAGE_NAME_PATTERN.test(packageName)) {
    throw new Error(
      `Instance file 'package_name' must match @museumwnf/<slug>-data (got ${JSON.stringify(packageName)}): ${path}`
    )
  }

  let languagesEnabled: string[]
  {
    const raw = data['languages_enabled']
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error(
        `Instance file 'languages_enabled' must be a non-empty array of language codes (got ${JSON.stringify(raw)}): ${path}`
      )
    }
    for (const code of raw) {
      if (typeof code !== 'string' || code === '' || code !== code.toLowerCase()) {
        throw new Error(
          `Instance file 'languages_enabled' entries must be non-empty lowercase codes (got ${JSON.stringify(code)}): ${path}`
        )
      }
    }
    if (new Set(raw).size !== raw.length) {
      throw new Error(
        `Instance file 'languages_enabled' must not contain duplicate codes (got ${JSON.stringify(raw)}): ${path}`
      )
    }
    languagesEnabled = raw as string[]
  }

  // The site's own project, read through shared/site-configuration.mjs
  // `siteProjectId` (the exhibition's partners, the item sheet's rules).
  const projectId = data['project_id']
  if (projectId !== undefined && (typeof projectId !== 'string' || !UUID_PATTERN.test(projectId))) {
    throw new Error(`Instance file 'project_id' must be a lowercase UUID (got ${JSON.stringify(projectId)}): ${path}`)
  }

  const noticeProjectIds = data['notice_project_ids'] ?? []
  if (!Array.isArray(noticeProjectIds) || noticeProjectIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
    throw new Error(`Instance file 'notice_project_ids' must be an array of lowercase UUIDs: ${path}`)
  }

  // Ordered: the first context holding a text for an item wins (decision C).
  const textContextIds = data['text_context_ids'] ?? []
  if (!Array.isArray(textContextIds) || textContextIds.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
    throw new Error(`Instance file 'text_context_ids' must be an array of lowercase UUIDs: ${path}`)
  }

  const homepageItemId = data['homepage_item_id']
  if (homepageItemId !== undefined && (typeof homepageItemId !== 'string' || !UUID_PATTERN.test(homepageItemId))) {
    throw new Error(`Instance file 'homepage_item_id' must be a lowercase UUID (got ${JSON.stringify(homepageItemId)}): ${path}`)
  }

  const site = parseSiteSettings(data, path)

  let timelineCollectionIds: string[] | undefined
  if ('timeline_collection_ids' in data) {
    const raw = data['timeline_collection_ids']
    if (!Array.isArray(raw) || raw.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
      throw new Error(`Instance file 'timeline_collection_ids' must be an array of lowercase UUIDs: ${path}`)
    }
    timelineCollectionIds = [...new Set(raw as string[])].sort()
  }

  return {
    kind: 'exhibition',
    slug,
    name,
    collectionId,
    packageName,
    languagesEnabled,
    site,
    noticeProjectIds: [...(noticeProjectIds as string[])].sort(),
    ...(timelineCollectionIds ? { timelineCollectionIds } : {}),
    textContextIds: [...new Set(textContextIds as string[])],
    ...(homepageItemId ? { homepageItemId: homepageItemId as string } : {}),
  }
}

/** The site's own settings from an instance file's named fields (pass 8, E2a). */
function parseSiteSettings(data: Record<string, unknown>, path: string): ExhibitionSiteSettings {
  const hidden = data['hidden_partner_ids'] ?? []
  if (!Array.isArray(hidden) || hidden.some(id => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
    throw new Error(`Instance file 'hidden_partner_ids' must be an array of lowercase UUIDs: ${path}`)
  }
  const flag = (key: string): boolean => {
    const value = data[key] ?? false
    if (typeof value !== 'boolean') throw new Error(`Instance file '${key}' must be true or false: ${path}`)
    return value
  }
  const picture = (key: string): string | null => {
    const value = data[key] ?? null
    if (value !== null && (typeof value !== 'string' || value === '')) {
      throw new Error(`Instance file '${key}' must be a non-empty path or null: ${path}`)
    }
    return value as string | null
  }
  const rawPopup = data['popup'] ?? {}
  if (rawPopup === null || typeof rawPopup !== 'object' || Array.isArray(rawPopup)) {
    throw new Error(`Instance file 'popup' must be an object keyed by language code: ${path}`)
  }
  const popup: Record<string, { text: string; show: boolean }> = {}
  for (const [code, entry] of Object.entries(rawPopup as Record<string, unknown>)) {
    const e = entry as { text?: unknown; show?: unknown } | null
    if (!e || typeof e.text !== 'string' || typeof e.show !== 'boolean') {
      throw new Error(`Instance file 'popup.${code}' must be { "text": string, "show": boolean }: ${path}`)
    }
    popup[code] = { text: e.text, show: e.show }
  }
  return {
    hiddenPartnerIds: [...(hidden as string[])],
    hasTimeline: flag('has_timeline'),
    hasCountryTimeline: flag('has_country_timeline'),
    bannerImagePath: picture('banner_image_path'),
    homepageImagePath: picture('homepage_image_path'),
    popup,
  }
}
