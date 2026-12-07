/**
 * Write Strategy Interface - Strategy Pattern for Data Persistence
 *
 * This interface defines the contract for writing data to the target system.
 * Implementations can use different mechanisms (API, SQL, etc.) while
 * maintaining the same interface for the import logic.
 *
 * Following the Dependency Inversion Principle, importers depend on this
 * abstraction rather than concrete implementations.
 */

import type { CollectionPurpose } from '../domain/collection-vocabulary.js';
import type { CollectionPartnerType, PartnerLevel } from '../domain/partner-link-vocabulary.js';
import type {
  LanguageData,
  LanguageTranslationData,
  CountryData,
  CountryTranslationData,
  ContextData,
  ContextTranslationData,
  CollectionData,
  CollectionTranslationData,
  CollectionItemData,
  ProjectData,
  ProjectTranslationData,
  PartnerData,
  PartnerTranslationData,
  ItemData,
  ItemTranslationData,
  TagData,
  AuthorData,
  AuthorTranslationData,
  ItemImageData,
  PartnerImageData,
  PartnerLogoData,
  CollectionImageData,
  GlossaryData,
  GlossaryTranslationData,
  GlossarySpellingData,
  ItemItemLinkData,
  ItemItemLinkTranslationData,
  DynastyData,
  DynastyTranslationData,
  ItemDynastyData,
  TimelineData,
  TimelineTranslationData,
  TimelineEventData,
  TimelineEventTranslationData,
  TimelineEventItemData,
  TimelineEventImageData,
  ItemMediaData,
  CollectionMediaData,
  ItemDocumentData,
  PublicationData,
  PublicationTranslationData,
  PublicationEditionData,
  PublicationEditionTranslationData,
  PublicationImageData,
  PublicationRelationData,
  PublicationRelationTable,
  PublicationDocumentData,
  ContributorData,
  ContributorTranslationData,
  ContributorImageData,
  ImageTable,
} from './types.js';
import type { ImageTextData, ImageTextRow } from '../utils/image-texts.js';
import type {
  ImageRightsRow,
  LegacyTypeRow,
  PictureCreditRow,
  PictureParentImageRow,
} from '../utils/picture-credits.js';
import type { CatalogueRow, LinkData, PartnerUrlRow, ShopLinkRow } from '../utils/links.js';
import type { CollectionItemColumns } from '../utils/collection-item-columns.js';
import type { VisitInformationFields, VisitOwner } from '../utils/visit-information.js';
import type { CollectionItemTranslationColumns } from '../utils/collection-item-translations.js';
import type { ExploreMonumentPlan } from '../utils/explore-monuments.js';

/**
 * One Explore monument row of a placement (M16 C4), with the placed item and
 * the row's museums in legacy's order (Explore pass 6, D1).
 */
export interface ExploreMonumentStructureRow {
  item_id: string;
  /**
   * The placed item's own legacy key: equal to `monument_key` on an Explore
   * monument's own item (a native monument, or a complex's own record).
   */
  item_key?: string | null;
  /** The row's Explore monument key, `mwnf3_explore:monument:<id>`. */
  monument_key: string | null;
  latitude: number | null;
  longitude: number | null;
  map_zoom: number | null;
  partner_ids: string[];
}

/**
 * What the project-shell cleanup removed, and the shells it kept with what
 * still refers to them (M16 J1, #2708).
 */
export interface ProjectShellCleanup {
  collections: Array<{ id: string; backward_compatibility: string }>;
  contexts: Array<{ id: string; backward_compatibility: string | null }>;
  kept: Array<{
    kind: 'collection' | 'context';
    id: string;
    backward_compatibility: string;
    referencedBy: string[];
  }>;
}

/**
 * Strategy interface for writing entities to the target system
 *
 * Each method returns the UUID of the created/found entity.
 * The strategy handles the specifics of the write mechanism.
 */
export interface IWriteStrategy {
  // =========================================================================
  // Reference Data
  // =========================================================================

  /**
   * Write a language record
   * @returns The language ID (ISO 639-3 code)
   */
  writeLanguage(data: LanguageData): Promise<string>;

  /**
   * Write a language translation record
   */
  writeLanguageTranslation(data: LanguageTranslationData): Promise<void>;

  /**
   * Write a country record
   * @returns The country ID (ISO 3166-1 alpha-3 code)
   */
  writeCountry(data: CountryData): Promise<string>;

  /**
   * Write a country translation record
   */
  writeCountryTranslation(data: CountryTranslationData): Promise<void>;

  // =========================================================================
  // Core Entities
  // =========================================================================

  /**
   * Write a context record
   * @returns The context UUID
   */
  writeContext(data: ContextData): Promise<string>;

  /**
   * Write a context translation record
   */
  writeContextTranslation(data: ContextTranslationData): Promise<void>;

  /**
   * Write a collection record
   * @returns The collection UUID
   */
  writeCollection(data: CollectionData): Promise<string>;

  /**
   * Write a collection translation record
   */
  writeCollectionTranslation(data: CollectionTranslationData): Promise<void>;

  /**
   * Link an item to a collection (many-to-many relationship)
   */
  writeCollectionItem(data: CollectionItemData): Promise<void>;

  /**
   * Write a project record
   * @returns The project UUID
   */
  writeProject(data: ProjectData): Promise<string>;

