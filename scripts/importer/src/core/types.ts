import type { CollectionPurpose, CollectionType } from '../domain/collection-vocabulary.js';
import type { ContributorCategory } from '../domain/contributor-category.js';

/**
 * Core Types and Interfaces for the Unified Import Architecture
 *
 * This module defines the fundamental types used throughout the import system.
 * Following Single Responsibility Principle, types are grouped by their concern.
 */

// ============================================================================
// Import Result Types
// ============================================================================

/**
 * Result of an import operation
 */
export interface ImportResult {
  success: boolean;
  imported: number;
  skipped: number;
  errors: string[];
  warnings: string[];
}

/**
 * Create a default import result
 */
export function createImportResult(): ImportResult {
  return {
    success: true,
    imported: 0,
    skipped: 0,
    errors: [],
    warnings: [],
  };
}

// ============================================================================
// Entity Types
// ============================================================================

/**
 * Supported entity types in the import system
 */
export type EntityType =
  | 'language'
  | 'language_translation'
  | 'country'
  | 'country_translation'
  | 'context'
  | 'collection'
  | 'collection_translation'
  | 'project'
  | 'partner'
  | 'partner_translation'
  | 'item'
  | 'item_translation'
  | 'image'
  | 'tag'
  | 'author'
  | 'author_translation'
  | 'dynasty'
  | 'dynasty_translation'
  | 'timeline'
  | 'timeline_event'
  | 'timeline_event_translation'
  | 'glossary'
  | 'glossary_translation'
  | 'glossary_spelling'
  | 'item_item_link'
  | 'item_item_link_translation'
  | 'item_media'
  | 'collection_media'
  | 'item_document'
  | 'contributor'
  | 'contributor_translation'
  | 'publication'
  | 'publication_translation'
  | 'publication_edition';

/**
 * Imported entity record for tracking
 */
export interface ImportedEntity {
  uuid: string;
  backwardCompatibility: string;
  entityType: EntityType;
  createdAt: Date;
}

// ============================================================================
// Base Data Types (Common across strategies)
// ============================================================================

/**
 * Base fields for all entities
 */
export interface BaseEntityData {
  internal_name: string;
  backward_compatibility: string;
}

/**
 * Language data for write operations
 */
export interface LanguageData extends Omit<BaseEntityData, 'backward_compatibility'> {
  id: string; // ISO 639-3 code
  backward_compatibility: string | null;
  is_default?: boolean;
}

/**
 * Language translation data
 */
export interface LanguageTranslationData {
  language_id: string; // The language being translated
  display_language_id: string; // The language of the translation
  name: string;
  backward_compatibility: string;
}

/**
 * Country data for write operations
 */
export interface CountryData extends Omit<BaseEntityData, 'backward_compatibility'> {
  id: string; // ISO 3166-1 alpha-3 code
  backward_compatibility: string | null;
}

/**
 * Country translation data
 */
export interface CountryTranslationData {
  country_id: string;
  language_id: string;
  name: string;
  backward_compatibility: string;
}

/**
 * Context data for write operations
 */
export interface ContextData extends BaseEntityData {
  is_default?: boolean;
}

/**
 * Context translation data
 */
export interface ContextTranslationData {
  context_id: string;
  language_id: string;
  name: string;
  description?: string | null;
}

/**
 * Collection data for write operations
 */
export interface CollectionData extends BaseEntityData {
  context_id: string;
  language_id: string; // Required: ISO 639-3 code
  parent_id?: string | null;
  type?: CollectionType | null; // presentation shape (collection-vocabulary.ts)
  purpose?: CollectionPurpose | null; // functional role within the context (collection-vocabulary.ts); null for ordinary collections
  extra?: string | null; // JSON-encoded collection-level attributes (not per-language)
  display_order?: number | null;
  // GPS Location (optional)
  latitude?: number | null;
  longitude?: number | null;
  map_zoom?: number | null;
  // Country reference (optional)
  country_id?: string | null;
}

/**
 * Collection translation data
 */
export interface CollectionTranslationData {
  collection_id: string;
  language_id: string;
  context_id: string;
  backward_compatibility: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  introduction?: string | null;
  quote?: string | null;
  cover_caption?: string | null;
  extra?: string | null;
}

/**
 * Project data for write operations
 */
export interface ProjectData extends BaseEntityData {
  context_id: string;
  language_id: string; // Required: ISO 639-3 code
  launch_date?: string | null;
  site_url?: string | null;
  related_database_url?: string | null;
  artistic_introduction_url?: string | null;
  /** Burned on the project's images that have no copyright of their own */
  copyright?: string | null;
}

/**
 * Project translation data
 */
