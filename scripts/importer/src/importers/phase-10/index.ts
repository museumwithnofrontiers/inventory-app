/**
 * Phase 10 Importers - Thematic Gallery Data
 *
 * Imports exhibitions, galleries, themes, and related data from the
 * mwnf3_thematic_gallery legacy database.
 *
 * This phase runs LAST because THG galleries can reference items from
 * ALL other legacy databases (mwnf3, SH, Explore, etc.).
 */

export { ThgGalleryContextImporter } from './thg-gallery-context-importer.js';
export { ThgRootCollectionsImporter } from './thg-root-collections-importer.js';
export { ThgGalleryImporter } from './thg-gallery-importer.js';
export { ThgGalleryLangImporter } from './thg-gallery-lang-importer.js';
export { ThgGalleryTranslationImporter } from './thg-gallery-translation-importer.js';
export { ThgThemeImporter } from './thg-theme-importer.js';
export { ThgThemeTranslationImporter } from './thg-theme-translation-importer.js';
export { ThgThemeItemImporter } from './thg-theme-item-importer.js';
export { ThgThemeItemTranslationImporter } from './thg-theme-item-translation-importer.js';
export { ThgThemeCoverImageImporter } from './thg-theme-cover-image-importer.js';
export { ThgItemRelatedImporter } from './thg-item-related-importer.js';
export { ThgItemRelatedTranslationImporter } from './thg-item-related-translation-importer.js';

// Gallery-Item Link Importers (direct links from thg_gallery to items)
export { ThgGalleryNativeProjectImporter } from './thg-gallery-native-project-importer.js';
export { ThgGalleryMwnf3ObjectImporter } from './thg-gallery-mwnf3-object-importer.js';
export { ThgGalleryMwnf3MonumentImporter } from './thg-gallery-mwnf3-monument-importer.js';
export { ThgGalleryShObjectImporter } from './thg-gallery-sh-object-importer.js';
export { ThgGalleryShMonumentImporter } from './thg-gallery-sh-monument-importer.js';
export { ThgGalleryTravelMonumentImporter } from './thg-gallery-travel-monument-importer.js';
export { ThgGalleryExploreMonumentImporter } from './thg-gallery-explore-monument-importer.js';
export { ThgGalleryPlacementOrderImporter } from './thg-gallery-placement-order-importer.js';
export { ThgGalleryCoverItemImporter } from './thg-gallery-cover-item-importer.js';

// THG Tags
export { ThgTagImporter } from './thg-tag-importer.js';

// THG Timelines
export { ThgTimelineImporter } from './thg-timeline-importer.js';

// THG Gallery Content (logos, related content)
export { ThgGalleryContentImporter } from './thg-gallery-content-importer.js';

// THG Exhibition partner-page exclusions
export { ThgHiddenMuseumImporter } from './thg-hidden-museum-importer.js';
