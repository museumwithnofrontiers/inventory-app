import type { Database } from './database.js'
import type { HomeSites } from './instance.js'
import type { Logger } from './logger.js'

/**
 * The gallery anchor stored on `collections.extra.thg_gallery` by the importer's
 * ThgGalleryImporter — the attributes that identify the gallery itself rather
 * than one of its language rows.
 */
export interface GalleryAnchor {
  mwnf3_project_id?: string
  slug?: string
  host?: string
  i18n_group_id?: number
  i18n_common_group_id?: number
}

/**
 * The per-language `thg_gallery` fields the importer copies onto every
 * `collection_translations.extra.thg_gallery` row. They describe the gallery,
 * not the language, so the exporter reads them once from any language row.
 */
export interface GalleryChrome {
  image?: string
  banner_image?: string
  banner_item?: string
  homepage_image?: string
  homepage_item?: string
  has_timeline?: unknown
  has_country_timeline?: unknown
  /** Legacy 'A'/'H' flag — see Gallery.isFeatured for the mapping. */
  featured?: string
  live_date?: string
}

/** The resolved gallery this exporter is pinned to. */
export interface Gallery {
  /** Collection UUID. */
  id: string
  backwardCompatibility: string
  /** The gallery collection's own context: its texts come first (collection-site's R3). */
  contextId?: string | null
  /**
   * Legacy slug from `thg_gallery.link` — the DB slug. NOT necessarily the
   * site slug: an instance file's `slug` (used for the output directory, the
   * package name and `manifest.site.key`) is a separate, site-facing field —
   * see `Instance` in `./instance.js`.
   */
  slug: string | null
  /** Canonical public host from `thg_gallery_url`. */
  host: string | null
  /** Legacy mwnf3 project the gallery was created under. */
  mwnf3ProjectId: string | null
  /**
   * Inventory UUID of that same project, or null when the gallery has no
   * mwnf3 project, or the project was never imported.
   * `partners.project_id` is compared against this to reproduce legacy's
   * MWNF-384 partner branch — see PartnerExporter.
   */
  projectId: string | null
  anchor: GalleryAnchor
  chrome: GalleryChrome
}

export interface ExportContext {
  db: Database
  outputDir: string
  gallery: Gallery
  /** The instance's site slug — `manifest.site.key`'s source (see `Instance`). */
  siteKey: string
  /** Item UUIDs of the gallery's membership union (native project ∪ link tables). */
  memberItemIds: string[]
  /**
   * Item UUID → its lowest placement Display order in the gallery's tree, for
   * the members an editor ordered (none on today's data).
   */
  memberPlacementOrder?: ReadonlyMap<string, number>
  /** Item UUID → context UUID of the item's OWN project, for translation selection. */
  itemOwnContextIds: Map<string, string>
  /**
   * Collection UUIDs of the galleries and exhibitions that have a website,
   * from the instance files. An item's other galleries are listed only when
   * they are among them.
   */
  siteCollectionIds: ReadonlySet<string>
  /** Each project's home site, from the instance files (see `loadHomeSites`). */
  homeSites: HomeSites
  /** The projects whose sheets carry the Explore-partner notice (instance `notice_project_ids`). */
  noticeProjectIds?: readonly string[]
  /** The collections whose timelines the gallery shows (instance `timeline_collection_ids`). */
  timelineCollectionIds?: readonly string[]
  baseUrl: string
  logger: Logger
}

export interface ExportResult {
  file: string
  count: number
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

/** A partner's own project, as legacy's partner list badges it. */
export interface PartnerOwnProject {
  id: string
  /** The project's name, e.g. "Discover Islamic Art". */
  name: string
  /** The project's legacy key, e.g. `mwnf3:projects:ISL`. */
  backward_compatibility: string | null
  /** The partner's tier in that project (`partner` / `associated_partner` / …); `null` where uncurated. */
  level: string | null
  /** Whether the project is an online exhibition's. */
  exhibition: boolean
  /**
   * The badge's colour token (pass 3, V7): the exhibitions' (`exh`) for an
   * exhibition's project, else the project's own (site-urls.ts `projectTone`).
   */
  tone: string | null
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
  /** The project this partner record belongs to, which the partner list badges it with; `null` when it has none. */
  own_project: PartnerOwnProject | null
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