  /**
   * Write a project translation record
   */
  writeProjectTranslation(data: ProjectTranslationData): Promise<void>;

  /**
   * Delete projects that have no items. If `dryRun` is true the projects are
   * only listed and not removed. Returns array of affected projects.
   */
  deleteProjectsWithoutItems(
    dryRun?: boolean
  ): Promise<
    Array<{ id: string; backward_compatibility: string | null; internal_name: string | null }>
  >;

  /**
   * Delete the root collection of every legacy project whose project row is
   * gone, when no row refers to it, then its context when no row refers to
   * that either (M16 J1, #2708). With `dryRun` the deletes are rolled back.
   */
  deleteProjectShells(dryRun?: boolean): Promise<ProjectShellCleanup>;

  /**
   * Delete the authors with no legacy key that no row refers to (M16 J4,
   * #2711). With `dryRun` the deletes are rolled back.
   */
  deleteOrphanFreeTextAuthors(dryRun?: boolean): Promise<Array<{ id: string; name: string }>>;

  // =========================================================================
  // Partners
  // ========================================================================="},{

  /**
   * Write a partner record
   * @returns The partner UUID
   */
  writePartner(data: PartnerData): Promise<string>;

  /**
   * Write a partner translation record
   */
  writePartnerTranslation(data: PartnerTranslationData): Promise<void>;

  /**
   * Update a partner's monument_item_id (deferred linking)
   * @param partnerId The partner UUID to update
   * @param monumentItemId The monument Item UUID to link to
   */
  updatePartnerMonumentItemId(partnerId: string, monumentItemId: string): Promise<void>;

  /**
   * Set a partner's project_id, but only where it is still null — used by the
   * museum→project backfill so a rerun (or a value written by another step,
   * e.g. SchoolImporter) is never overwritten.
   * @returns The number of rows updated (0 or 1).
   */
  setPartnerProjectIdIfUnset(partnerId: string, projectId: string): Promise<number>;

  // =========================================================================
  // Items
  // =========================================================================

  /**
   * Write an item record
   * @returns The item UUID
   */
  writeItem(data: ItemData): Promise<string>;

  /**
   * Write an item translation record
   */
  writeItemTranslation(data: ItemTranslationData): Promise<void>;

  /**
   * Set an item's country_id, but only where it is still null — used by the
   * Explore monument country backfill so a country another importer already
   * established is never overwritten.
   * @returns The number of rows updated (0 or 1).
   */
  setItemCountryIdIfUnset(itemId: string, countryId: string): Promise<number>;

  /**
   * Make an item a child of another, at a place among its siblings, unless it
   * has another parent (an Explore complex's part, pass 10 M2). A rerun with
   * the same parent counts as done.
   * @returns 1 when the item is that parent's child, 0 when it has another parent.
   */
  setItemParentIfUnset(itemId: string, parentId: string, displayOrder: number): Promise<number>;

  /**
   * Enumerate items whose OWN backward_compatibility starts with `prefix` and
   * whose country_id is still null.
   *
   * Enumerating by the item's own backward_compatibility — rather than
   * resolving legacy keys through the tracker — is what keeps a backfill
   * confined to natively-created rows: a deduplicated legacy key resolves to
   * an item created by a different importer, whose country is not ours to
   * write.
   */
  findItemsWithoutCountryByBackwardCompatibilityPrefix(
    prefix: string
  ): Promise<Array<{ id: string; backward_compatibility: string }>>;

  /**
   * Attach tags to an item
   * @param itemId The item UUID
   * @param tagIds Array of tag UUIDs
   */
  attachTagsToItem(itemId: string, tagIds: string[]): Promise<void>;

  /**
   * Attach items to a collection via many-to-many relationship
   * @param collectionId The collection UUID
   * @param itemIds Array of item UUIDs
   */
  attachItemsToCollection(collectionId: string, itemIds: string[]): Promise<void>;

  /**
   * Attach partners to a collection via many-to-many relationship
   * @param collectionId The collection UUID
   * @param partnerIds Array of partner UUIDs
   * @param collectionType The collection type (default: 'collection')
   */
  attachPartnersToCollection(
    collectionId: string,
    partnerIds: string[],
    collectionType?: string
  ): Promise<void>;

  /**
   * Attach a single partner to a collection with a specific level
   * @param collectionId The collection UUID
   * @param partnerId The partner UUID
   * @param collectionType The collection type (default: 'collection')
   * @param level The partner level (e.g., 'partner', 'associated_partner', 'minor_contributor')
   */
  attachPartnerToCollectionWithLevel(
    collectionId: string,
    partnerId: string,
    collectionType: CollectionPartnerType,
    level: PartnerLevel
  ): Promise<void>;

  /**
   * Record the partner a project partner belongs to on its row on the project's root collection
   * (legacy's associated partners, M16 J2 #2709).
   */
  setProjectPartnerParent(
    collectionId: string,
    partnerId: string,
    parentPartnerId: string
  ): Promise<void>;

  // =========================================================================
  // Supporting Entities
  // =========================================================================

  /**
   * Write a tag record
   * @returns The tag UUID
   */
  writeTag(data: TagData): Promise<string>;

  /**
   * Write an author record
   * @returns The author UUID
   */
  writeAuthor(data: AuthorData): Promise<string>;

