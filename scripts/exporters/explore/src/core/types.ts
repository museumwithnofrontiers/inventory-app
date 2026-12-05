import type { Database } from './database.js'
import type { Logger } from './logger.js'
import type { ExploreScope } from './scope.js'
import type { Site } from '../../../shared/sites.mjs'

export interface ExportContext {
  db: Database
  outputDir: string
  /** The collections, items, projects and contexts the package ships. */
  scope: ExploreScope
  /** The projects of the shipped items (`scope.projectIds`). */
  projectIds: string[]
  /** The Explore context, then the items' own contexts (`scope.contextIds`). */
  contextIds: string[]
  projectKeys: string[]
  baseUrl: string
  logger: Logger
  /** Each project's home site, by project UUID (`loadHomeSites`); none where it is left out. */
  homeSites?: ReadonlyMap<string, string>
  /** Every site of the instance files (`shared/sites.mjs`); a Travel Book links to the Publications site's page. */
  sites?: Site[]
  /**
   * Puts every legacy MWNF address a file holds on the new sites (pass 3, B1;
   * `shared/new-site-links.mjs`). Applied to every file but the manifest,
   * whose project addresses are kept as data. None: files are written as read.
   */
  newSiteLinks?: (value: unknown) => unknown
}

export interface ExportResult {
  file: string
  count: number
}

export interface TranslationMap {
  [langCode: string]: Record<string, string | null>
}

/** A partner's contact person, as recorded on the museum/institution row. */
export interface PartnerContactPerson {
  name?: string
  title?: string
  phone?: string
  fax?: string
  email?: string
}

/** One extra link on a partner, beyond its main `contact_website`. */
export interface PartnerUrl {
  url: string
  title?: string
}

export interface PartnerImage {
  url: string
  alt_text: string | null
  display_order: number
  photographer: string | null
  copyright: string | null
}

export interface PartnerLogo {
  url: string
  logo_type: string
  alt_text: string | null
  display_order: number
}

/**
 * `partners.json` row — one shape across every dataset (decision D4,
 * museumwithnofrontiers/inventory-app#1699). `level` / `parent_id` come from the curated
 * legacy partner hierarchy (`collection_partner`) where a dataset has one;
 * `project_uuids` from the legacy projects the partner belongs to; `item_count`
 * / `featured` are always computed. A dataset with nothing for a field
 * reports its empty value (`null` / `0` / `false` / `[]`), never omits the key
 * — the derivation in viewer-core reads one shape regardless of which family
 * exported the package.
 */
export interface Partner {
  id: string
  type: string
  backward_compatibility: string | null
  country_id: string | null
  latitude: number | null
  longitude: number | null
  map_zoom: number | null
  monument_item_id: string | null
  /** Legacy tier (`partner` / `associated_partner` / `minor_contributor`); `null` where uncurated. */
  level: string | null
  /** The owning partner's id, for a member of a curated group; `null` for an owner or an uncurated partner. */
  parent_id: string | null
  /** Project UUIDs the partner belongs to. */
  project_uuids: string[]
  /** Exported items this partner holds. */
  item_count: number
  /** Legacy `portal_display === 'y'` — drives the home page featured strip. */
  featured: boolean
  /** Languages the partner has a translation in (codes, sorted): its entries across `translations/partners.<lang>.json`. */
  languages: string[]
  /** Contact persons in legacy order (person 1 first); `[]` for none. */
  contact_persons: PartnerContactPerson[]
  additional_urls: PartnerUrl[]
  images: PartnerImage[]
  logos: PartnerLogo[]
}
