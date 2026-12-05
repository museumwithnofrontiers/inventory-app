import type { Database } from './database.js'
import type { HomeSites } from './instance.js'
import type { Logger } from './logger.js'

/**
 * The hub's own collection: legacy gallery 45, which dxa-api served the hub
 * as. The package reads its name, languages and i18n groups from it and
 * nothing else — its membership is not the hub's content.
 */
export interface Hub {
  /** Collection UUID. */
  id: string
  backwardCompatibility: string
}

export interface ExportContext {
  db: Database
  outputDir: string
  hub: Hub
  /** The site slug — `manifest.site.key`'s source. */
  siteKey: string
  /** UUID of the project whose museums make up the partner directory. */
  partnerProjectId: string
  /**
   * Collection UUIDs of the galleries and exhibitions that have a website,
   * from the instance files. The hub lists only those.
   */
  siteCollectionIds: ReadonlySet<string>
  /** The hub's objects (`Database.resolveHubMembers`): every item-side file is scoped to them. */
  memberItemIds: string[]
  /** Member item → its project's context, which selects its canonical translation. */
  itemOwnContextIds: ReadonlyMap<string, string>
  /** Where each project's and site collection's records live (`loadHomeSites`). */
  homeSites: HomeSites
  /**
   * Collection UUID → the address of the website built from it (its
   * instance file's `origin`, else its GitHub Pages address), with a
   * trailing slash: the link the package ships ready (pass 1, I9).
   */
  siteUrlByCollection: ReadonlyMap<string, string>
  /**
   * An item's page on the website built from a collection (its instance
   * file's `item_path`, `shared/sites.mjs` `siteLink`), or null when the
   * collection has no website: the shared viewer's `item_url` (pass 1).
   */
  itemUrlOf: (collectionId: string, itemId: string) => string | null
  /** A page's address on a site of the instance files: its origin and the route, hash form. */
  pageUrlOf: (site: string, path: string) => string
  /** The object the hub's banner shows (gallery.json `banner_item_id`), by UUID; null for none. */
  bannerItemId: string | null
  /**
   * The context whose item texts are the objects' short descriptions (the EPM
   * project's: legacy `objects.description2`), by UUID; null for none.
   */
  shortDescriptionContextId: string | null
  /** Project UUID → the slug of its home site (`core/project-homes.ts` `homeSiteByProject`). */
  projectHomes: ReadonlyMap<string, string>
  /** The projects whose sheets carry the Explore-partner notice (hub instance file `notice_project_ids`). */
  noticeProjectIds: readonly string[]
  baseUrl: string
  logger: Logger
}

export interface ExportResult {
  file: string
  count: number
}

/**
 * The per-language `thg_gallery` fields the importer copies onto every
 * `collection_translations.extra.thg_gallery` row of a gallery. They describe
 * the gallery, not the language, so the first row read wins.
 */
export interface GalleryChrome {
  image?: string
  /** Legacy 'A'/'H' flag — see `isFeatured` for the mapping. */
  featured?: string
  live_date?: string
}

/** The gallery anchor stored on `collections.extra.thg_gallery`. */
export interface GalleryAnchor {
  slug?: string
  host?: string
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
 * museumwithnofrontiers/inventory-app#1699). A dataset with nothing for a field
 * reports its empty value (`null` / `0` / `false` / `[]`), never omits the key.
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
  /** The owning partner's id, for a member of a curated group; `null` otherwise. */
  parent_id: string | null
  /** Project UUIDs the partner belongs to. */
  project_uuids: string[]
  /** The hub's objects this partner holds (legacy's "View objects"). */
  item_count: number
  /** The partner's own project, the partner project: the badge legacy drew under its name. */
  own_project: PartnerOwnProject | null
  /** The partner's Featured flag (`partners.featured`). */
  featured: boolean
  /** Languages the partner has a translation in (codes, sorted). */
  languages: string[]
  /** Contact persons in legacy order (person 1 first); `[]` for none. */
  contact_persons: PartnerContactPerson[]
  additional_urls: PartnerUrl[]
  images: PartnerImage[]
  logos: PartnerLogo[]
}

/** A partner's own project, as dxa-gallery's partner export carries it (inventory-app#2476). */
export interface PartnerOwnProject {
  id: string
  /** The project's name, e.g. "MWNF Galleries". */
  name: string
  /** The project's legacy key, e.g. `mwnf3:projects:GALLERIES`. */
  backward_compatibility: string | null
  /** The partner's tier in that project; `null` where uncurated (legacy's "Affiliate"). */
  level: string | null
  /** Whether the project is an online exhibition's: never, for the hub's partners. */
  exhibition: boolean
  /** The project's colour token (`core/project-homes.ts` `projectTone`), as the dxa-gallery packages ship it. */
  tone: string | null
}