  /**
   * Find an author by exact name match.
   * Used by AuthorHelper for free-text author references that have no legacy ID.
   * @returns The author UUID or null if not found
   */
  /** With `exact`, only a name equal byte for byte: the column's collation ignores accents and case. */
  findAuthorByName(name: string, exact?: boolean): Promise<string | null>;

  /**
   * Write an author translation record
   */
  writeAuthorTranslation(data: AuthorTranslationData): Promise<void>;

  /**
   * Write an item image record
   * @returns The item image UUID
   */
  writeItemImage(data: ItemImageData): Promise<string>;

  /**
   * Write a partner image record
   * @returns The partner image UUID
   */
  writePartnerImage(data: PartnerImageData): Promise<string>;

  /**
   * Write a partner logo record
   * @returns The partner logo UUID
   */
  writePartnerLogo(data: PartnerLogoData): Promise<string>;

  /**
   * Write a collection image record
   * @returns The collection image UUID
   */
  writeCollectionImage(data: CollectionImageData): Promise<string>;

  // =========================================================================
  // Glossary
  // =========================================================================

  /**
   * Write a glossary (word) record
   * @returns The glossary UUID
   */
  writeGlossary(data: GlossaryData): Promise<string>;

  /**
   * Write a glossary translation (definition) record
   */
  writeGlossaryTranslation(data: GlossaryTranslationData): Promise<void>;

  /**
   * Write a glossary spelling record
   * @returns The glossary spelling UUID
   */
  writeGlossarySpelling(data: GlossarySpellingData): Promise<string>;

  // =========================================================================
  // Item Links
  // =========================================================================

  /**
   * Write an item-item link record
   * @returns The item-item link UUID
   */
  writeItemItemLink(data: ItemItemLinkData): Promise<string>;

  /**
   * Write an item-item link translation record
   */
  writeItemItemLinkTranslation(data: ItemItemLinkTranslationData): Promise<void>;

  // =========================================================================
  // Dynasties
  // =========================================================================

  /**
   * Write a dynasty record
   * @returns The dynasty UUID
   */
  writeDynasty(data: DynastyData): Promise<string>;

  /**
   * Write a dynasty translation record
   */
  writeDynastyTranslation(data: DynastyTranslationData): Promise<void>;

  /**
   * Link an item to a dynasty (many-to-many relationship)
   */
  writeItemDynasty(data: ItemDynastyData): Promise<void>;

  // =========================================================================
  // Timelines
  // =========================================================================

  /**
   * Write a timeline record
   * @returns The timeline UUID
   */
  writeTimeline(data: TimelineData): Promise<string>;

  /**
   * Write a timeline's texts in one language (B5, pass 10); a field given
   * as null keeps the row's value
   */
  writeTimelineTranslation(data: TimelineTranslationData): Promise<void>;

  /**
   * Write a timeline event record
   * @returns The timeline event UUID
   */
  writeTimelineEvent(data: TimelineEventData): Promise<string>;

  /**
   * Write a timeline event translation record
   */
  writeTimelineEventTranslation(data: TimelineEventTranslationData): Promise<void>;

  /**
   * Link a timeline event to an item (many-to-many relationship)
   */
  writeTimelineEventItem(data: TimelineEventItemData): Promise<void>;

  /**
   * Write a timeline event image record
   * @returns The timeline event image UUID
   */
  writeTimelineEventImage(data: TimelineEventImageData): Promise<string>;

  /**
   * Update a timeline's extra JSON field (merge)
   * @param timelineId The timeline UUID
   * @param extra The JSON string to set as extra
   */
  updateTimelineExtra(timelineId: string, extra: string): Promise<void>;

  // =========================================================================
  // Media & Documents
  // =========================================================================

  /**
   * Write an item media record (audio/video URL)
   * @returns The item media UUID
   */
  writeItemMedia(data: ItemMediaData): Promise<string>;

  /**
   * Write a collection media record (audio/video URL)
   * @returns The collection media UUID
   */
  writeCollectionMedia(data: CollectionMediaData): Promise<string>;

  /**
   * Write an item document record (uploaded file)
   * @returns The item document UUID
   */
  writeItemDocument(data: ItemDocumentData): Promise<string>;

  // =========================================================================
  // Publications
  // =========================================================================

  /** Write a publication; returns its UUID */
  writePublication(data: PublicationData): Promise<string>;

  /** Write a publication translation */
  writePublicationTranslation(data: PublicationTranslationData): Promise<void>;

  /** Write a publication edition; returns its UUID */
  writePublicationEdition(data: PublicationEditionData): Promise<string>;

  /** Write a publication edition's own texts (M6, pass 10) */
  writePublicationEditionTranslation(data: PublicationEditionTranslationData): Promise<void>;

  /** Write a publication image; returns its UUID */
  writePublicationImage(data: PublicationImageData): Promise<string>;

  /** Write a publication document (sample or credits PDF); returns its UUID */
  writePublicationDocument(data: PublicationDocumentData): Promise<string>;

  /** Link a publication to a collection, an item or a tag (idempotent) */
  writePublicationRelation(
    table: PublicationRelationTable,
    data: PublicationRelationData
  ): Promise<void>;
  // =========================================================================
  // Contributors
  // =========================================================================

