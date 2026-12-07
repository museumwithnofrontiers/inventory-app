import type { Database } from './database.js'
import type { Logger } from './logger.js'
import type { SiteSettings } from './site-instance.js'

export interface ExportContext {
  db: Database
  outputDir: string
  /** The site's projects (`site.projectIds`), the primary one first. */
  projectIds: string[]
  /** Each project's context, in the same order. */
  contextIds: string[]
  /** The site's settings, from its instance file. */
  site: SiteSettings
  /** The site's collections: its root collections and every collection below them (src/core/site-tree.ts). */
  siteCollectionIds: string[]
  baseUrl: string
  logger: Logger
  /** Set for a mini-site package: the records of one collection subtree only. */
  scope?: ExportScope
  /**
   * Puts every legacy MWNF address a file holds on the new sites (pass 12;
   * `shared/new-site-links.mjs`, as dxa and Explore). None: files are written as read.
   */
  newSiteLinks?: (value: unknown) => unknown
}

/**
 * A mini-site's package (src/minisite/scope.ts resolves it from the
 * database): one collection and everything under it, the items those
 * collections place (a picture placement as its parent item) with their
 * parent records, and the partners the mini-site names itself.
 */
export interface ExportScope {
  /** The mini-site's key: its instance slug. */
  key: string
  /** The collection the mini-site is. */
  rootCollectionId: string
  /** The site that carried it on legacy. */
  parentKey: string
  collectionIds: string[]
  itemIds: string[]
  partnerIds: string[]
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