export interface ProjectTranslationData {
  project_id: string;
  language_id: string;
  context_id: string;
  name: string;
  description?: string | null;
}

/**
 * Partner data for write operations
 */
export interface PartnerData extends BaseEntityData {
  type: 'museum' | 'institution' | 'school';
  latitude?: number | null;
  longitude?: number | null;
  map_zoom?: number | null;
  country_id?: string | null;
  project_id?: string | null;
  monument_item_id?: string | null;
}

/**
 * Partner translation data
 */
export interface PartnerTranslationData {
  partner_id: string;
  language_id: string;
  context_id: string;
  backward_compatibility: string;
  name: string;
  description?: string | null;
  city_display?: string | null;
  address?: string | null;
  contact_website?: string | null;
  contact_phone?: string | null;
  contact_fax?: string | null;
  contact_email_general?: string | null;
  extra?: string | null;
}

/**
 * Item data for write operations
 */
export interface ItemData extends BaseEntityData {
  type: 'object' | 'monument' | 'detail' | 'picture';
  collection_id?: string | null; // Optional: some items (like explore monuments) may not have a default collection
  partner_id?: string | null;
  country_id?: string | null;
  project_id?: string | null;
  parent_id?: string | null;
  owner_reference?: string | null;
  mwnf_reference?: string | null;
  display_order?: number | null;
  start_date?: number | null;
  end_date?: number | null;
  // GPS Location (optional, primarily for monuments)
  latitude?: number | null;
  longitude?: number | null;
  map_zoom?: number | null;
}

/**
 * Collection-Item link data for pivot table (many-to-many)
 */
export interface CollectionItemData {
  collection_id: string;
  item_id: string;
  backward_compatibility?: string | null;
  display_order?: number | null;
  extra?: Record<string, unknown> | null;
}

/**
 * Item translation data
 */
export interface ItemTranslationData {
  item_id: string;
  language_id: string;
  context_id: string;
  backward_compatibility: string;
  name: string;
  /**
   * Nullable since the 2025-10-21 migration made `item_translations.description`
   * nullable. A legacy record can be fully catalogued — name, materials,
   * dimensions, dates, bibliography — and carry no descriptive text at all;
   * legacy publishes those, so the importer must too.
   */
  description: string | null;
  alternate_name?: string | null;
  type?: string | null;
  holder?: string | null;
  owner?: string | null;
  initial_owner?: string | null;
  dates?: string | null;
  location?: string | null;
  dimensions?: string | null;
  place_of_production?: string | null;
  method_for_datation?: string | null;
  method_for_provenance?: string | null;
  provenance?: string | null;
  obtention?: string | null;
  bibliography?: string | null;
  author_id?: string | null;
  text_copy_editor_id?: string | null;
  translator_id?: string | null;
  translation_copy_editor_id?: string | null;
  extra?: string | null;
}

/**
 * Tag data for write operations
 */
export interface TagData extends BaseEntityData {
  category: string;
  language_id: string;
  description?: string | null;
}

/**
 * Author data for write operations
 */
export interface AuthorData extends BaseEntityData {
  name: string;
  firstname?: string | null;
  lastname?: string | null;
  givenname?: string | null;
  originalname?: string | null;
}

/**
 * Author translation data for write operations
 */
export interface AuthorTranslationData {
  author_id: string;
  language_id: string;
  context_id: string;
  curriculum?: string | null;
  backward_compatibility?: string | null;
  extra?: string | null;
}

/**
 * Item image data for write operations
 */
export interface ItemImageData {
  id?: string; // Optional: for preserving IDs from AvailableImage
  item_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  copyright?: string | null; // Burned verbatim; see utils/image-copyright.ts
  /** The language the picture is made for (ISO 639-3); null or absent: every language (M4). */
  language_id?: string | null;
  display_order: number;
}

/**
 * Partner image data for write operations
 */
export interface PartnerImageData {
  id?: string; // Optional: for preserving IDs from AvailableImage
  partner_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  copyright?: string | null; // Burned verbatim; see utils/image-copyright.ts
  display_order: number;
  extra?: string | null;
}

/**
 * Partner logo data for write operations
 */
export interface PartnerLogoData {
  id?: string; // Optional: for preserving IDs
  partner_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  logo_type?: string; // 'primary', 'secondary', 'sponsor', etc.
  alt_text?: string | null;
  display_order: number;
}

/**
 * Collection image data for write operations
 */
export interface CollectionImageData {
  id?: string; // Optional: for preserving IDs
  collection_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  copyright?: string | null; // Burned verbatim; see utils/image-copyright.ts
  /** The language the picture is made for (ISO 639-3); null or absent: every language (M4). */
  language_id?: string | null;
  display_order: number;
  /**
   * Pre-stringified JSON passenger data, mirroring `PartnerImageData.extra`.
   * Stringify at the call site — `SKIP_SANITIZE_FIELDS` exempts a field named
   * `extra` from the HTML→Markdown pass, so the JSON survives intact.
   */
  extra?: string | null;
}