  /**
   * Write a contributor record
   * @returns The contributor UUID
   */
  writeContributor(data: ContributorData): Promise<string>;

  /**
   * Write a contributor translation record
   */
  writeContributorTranslation(data: ContributorTranslationData): Promise<void>;

  /**
   * Write a contributor image record
   * @returns The contributor image UUID
   */
  writeContributorImage(data: ContributorImageData): Promise<string>;

  // =========================================================================
  // Author Assignment Updates
  // =========================================================================

  /**
   * Set an author FK on every item_translations row for an (item, language)
   * pair — one legacy credit covers the item in that language, and
   * inventory-app may hold several context rows for it.
   * @param itemId The item UUID
   * @param languageId The language ID
   * @param fkColumn The FK column name (author_id, text_copy_editor_id, translator_id, translation_copy_editor_id)
   * @param authorId The author UUID to set
   * @param overwrite Replace an existing value. The legacy junction tables are
   *   authoritative over the denormalised free-text credits, so callers
   *   resolving a junction row pass true. Leave false to fill only NULLs.
   */
  updateItemTranslationAuthorFk(
    itemId: string,
    languageId: string,
    fkColumn: string,
    authorId: string,
    overwrite?: boolean
  ): Promise<void>;

  /**
   * Replace the people credited in one role on every item_translations row
   * for an (item, language) pair, in the given order. Legacy credits several
   * people per role; the FK column keeps only the first.
   * @param itemId The item UUID
   * @param languageId The language ID
   * @param fkColumn The role, named by its FK column (author_id, text_copy_editor_id, translator_id, translation_copy_editor_id)
   * @param authorIds The author UUIDs, first credited first
   */
  replaceItemTranslationCredits(
    itemId: string,
    languageId: string,
    fkColumn: string,
    authorIds: string[]
  ): Promise<void>;

  /**
   * Set an author FK on a dynasty_translations row.
   * @param dynastyId The dynasty UUID
   * @param languageId The language ID
   * @param fkColumn The FK column name (author_id, text_copy_editor_id, translator_id, translation_copy_editor_id)
   * @param authorId The author UUID to set
   * @param overwrite Replace an existing value — see updateItemTranslationAuthorFk.
   */
  updateDynastyTranslationAuthorFk(
    dynastyId: string,
    languageId: string,
    fkColumn: string,
    authorId: string,
    overwrite?: boolean
  ): Promise<void>;

  // =========================================================================
  // Lookup Methods
  // =========================================================================

  /**
   * Check if an entity exists by backward_compatibility
   * @param table The table name
   * @param backwardCompatibility The backward_compatibility value
   * @returns True if exists
   */
  exists(table: string, backwardCompatibility: string): Promise<boolean>;

  /**
   * Find entity ID by backward_compatibility
   * @param table The table name
   * @param backwardCompatibility The backward_compatibility value
   * @returns The entity ID or null
   */
  findByBackwardCompatibility(table: string, backwardCompatibility: string): Promise<string | null>;

  /**
   * Check if an image row already exists for a given owner + legacy path.
   * item_images, partner_images, partner_logos, collection_images,
   * contributor_images, and timeline_event_images have no
   * backward_compatibility column, so exists()/findByBackwardCompatibility()
   * cannot be used for them — identity is (owner id, legacy path) instead,
   * the same natural key used to derive the row's deterministic id.
   * @param table One of the six image tables
   * @param ownerId The id of the owning row (item_id, partner_id, etc.)
   * @param path The legacy relative path (not the post-sync UUID filename)
   * @returns The existing row's id, or null if not yet imported
   */
  imageExists(table: ImageTable, ownerId: string, path: string): Promise<string | null>;

  // =========================================================================
  // Extra JSON Read-Modify-Write (for bibliography injection, etc.)
  // =========================================================================

  /**
   * Read the extra JSON from a collection_translations row.
   * Returns null if no matching row or if extra is null.
   */
  getCollectionTranslationExtra(
    collectionId: string,
    languageId: string
  ): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on a collection_translations row.
   */
  setCollectionTranslationExtra(
    collectionId: string,
    languageId: string,
    extra: string
  ): Promise<void>;

  /**
   * Set the bibliography of a collection's translations in one language (M3,
   * pass 10): the entries as written, a blank line between two
   * (utils/bibliography-text.ts).
   */
  setCollectionTranslationBibliography(
    collectionId: string,
    languageId: string,
    bibliography: string
  ): Promise<void>;

  /**
   * Find a collection_translation row by (collectionId, languageId, contextId).
   * Returns null if not found.
   */
  getCollectionTranslationByKey(
    collectionId: string,
    languageId: string,
    contextId: string
  ): Promise<{ id: string; extra: Record<string, unknown> | null } | null>;

  /**
   * Update the extra JSON on a collection_translations row identified by
   * (collectionId, languageId, contextId).
   */
  setCollectionTranslationExtraByKey(
    collectionId: string,
    languageId: string,
    contextId: string,
    extra: string
  ): Promise<void>;

  /**
   * Update the description on a collection_translations row identified by
   * (collectionId, languageId, contextId): for a text a row written before it
   * was imported still lacks.
   */
  setCollectionTranslationDescriptionByKey(
    collectionId: string,
    languageId: string,
    contextId: string,
    description: string
  ): Promise<void>;

