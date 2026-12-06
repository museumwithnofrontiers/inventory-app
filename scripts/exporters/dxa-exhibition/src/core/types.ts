import type { Database } from './database.js'
import type { Logger } from './logger.js'
import type { ExhibitionSite, HomeSites } from './instance.js'

/**
 * The site anchor stored on `collections.extra.thg_gallery` by the importer's
 * ThgGalleryImporter — the attributes that identify the site itself rather than
 * one of its language rows.
 *
 * The key is `thg_gallery` for exhibitions too: legacy keeps galleries and
 * exhibitions in the same `thg_gallery` table and tells them apart by
 * `thg_project_id` ('EXH' for the six exhibitions), so the importer writes one
 * shape for both.
 */
export interface ExhibitionAnchor {
  mwnf3_project_id?: string
  slug?: string
  host?: string
  i18n_group_id?: number
  i18n_common_group_id?: number
}

/**
 * The per-language `thg_gallery` fields the importer copies onto every
 * `collection_translations.extra.thg_gallery` row. They describe the site, not
 * the language, so the exporter reads them once from any language row.
 */
export interface ExhibitionChrome {
  image?: string
  banner_image?: string
  banner_item?: string
  homepage_image?: string
  homepage_item?: string
  has_timeline?: unknown
  has_country_timeline?: unknown
  /** Legacy 'A'/'H' flag — see Exhibition.isFeatured for the mapping. */
  featured?: string
  live_date?: string
}

/**
 * `collection_translations.extra.exhibition_i18n` — the curated per-language
 * chrome an exhibition has and a gallery does not.
 *
 * `subtitle` / `heading` / `about` are the three legacy `exhibition_i18n`
 * columns the sheet renders separately. The importer originally joined them
 * into the single `collection_translations.description` with blank lines
 * between, which is lossy: `about` itself contains blank lines, so the join
 * cannot be undone. They are preserved individually here as of
 * museumwithnofrontiers/inventory-app#1546 — see ExhibitionExporter for what the exporter
 * does on a database imported before that.
 */
export interface ExhibitionI18n {
  /** 'Y' / 'N' — whether this language is public; can disagree between languages. */
  enabled?: string
  popup_logo?: string
  popup_logo_show?: string
}

/** The resolved exhibition this exporter is pinned to. */
export interface Exhibition {
  /** Collection UUID. */
  id: string
  backwardCompatibility: string
  /** The exhibition collection's context (`collections.context_id`): its own texts and links. */
  contextId: string | null
  /** The exhibition's cover item (`collections.cover_item_id`): the banner's item. */
  coverItemId?: string | null
  /** Legacy slug from `thg_gallery.link`, underscore form (legacy identity, kept verbatim). */
  slug: string | null
  /** Canonical public host from `thg_gallery_url`. */
  host: string | null
  /** Legacy mwnf3 project the exhibition was created under. */
  mwnf3ProjectId: string | null
  /**
   * The exhibition's own project: `project_id` in its instance file
   * (shared/site-configuration.mjs `siteProjectId`), or null when the file
   * names none. `partners.project_id` is compared against this to reproduce
   * legacy's MWNF-384 partner branch — see PartnerExporter.
   */
  projectId: string | null
  anchor: ExhibitionAnchor
  chrome: ExhibitionChrome
  /** Language id ('eng', 'deu') → that language's `exhibition_i18n` block. */
  i18n: Map<string, ExhibitionI18n>
}

/**
 * One node of the curated theme tree. Themes and sub-themes are both
 * `collections.type = 'theme'`; the nesting is `parent_id`, not the type — a
 * sub-theme's parent is a theme, a top-level theme's parent is the exhibition
 * collection itself.
 */
export interface Theme {
  id: string
  backwardCompatibility: string | null
  internalName: string
  displayOrder: number
  parentId: string | null
  /** The theme's cover picture (`collections.cover_item_id`). */
  coverPictureItemId: string | null
}

export interface ExportContext {
  db: Database
  outputDir: string
  exhibition: Exhibition
  /** The curated theme tree, flat; nesting is resolved from `parentId`. */
  themes: Theme[]
  /** Item UUIDs of the exhibition's membership union (native project ∪ link tables). */
  memberItemIds: string[]
  /** Item UUID → context UUID of the item's OWN project, for translation selection. */
  itemOwnContextIds: Map<string, string>
  /**
   * Collection UUIDs of the galleries and exhibitions that have a website,
   * from the instance files. An item's other galleries are listed only when
   * they are among them.
   */
  siteCollectionIds: ReadonlySet<string>
  /** Every exhibition with a site of its own, from the instance files (see `loadExhibitionSites`). */
  exhibitionSites: ReadonlyMap<string, ExhibitionSite>
  /** Each project's home site, from the instance files (see `loadHomeSites`). */
  homeSites: HomeSites
  baseUrl: string
  logger: Logger
  /** The instance's site slug — `manifest.site.key`. Not always `exhibition.slug`. */
  siteKey: string
  /**
   * The instance's `languages_enabled` override (2-char codes), when set.
   * Authoritative over legacy's per-language `enabled` flag: legacy may
   * enable no language for an exhibition whose content is under
   * development, and the instance can then say what the site offers.
   */
  languagesEnabled?: string[]
  /** The projects whose sheets carry the Explore-partner notice (instance `notice_project_ids`). */
  noticeProjectIds?: readonly string[]
  /** Contexts an item's text may come from after the exhibition's and its project's (instance `text_context_ids`). */
  textContextIds?: readonly string[]
  /**
   * The collections whose timelines ship as the worldwide country timelines
   * (instance `timeline_collection_ids`); absent, the current selection.
   */
  timelineCollectionIds?: readonly string[]
  /** The instance's `homepage_item_id`: the home page banner's item when it is not the cover item. */
  homepageItemId?: string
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
  /** The project the partner record belongs to, which legacy's partner list badged it with. */
  own_project: PartnerOwnProject | null
  /** Exported items this partner holds. */
  item_count: number
  /** Legacy `portal_display === 'y'` — drives the home page featured strip. */
  featured: boolean
  /** Languages the partner has a translation in (codes, sorted), as dxa-api's i18n lists them: its entries across `translations/partners.<lang>.json`. */
  languages: string[]
  /** Contact persons in legacy order (person 1 first); `[]` for none. */
  contact_persons: PartnerContactPerson[]
  additional_urls: PartnerUrl[]
  images: PartnerImage[]
  logos: PartnerLogo[]
}