/**
 * Glossary (Word) data for write operations
 */
export type GlossaryData = BaseEntityData;

/**
 * Glossary translation (definition) data for write operations
 */
export interface GlossaryTranslationData {
  glossary_id: string;
  language_id: string;
  definition: string;
}

/**
 * Glossary spelling data for write operations
 */
export interface GlossarySpellingData {
  glossary_id: string;
  language_id: string;
  spelling: string;
}

/**
 * Item-Item Link data for write operations
 */
export interface ItemItemLinkData {
  source_id: string;
  target_id: string;
  context_id: string;
  backward_compatibility?: string | null;
  /**
   * The link's place among its source's related items in its context, from 1,
   * in the order legacy showed them (M1, pass 10). 0 (the default): no order.
   */
  display_order?: number;
}

/**
 * Item-Item Link Translation data for write operations
 */
export interface ItemItemLinkTranslationData {
  item_item_link_id: string;
  language_id: string;
  description?: string | null;
  reciprocal_description?: string | null;
  backward_compatibility?: string | null;
}

// ============================================================================
// Dynasty Types
// ============================================================================

/**
 * Dynasty data for write operations
 */
export interface DynastyData {
  backward_compatibility: string;
  from_ah?: number | null;
  to_ah?: number | null;
  from_ad?: number | null;
  to_ad?: number | null;
}

/**
 * Dynasty translation data for write operations
 */
export interface DynastyTranslationData {
  dynasty_id: string;
  language_id: string;
  name?: string | null;
  also_known_as?: string | null;
  area?: string | null;
  history?: string | null;
  date_description_ah?: string | null;
  date_description_ad?: string | null;
  backward_compatibility?: string | null;
  extra?: string | null;
}

/**
 * Item-Dynasty link data for pivot table (many-to-many)
 */
export interface ItemDynastyData {
  item_id: string;
  dynasty_id: string;
}

// ============================================================================
// Timeline Types
// ============================================================================

/**
 * Timeline data for write operations
 */
export interface TimelineData {
  internal_name: string;
  country_id?: string | null;
  collection_id?: string | null;
  backward_compatibility: string;
  extra?: string | null;
}

/**
 * A timeline's texts in one language (B5, pass 10). A field left out (or
 * null) keeps what the row already has, so two steps can each write theirs.
 */
export interface TimelineTranslationData {
  timeline_id: string;
  language_id: string;
  title?: string | null;
  subtitle?: string | null;
  bibliography?: string | null;
}

/**
 * Timeline event data for write operations
 */
export interface TimelineEventData {
  timeline_id: string;
  internal_name: string;
  year_from: number;
  /** Null when legacy has no end year (M16 G2 #2697). */
  year_to: number | null;
  year_from_ah?: number | null;
  year_to_ah?: number | null;
  date_from?: string | null;
  date_to?: string | null;
  display_order: number;
  backward_compatibility: string;
  extra?: string | null;
}

/**
 * Timeline event translation data for write operations
 */
export interface TimelineEventTranslationData {
  timeline_event_id: string;
  language_id: string;
  name?: string | null;
  description?: string | null;
  date_from_description?: string | null;
  date_to_description?: string | null;
  date_from_ah_description?: string | null;
  backward_compatibility?: string | null;
  extra?: string | null;
}

/**
 * Timeline event ↔ item pivot data
 */
export interface TimelineEventItemData {
  timeline_event_id: string;
  item_id: string;
  display_order: number;
  backward_compatibility?: string | null;
  extra?: string | null;
}

/**
 * Timeline event image data for write operations
 */
export interface TimelineEventImageData {
  id?: string;
  timeline_event_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  display_order: number;
}

// ============================================================================
// Media Types (Audio/Video — external URLs)
// ============================================================================

/**
 * Item media data for write operations (audio/video URLs)
 */
export interface ItemMediaData {
  item_id: string;
  language_id?: string | null;
  type: 'audio' | 'video';
  title: string;
  description?: string | null;
  url: string;
  display_order: number;
  extra?: string | null;
  backward_compatibility?: string | null;
}

/**
 * Collection media data for write operations (audio/video/document URLs)
 */