  /**
   * Update the title on a collection_translations row identified by
   * (collectionId, languageId, contextId): for a row written with a title that
   * was not legacy's.
   */
  setCollectionTranslationTitleByKey(
    collectionId: string,
    languageId: string,
    contextId: string,
    title: string
  ): Promise<void>;

  /**
   * Delete the collection_translations rows of a collection in one context — in
   * one language, when given: for rows an importer wrote with texts legacy does
   * not have.
   */
  deleteCollectionTranslations(
    collectionId: string,
    contextId: string,
    languageId?: string
  ): Promise<void>;

  /**
   * Find collection_translations rows whose `extra` holds a serialized Node
   * Buffer (`{"type":"Buffer","data":[…]}`) — the shape an importer leaves
   * behind when it stores a mysql2 `bit(1)` value without normalising it.
   * Used by ExtraBitBufferBackfillImporter.
   */
  findCollectionTranslationsWithSerializedBuffers(): Promise<
    Array<{ id: string; extra: Record<string, unknown> }>
  >;

  /**
   * Set the extra JSON on a collection_translations row identified by its id.
   */
  setCollectionTranslationExtraById(id: string, extra: string): Promise<void>;

  /**
   * Find collection_translations rows whose `extra` holds any of `keys` at
   * its top level, with their collection's backward_compatibility.
   * Used by CollectionCreditsImporter.
   */
  findCollectionTranslationsWithExtraKeys(keys: readonly string[]): Promise<
    Array<{
      id: string;
      collection_id: string;
      collection_backward_compatibility: string | null;
      collection_context_id: string | null;
      language_id: string;
      context_id: string;
      extra: Record<string, unknown>;
    }>
  >;

  /**
   * Set (or clear, with null) the extra JSON on a collection_translations row,
   * as given: the values were sanitized when they were first written, so they
   * are not converted again.
   */
  setCollectionTranslationExtraAsStoredById(id: string, extra: string | null): Promise<void>;

  /** Collection translations whose `extra` holds image captions or map descriptions (M16 F2). */
  findImageTextRows(): Promise<ImageTextRow[]>;

  /** The images of these collections, with their path and original name. */
  findCollectionImagePaths(
    collectionIds: readonly string[]
  ): Promise<
    Array<{ id: string; collection_id: string; path: string; original_name: string | null }>
  >;

  /**
   * Write an image's texts in one language (M16 F2), its id derived from its
   * legacy key and language; a second write of the same key replaces them.
   */
  upsertImageTranslation(data: ImageTextData & { image_type: string }): Promise<string>;

  /**
   * Every translation of each picture item whose rows carry a `photographer`
   * or `copyright` in `extra`, with the picture's image row and project key,
   * ordered by item, language and id. Used by PictureCreditsImporter.
   */
  findPictureCreditRows(): Promise<PictureCreditRow[]>;

  /** Item translations whose `extra` holds `catalogue_holding_link`. Used by LinksImporter. */
  findCatalogueLinkRows(): Promise<CatalogueRow[]>;

  /** Partner translations whose `extra` holds `urls`, with the partner's legacy key. */
  findPartnerUrlRows(): Promise<PartnerUrlRow[]>;

  /** Publication editions whose `extra` holds `shop_links`. */
  findShopLinkRows(): Promise<ShopLinkRow[]>;

  /**
   * Write a link (M16 F3), its id derived from its legacy key; a second write
   * of the same key replaces the first.
   */
  writeLink(data: LinkData): Promise<string>;

  /** Set (or clear, with null) the `extra` of a partner translation or a publication edition, as given. */
  setExtraAsStoredById(
    table: 'partner_translations' | 'publication_editions',
    id: string,
    extra: string | null
  ): Promise<void>;

  /**
   * Object, monument and detail translations whose `extra` holds `copyright`:
   * the sheet's rights line, not a picture's. Used by PictureCreditsImporter.
   */
  findImageRightsRows(): Promise<ImageRightsRow[]>;

  /** Set a translation's `image_rights` and its `extra` (null clears it), as given. */
  setItemTranslationImageRights(
    id: string,
    imageRights: string,
    extra: string | null
  ): Promise<void>;

  /**
   * Set a picture image's own text in one language (M16 B7) on its translation
   * row (`image_translations`, created if missing), as given; the row's other
   * texts are kept.
   */
  setItemImageTranslationCredit(
    imageId: string,
    languageId: string,
    key: 'photographer' | 'copyright',
    text: string
  ): Promise<void>;

  /** Picture translations holding `legacy_type`, with their picture's image-type tags (M16 B7). */
  findLegacyTypeRows(): Promise<LegacyTypeRow[]>;

  /**
   * Set an item image's `photographer` and `credit`, and clear its
   * `copyright` when asked. Used by PictureCreditsImporter.
   */
  setItemImagePictureCredit(
    id: string,
    photographer: string | null,
    credit: string | null,
    clearCopyright: boolean
  ): Promise<void>;

  /**
   * The images of objects, monuments and details that are their picture's
   * image too (the first picture's file, attached to the parent as well;
   * matched on the legacy source path, `original_name`), with that picture
   * image's credit fields and the picture's project key.
   */
  findPictureParentImages(): Promise<PictureParentImageRow[]>;

  /** partner_images rows whose `extra` holds `photographer`. */
  findPartnerImagesWithPhotographer(): Promise<
    Array<{ id: string; extra: Record<string, unknown> }>
  >;

  /** Set a partner image's `photographer` and its `extra` (null clears it), as given. */
  setPartnerImagePhotographer(
    id: string,
    photographer: string,
    extra: string | null
  ): Promise<void>;

  /**
   * Find item_translations rows whose `extra` holds any of `keys` at its top
   * level. Used by ItemTranslationColumnsImporter.
   */
  findItemTranslationsWithExtraKeys(
    keys: readonly string[]
  ): Promise<Array<{ id: string; extra: Record<string, unknown> }>>;

  /**
   * Set the given item_translations columns and the extra JSON (or clear it,
   * with null) on one row, as given: the values were sanitized when they were
   * first written, so they are not converted again. Only the columns of
   * ITEM_TRANSLATION_COLUMNS may be set.
   */
  setItemTranslationColumnsAsStoredById(
    id: string,
    columns: Record<string, string>,
    extra: string | null
  ): Promise<void>;

  /**
   * Set the given collection_translations columns and the extra JSON (or
   * clear it, with null) on one row, as given: the values were sanitized when
   * they were first written, so they are not converted again. Only the
   * columns of COLLECTION_TRANSLATION_COLUMNS may be set.
   */
  setCollectionTranslationColumnsAsStoredById(
    id: string,
    columns: Record<string, string>,
    extra: string | null
  ): Promise<void>;

  /**
   * Insert a contributor translation, or replace the name and description of
   * the one that exists for (contributor, language, context). The texts are
   * written as given, already sanitized where they came from.
   */
  upsertContributorTranslationAsStored(data: {
    id: string;
    contributor_id: string;
    language_id: string;
    context_id: string;
    name: string | null;
    description: string | null;
    backward_compatibility: string | null;
  }): Promise<void>;

  /**
   * Read the extra JSON from an item_translations row.
   * Returns null if no matching row or if extra is null.
   */
  getItemTranslationExtra(
    itemId: string,
    languageId: string
  ): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on an item_translations row.
   */
  setItemTranslationExtra(itemId: string, languageId: string, extra: string): Promise<void>;

  /**
   * Read the extra JSON from an item_translations row, scoped to one
   * context — unlike getItemTranslationExtra, safe when an item carries more
   * than one context's translation of the same language.
   */
  getItemTranslationExtraByContext(
    itemId: string,
    languageId: string,
    contextId: string
  ): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on an item_translations row, scoped to one context —
   * unlike setItemTranslationExtra, never touches a sibling context's row.
   */
  setItemTranslationExtraByContext(
    itemId: string,
    languageId: string,
    contextId: string,
    extra: string
  ): Promise<void>;

  /**
   * Set the description on an item_translations row, scoped to one context:
   * for a text a row written before it was imported still lacks.
   */
  setItemTranslationDescriptionByContext(
    itemId: string,
    languageId: string,
    contextId: string,
    description: string
  ): Promise<void>;

  /**
   * Whether an item_translations row already exists for this exact
   * (item, language, context) triple — the database's real uniqueness
   * constraint, independent of any one source record's backward_compatibility.
   */
  itemTranslationExistsForContext(
    itemId: string,
    languageId: string,
    contextId: string
  ): Promise<boolean>;

  /**
   * Find collection_item rows (placements) whose `extra` holds any of `keys`
   * at its top level. Used by CollectionItemColumnsImporter (M16 C1).
   */
  findCollectionItemsWithExtraKeys(keys: readonly string[]): Promise<
    Array<{
      id: string;
      collection_id: string;
      item_id: string;
      display_order: number | null;
      extra: Record<string, unknown>;
    }>
  >;

  /**
   * The picture items of `parentItemId` whose image has `originalName` (the
   * legacy path) as its path, which holds it before image-sync, or as its
   * original name, which holds it after. Used to resolve a placement's `picture`.
   */
  findPictureItemIdsByOriginalName(parentItemId: string, originalName: string): Promise<string[]>;

  /**
   * Set the placement columns (M16 C1) and the extra JSON (or clear it, with
   * null) on one collection_item row, as given: `extra` was sanitized when it
   * was first written, so it is not converted again.
   */
  setCollectionItemColumnsById(
    id: string,
    columns: CollectionItemColumns,
    extra: string | null
  ): Promise<void>;

  /**
   * The item, collection or partner translations whose `extra` holds any of
   * `keys` at its top level, with their owner. Used by VisitInformationImporter
   * (M16 D1).
   */
  findVisitInformationSources(
    owner: VisitOwner,
    keys: readonly string[]
  ): Promise<
    Array<{
      id: string;
      owner_id: string;
      language_id: string;
      context_id: string;
      backward_compatibility: string | null;
      extra: Record<string, unknown>;
    }>
  >;

  /**
   * Find placements whose `extra` holds any of `keys` at its top level, with
   * their collection's legacy key. Used by CollectionItemTranslationsImporter
   * (M16 C2).
   */
  findCollectionItemTextRows(keys: readonly string[]): Promise<
    Array<{
      id: string;
      collection_backward_compatibility: string | null;
      extra: Record<string, unknown>;
    }>
  >;