export interface CollectionMediaData {
  collection_id: string;
  language_id?: string | null;
  type: 'audio' | 'video' | 'document';
  title: string;
  description?: string | null;
  /** Who wrote the linked work, as legacy wrote it (M16 F3: a Link column). */
  authors?: string | null;
  /** The related content's legacy category id, resource type, entity location and country code, further-reading text (Link columns, F3). */
  category?: number | null;
  resource_type?: string | null;
  location?: string | null;
  country_code?: string | null;
  further_reading?: string | null;
  url: string;
  display_order: number;
  extra?: string | null;
  backward_compatibility?: string | null;
}

// ============================================================================
// Document Types (uploaded files)
// ============================================================================

/**
 * Item document data for write operations (uploaded files — PDFs, etc.)
 */
export interface ItemDocumentData {
  item_id: string;
  language_id?: string | null;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  title?: string | null;
  display_order: number;
  extra?: string | null;
  backward_compatibility?: string | null;
}

// ============================================================================
// Contributor Types
// ============================================================================

/**
 * Contributor data for write operations
 */
export interface ContributorData {
  id?: string;
  collection_id: string;
  category: ContributorCategory;
  display_order: number;
  visible: boolean;
  backward_compatibility?: string | null;
  internal_name: string;
}

/**
 * Contributor translation data for write operations
 */
export interface ContributorTranslationData {
  id?: string;
  contributor_id: string;
  language_id: string;
  context_id: string;
  name?: string | null;
  description?: string | null;
  link?: string | null;
  alt_text?: string | null;
  extra?: string | null;
  backward_compatibility?: string | null;
}

/**
 * Contributor image data for write operations
 */
export interface ContributorImageData {
  id?: string;
  contributor_id: string;
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  display_order: number;
}

/**
 * The tables with no backward_compatibility column. An image row's
 * identity is (owner id, legacy path) instead — see
 * SqlWriteStrategy.imageExists() / computeImageId().
 */
export type ImageTable =
  | 'item_images'
  | 'partner_images'
  | 'partner_logos'
  | 'collection_images'
  | 'contributor_images'
  | 'timeline_event_images'
  | 'publication_images';

// ===========================================================================
// Publications (phase 12)
// ===========================================================================

/** A publication (legacy bookbase): the work. */
export interface PublicationData extends BaseEntityData {
  category: string; // exhibition-trail, virtual-museum, educational, gallery, other
  project_id: string | null;
  country_id: string | null;
  language_id: string; // the work's main language
  status: string; // published, in-preparation
  display_order?: number | null;
  extra?: string | null; // JSON
}

/** A publication's texts in one language and context. */
export interface PublicationTranslationData {
  publication_id: string;
  language_id: string;
  context_id: string;
  backward_compatibility: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  introduction?: string | null;
  author_credit?: string | null;
  photography_credit?: string | null;
  coordination_credit?: string | null;
  note?: string | null;
  extra?: string | null; // JSON
}

/** A publication edition's own texts, in its language (M6, pass 10). */
export interface PublicationEditionTranslationData {
  publication_edition_id: string;
  language_id: string;
  backward_compatibility: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  introduction?: string | null;
  author_credit?: string | null;
  photography_credit?: string | null;
  coordination_credit?: string | null;
  note?: string | null;
  extra?: string | null; // JSON
}

/** A publication edition (legacy books row): one language, format and edition. */
export interface PublicationEditionData {
  publication_id: string;
  language_id: string;
  backward_compatibility: string;
  format: string; // print, print-on-demand, ebook
  edition: number | null;
  publish_year: number | null;
  isbn?: string | null;
  publisher?: string | null;
  page_count?: number | null;
  image_count?: number | null;
  plan_count?: number | null;
  dimensions?: string | null;
  binding?: string | null;
  visible: boolean;
  display_order?: number | null;
  extra?: string | null; // JSON
}

/** A publication cover or page image (size 1 until image-sync fetches the file). */
export interface PublicationImageData {
  id?: string;
  publication_id: string;
  publication_edition_id: string | null;
  kind: 'cover' | 'page';
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  alt_text?: string | null;
  copyright?: string | null;
  photographer?: string | null;
  display_order: number;
  extra?: string | null; // JSON
}

/** A row of publication_collection, publication_item or publication_tag. */
export interface PublicationRelationData {
  publication_id: string;
  related_id: string;
  display_order?: number | null;
  extra?: Record<string, unknown> | null;
}

/** A publication's sample or credits PDF (size 1 until document-sync copies the file). */
export interface PublicationDocumentData {
  publication_id: string;
  publication_edition_id: string | null;
  language_id: string | null;
  kind: 'sample' | 'credits';
  path: string;
  original_name: string;
  mime_type: string;
  size: number;
  display_order: number;
  backward_compatibility: string;
  extra?: string | null; // JSON
}

export type PublicationRelationTable =
  'publication_collection' | 'publication_item' | 'publication_tag';