  /**
   * Insert an owner's visit information in one language and context, or
   * replace its texts. The texts are written as given, already sanitized
   * where they came from.
   */
  upsertVisitInformationAsStored(data: {
    id: string;
    owner: VisitOwner;
    ownerId: string;
    languageId: string;
    contextId: string;
    fields: VisitInformationFields;
    backwardCompatibility: string | null;
  }): Promise<void>;

  /**
   * Set (or clear, with null) the extra JSON of an item, collection or
   * partner translation, as given (sanitized when first written).
   */
  setVisitInformationSourceExtraAsStored(
    owner: VisitOwner,
    id: string,
    extra: string | null
  ): Promise<void>;

  /**
   * Write a placement's texts in one language (M16 C2), its id derived from
   * the placement and the language. Only the columns given are set; a second
   * write sets them again and leaves the others as they are. The texts were
   * sanitized when they were first written, so they are copied as stored.
   */
  upsertCollectionItemTranslation(
    placementId: string,
    languageId: string,
    columns: CollectionItemTranslationColumns
  ): Promise<string>;

  /**
   * Partner translations whose `extra` holds any of `keys` at its top level.
   * Used by PartnerColumnsImporter (M16 D2).
   */
  findPartnerTranslationsWithExtraKeys(
    keys: readonly string[]
  ): Promise<Array<{ id: string; partner_id: string; extra: Record<string, unknown> }>>;

  /** Set a partner's category, featured flag and city (M16 D2), those given only. */
  setPartnerColumns(
    partnerId: string,
    columns: { category?: string; featured?: boolean; city?: string }
  ): Promise<void>;

  /** Insert a partner's contact at a position, or replace its fields, as given. */
  upsertPartnerContactAsStored(data: {
    id: string;
    partnerId: string;
    displayOrder: number;
    fields: Partial<Record<'name' | 'title' | 'email' | 'phone' | 'fax', string>>;
  }): Promise<void>;

  /**
   * Set a partner translation's `also_known_as` (when given; null keeps the
   * one it has) and its extra JSON (or clear it, with null), as given.
   */
  setPartnerTranslationColumnsAsStored(
    id: string,
    alsoKnownAs: string | null,
    extra: string | null
  ): Promise<void>;

  /**
   * Replace a placement's Explore monuments (M16 C4) with these rows and their
   * museums, in order; each row's id derives from the placement and its
   * position.
   */
  replaceCollectionItemExploreMonuments(
    placementId: string,
    monuments: Array<
      ExploreMonumentPlan & { location_collection_id: string | null; partner_ids: string[] }
    >
  ): Promise<void>;

  /**
   * Every placement's Explore monument rows (M16 C4) with their placed item
   * and museums, in placement and position order (Explore pass 6, D1).
   */
  findExploreMonumentStructureRows(): Promise<ExploreMonumentStructureRow[]>;

  /** Set an item's coordinates and zoom where it has no coordinates; the rows changed. */
  setItemPositionIfUnset(
    itemId: string,
    latitude: number,
    longitude: number,
    mapZoom: number | null
  ): Promise<number>;

  /** Set an item's partner where it has none; the rows changed. */
  setItemPartnerIdIfUnset(itemId: string, partnerId: string): Promise<number>;

  /** Set a partner's `monument_item_id` where it has none; the rows changed. */
  setPartnerMonumentItemIdIfUnset(partnerId: string, itemId: string): Promise<number>;

  /** Each of these partners' `monument_item_id`, where it has one. */
  findPartnerMonumentItemIds(partnerIds: string[]): Promise<Map<string, string>>;

  /**
   * Write an item-to-item link unless one already joins the two items in
   * that context (or has that legacy key); the rows written (Explore pass 6, D1).
   */
  writeItemItemLinkIfAbsent(data: ItemItemLinkData): Promise<number>;

  /**
   * Read the extra JSON from a collection_item pivot row.
   * Returns null if no matching row or if extra is null.
   */
  getCollectionItemExtra(
    collectionId: string,
    itemId: string
  ): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on a collection_item pivot row.
   */
  setCollectionItemExtra(collectionId: string, itemId: string, extra: string): Promise<void>;

  /**
   * Check whether a collection_item pivot row exists. Needed to distinguish
   * "no pivot" from "pivot with null extra" (getCollectionItemExtra returns
   * null for both).
   */
  collectionItemPivotExists(collectionId: string, itemId: string): Promise<boolean>;

  /**
   * The objects and monuments placed directly in a collection, with their
   * legacy keys: what the gallery placement-order step ranks.
   */
  findCollectionItemKeys(
    collectionId: string
  ): Promise<Array<{ item_id: string; backward_compatibility: string | null }>>;

  /** The ids of a collection's direct children of one type, by id. */
  findChildCollectionIds(parentId: string, type: string): Promise<string[]>;

  /**
   * Set a collection's `cover_item_id` (pass 6, D1: a gallery's banner item).
   */
  setCollectionCoverItem(collectionId: string, itemId: string): Promise<void>;

  /**
   * Set a collection's `cover_image_id` (M4, C6: a Travels itinerary whose main
   * picture is one of its locations' collection images).
   */
  setCollectionCoverImage(collectionId: string, imageId: string): Promise<void>;

  /** Set one placement's display_order. */
  setCollectionItemDisplayOrder(
    collectionId: string,
    itemId: string,
    displayOrder: number
  ): Promise<void>;

  /**
   * Read the extra JSON from a collection_images row.
   * Returns null if no matching row or if extra is null.
   */
  getCollectionImageExtra(collectionImageId: string): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on a collection_images row.
   */
  setCollectionImageExtra(collectionImageId: string, extraJson: string): Promise<void>;

  /**
   * Attach tags to a collection image via collection_image_tag pivot.
   */
  attachTagsToCollectionImage(collectionImageId: string, tagIds: string[]): Promise<void>;

  /**
   * Get all language_ids that have translations for a given collection.
   */
  getCollectionTranslationLanguages(collectionId: string): Promise<string[]>;

  /**
   * Get all language_ids that have translations for a given item.
   */
  getItemTranslationLanguages(itemId: string): Promise<string[]>;

  // =========================================================================
  // Update Methods (for post-processing / re-parenting)
  // =========================================================================

  /**
   * Get a collection's current parent_id (null when it has no parent).
   * Used by re-parenting steps to detect no-op updates on reruns.
   */
  getCollectionParentId(collectionId: string): Promise<string | null>;

  /**
   * Update a collection's parent_id (for re-parenting, e.g., locations under regions)
   */
  updateCollectionParentId(collectionId: string, parentId: string): Promise<void>;

  /**
   * Update a collection's display_order: for an order a collection written
   * before it was imported still lacks.
   */
  updateCollectionDisplayOrder(collectionId: string, displayOrder: number | null): Promise<void>;

  /**
   * Set a collection's position: for a collection written before its legacy
   * coordinates were carried.
   */
  updateCollectionGeo(
    collectionId: string,
    latitude: number | null,
    longitude: number | null,
    mapZoom: number | null
  ): Promise<void>;

  /**
   * Get a collection's current context_id.
   * Used by re-context steps to detect no-op updates on reruns.
   */
  getCollectionContextId(collectionId: string): Promise<string | null>;

  /**
   * Move a collection to another context (for re-context steps, e.g., #1494).
   */
  updateCollectionContextId(collectionId: string, contextId: string): Promise<void>;

  /**
   * Move all of a collection's translations to another context.
   * Rows already in the target context are left untouched, so the call is
   * idempotent and safe to repeat after a partial failure.
   */
  updateCollectionTranslationsContextId(collectionId: string, contextId: string): Promise<void>;

  /**
   * Read the extra JSON from a collections row.
   * Returns null if no matching row or if extra is null.
   */
  getCollectionExtra(collectionId: string): Promise<Record<string, unknown> | null>;

  /**
   * Set the extra JSON on a collections row.
   */
  setCollectionExtra(collectionId: string, extra: string): Promise<void>;

  /**
   * Find collections rows whose `extra` holds any of `keys` at its top level.
   * Used by CollectionRelationsImporter.
   */
  findCollectionsWithExtraKeys(
    keys: readonly string[]
  ): Promise<Array<{ id: string; extra: Record<string, unknown> }>>;

  /**
   * Replace a collection's other countries (`collection_country`) with these
   * ISO3 ids, in this order.
   */
  replaceCollectionCountries(collectionId: string, countryIds: readonly string[]): Promise<void>;

  /**
   * Replace a collection's links of one kind (`collection_collection`) with
   * these collections, in this order.
   */
  replaceCollectionLinks(
    collectionId: string,
    kind: string,
    relatedCollectionIds: readonly string[]
  ): Promise<void>;

  /**
   * Set a collection's `cover_item_id` and `days` (those given) and its extra
   * JSON (or clear it, with null), as given: the extra was sanitized when it
   * was first written.
   */
  setCollectionRelationColumnsAsStored(
    collectionId: string,
    columns: { cover_item_id?: string; days?: number },
    extra: string | null
  ): Promise<void>;

  /**
   * Set whether a collection is a draft (M17 A1, #2742): not ready for any
   * site. Used by the exhibition and Explore theme importers and by
   * CollectionFlagsImporter.
   */
  setCollectionFlags(collectionId: string, flags: { draft?: boolean }): Promise<void>;

  /**
   * Get a collection's current purpose (null when unset).
   * Used by marker steps' ensure-semantics to detect no-op updates on reruns.
   */
  getCollectionPurpose(collectionId: string): Promise<string | null>;

  /**
   * Set a collection's purpose (functional role within its context, #1505).
   */
  updateCollectionPurpose(collectionId: string, purpose: CollectionPurpose): Promise<void>;

  /**
   * Backfill purpose on collections matched by a backward_compatibility
   * pattern (SQL LIKE), only where purpose is still null (#1505).
   * @returns The number of rows updated.
   */
  backfillCollectionPurposeByBackwardCompatibility(
    bcPattern: string,
    purpose: CollectionPurpose
  ): Promise<number>;

  /**
   * Update an entity's backward_compatibility value.
   * Used for dedup scenarios where a second BC needs to be appended (semicolon-delimited).
   * @param table The table name (e.g., 'tags')
   * @param id The entity UUID
   * @param backwardCompatibility The new backward_compatibility value
   */
  updateBackwardCompatibility(
    table: string,
    id: string,
    backwardCompatibility: string
  ): Promise<void>;
}
