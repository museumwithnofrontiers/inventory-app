<?php

use App\Enums\OAuthScope;
use App\Http\Controllers\Api\MarkdownController;
use App\Http\Controllers\ArtistController;
use App\Http\Controllers\AuthorController;
use App\Http\Controllers\AuthorTranslationController;
use App\Http\Controllers\AvailableImageController;
use App\Http\Controllers\CollectionController;
use App\Http\Controllers\CollectionImageController;
use App\Http\Controllers\CollectionItemExploreMonumentController;
use App\Http\Controllers\CollectionItemTranslationController;
use App\Http\Controllers\CollectionTranslationController;
use App\Http\Controllers\ContextController;
use App\Http\Controllers\ContributorController;
use App\Http\Controllers\ContributorImageController;
use App\Http\Controllers\ContributorTranslationController;
use App\Http\Controllers\CountryController;
use App\Http\Controllers\CountryTranslationController;
use App\Http\Controllers\DynastyController;
use App\Http\Controllers\DynastyTranslationController;
use App\Http\Controllers\GlossaryController;
use App\Http\Controllers\GlossarySpellingController;
use App\Http\Controllers\GlossaryTranslationController;
use App\Http\Controllers\ImageTranslationController;
use App\Http\Controllers\ImageUploadController;
use App\Http\Controllers\InfoController;
use App\Http\Controllers\ItemController;
use App\Http\Controllers\ItemDocumentController;
use App\Http\Controllers\ItemImageController;
use App\Http\Controllers\ItemItemLinkController;
use App\Http\Controllers\ItemItemLinkTranslationController;
use App\Http\Controllers\ItemTranslationController;
use App\Http\Controllers\LanguageController;
use App\Http\Controllers\LanguageTranslationController;
use App\Http\Controllers\LinkController;
use App\Http\Controllers\PartnerContactController;
use App\Http\Controllers\PartnerController;
use App\Http\Controllers\PartnerImageController;
use App\Http\Controllers\PartnerLogoController;
use App\Http\Controllers\PartnerTranslationController;
use App\Http\Controllers\PartnerTranslationImageController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectTranslationController;
use App\Http\Controllers\PublicationController;
use App\Http\Controllers\PublicationDocumentController;
use App\Http\Controllers\PublicationEditionController;
use App\Http\Controllers\PublicationEditionTranslationController;
use App\Http\Controllers\PublicationImageController;
use App\Http\Controllers\PublicationTranslationController;
use App\Http\Controllers\TagController;
use App\Http\Controllers\TimelineController;
use App\Http\Controllers\TimelineEventController;
use App\Http\Controllers\TimelineEventImageController;
use App\Http\Controllers\TimelineEventTranslationController;
use App\Http\Controllers\TimelineTranslationController;
use App\Http\Controllers\UserPermissionsController;
use App\Http\Controllers\VisitInformationController;
use App\Http\Middleware\AuthorizeApiRequest;
use App\Http\Middleware\EnsureAccountIsActive;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public info endpoints for monitoring and API information
Route::get('/info', [InfoController::class, 'index'])->name('info.index');
Route::get('/health', [InfoController::class, 'health'])->name('info.health');
Route::get('/version', [InfoController::class, 'version'])->name('info.version');

/**
 * The signed-in user's own profile, role and permissions: the only account
 * data the API serves. Users, roles and permissions change in the panel only.
 */
Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware(['auth:api', EnsureAccountIsActive::class, 'scope:'.OAuthScope::API_READ->value.','.OAuthScope::MCP->value])->name('user.show');

Route::get('/user/permissions', [UserPermissionsController::class, 'index'])
    ->name('user.permissions')
    ->middleware(['auth:api', EnsureAccountIsActive::class, 'scope:'.OAuthScope::API_READ->value.','.OAuthScope::MCP->value]);

// Data routes. The scope limits the token; the model's policy decides, as on
// the panel and the MCP server (AuthorizeApiRequest: read, create, update, delete)
Route::middleware(['auth:api', EnsureAccountIsActive::class])->group(function () {
    // READ operations: view / viewAny
    Route::middleware(['scopes:'.OAuthScope::API_READ->value, AuthorizeApiRequest::class.':read'])->group(function () {
        // Context routes (read)
        Route::get('context/default', [ContextController::class, 'getDefault'])->name('context.getDefault');
        Route::get('context/{context}', [ContextController::class, 'show'])->name('context.show');
        Route::get('context', [ContextController::class, 'index'])->name('context.index');

        // Language routes (read)
        Route::get('language/default', [LanguageController::class, 'getDefault'])->name('language.getDefault');
        Route::get('language/english', [LanguageController::class, 'getEnglish'])->name('language.getEnglish');
        Route::get('language/{language}', [LanguageController::class, 'show'])->name('language.show');
        Route::get('language', [LanguageController::class, 'index'])->name('language.index');

        // Language Translation routes (read)
        Route::get('language-translation/{languageTranslation}', [LanguageTranslationController::class, 'show'])->name('language-translation.show');
        Route::get('language-translation', [LanguageTranslationController::class, 'index'])->name('language-translation.index');

        // Glossary routes (read)
        Route::get('glossary/{glossary}', [GlossaryController::class, 'show'])->name('glossary.show');
        Route::get('glossary', [GlossaryController::class, 'index'])->name('glossary.index');
        Route::get('glossary-translation/{glossaryTranslation}', [GlossaryTranslationController::class, 'show'])->name('glossary-translation.show');
        Route::get('glossary-translation', [GlossaryTranslationController::class, 'index'])->name('glossary-translation.index');
        Route::get('glossary-spelling/{glossarySpelling}', [GlossarySpellingController::class, 'show'])->name('glossary-spelling.show');
        Route::get('glossary-spelling', [GlossarySpellingController::class, 'index'])->name('glossary-spelling.index');

        // Project routes (read)
        Route::get('project/{project}', [ProjectController::class, 'show'])->name('project.show');
        Route::get('project', [ProjectController::class, 'index'])->name('project.index');
        Route::get('project-translation/{projectTranslation}', [ProjectTranslationController::class, 'show'])->name('project-translation.show');
        Route::get('project-translation', [ProjectTranslationController::class, 'index'])->name('project-translation.index');

        // Country routes (read)
        Route::get('country/{country}', [CountryController::class, 'show'])->name('country.show');
        Route::get('country', [CountryController::class, 'index'])->name('country.index');

        // Country Translation routes (read)
        Route::get('country-translation/{countryTranslation}', [CountryTranslationController::class, 'show'])->name('country-translation.show');
        Route::get('country-translation', [CountryTranslationController::class, 'index'])->name('country-translation.index');

        // Tag routes (read)
        Route::get('tag/for-item/{item}', [TagController::class, 'forItem'])->name('tag.forItem');
        Route::get('tag/{tag}', [TagController::class, 'show'])->name('tag.show');
        Route::get('tag', [TagController::class, 'index'])->name('tag.index');

        // Artist routes (read)
        Route::get('artist/{artist}', [ArtistController::class, 'show'])->name('artist.show');
        Route::get('artist', [ArtistController::class, 'index'])->name('artist.index');

        // Dynasty routes (read)
        Route::get('dynasty/{dynasty}', [DynastyController::class, 'show'])->name('dynasty.show');
        Route::get('dynasty', [DynastyController::class, 'index'])->name('dynasty.index');

        // Dynasty Translation routes (read)
        Route::get('dynasty-translation/{dynastyTranslation}', [DynastyTranslationController::class, 'show'])->name('dynasty-translation.show');
        Route::get('dynasty-translation', [DynastyTranslationController::class, 'index'])->name('dynasty-translation.index');

        // Author routes (read)
        Route::get('author/{author}', [AuthorController::class, 'show'])->name('author.show');
        Route::get('author', [AuthorController::class, 'index'])->name('author.index');

        // Author Translation routes (read)
        Route::get('author-translation/{authorTranslation}', [AuthorTranslationController::class, 'show'])->name('author-translation.show');
        Route::get('author-translation', [AuthorTranslationController::class, 'index'])->name('author-translation.index');

        // Timeline routes (read)
        Route::get('timeline/{timeline}', [TimelineController::class, 'show'])->name('timeline.show');
        Route::get('timeline', [TimelineController::class, 'index'])->name('timeline.index');
        Route::get('timeline-translation/{timelineTranslation}', [TimelineTranslationController::class, 'show'])->name('timeline-translation.show');
        Route::get('timeline-translation', [TimelineTranslationController::class, 'index'])->name('timeline-translation.index');

        // Timeline Event routes (read)
        Route::get('timeline-event/{timelineEvent}', [TimelineEventController::class, 'show'])->name('timeline-event.show');
        Route::get('timeline-event', [TimelineEventController::class, 'index'])->name('timeline-event.index');

        // Timeline Event Translation routes (read)
        Route::get('timeline-event-translation/{timelineEventTranslation}', [TimelineEventTranslationController::class, 'show'])->name('timeline-event-translation.show');

        // Timeline Event Image routes (read)
        Route::get('timeline-event-image/{timelineEventImage}', [TimelineEventImageController::class, 'show'])->name('timeline-event-image.show');

        // Partner routes (read)
        Route::get('partner/{partner}', [PartnerController::class, 'show'])->name('partner.show');
        Route::get('partner', [PartnerController::class, 'index'])->name('partner.index');

        // Partner Translation routes (read)
        Route::get('partner-translation/{partnerTranslation}', [PartnerTranslationController::class, 'show'])->name('partner-translation.show');
        Route::get('partner-translation', [PartnerTranslationController::class, 'index'])->name('partner-translation.index');

        // Partner Image routes (read)
        Route::get('partner-image/{partnerImage}/download', [PartnerImageController::class, 'download'])->name('partner-image.download');
        Route::get('partner-image/{partnerImage}/view', [PartnerImageController::class, 'view'])->name('partner-image.view');
        Route::get('partner-image/{partnerImage}', [PartnerImageController::class, 'show'])->name('partner-image.show');
        Route::get('partner-image', [PartnerImageController::class, 'index'])->name('partner-image.index');

        // Partner Logo routes (read)
        Route::get('partner-logo/{partnerLogo}/download', [PartnerLogoController::class, 'download'])->name('partner-logo.download');
        Route::get('partner-logo/{partnerLogo}/view', [PartnerLogoController::class, 'view'])->name('partner-logo.view');
        Route::get('partner-logo/{partnerLogo}', [PartnerLogoController::class, 'show'])->name('partner-logo.show');
        Route::get('partner-logo', [PartnerLogoController::class, 'index'])->name('partner-logo.index');

        // Partner Translation Image routes (read)
        Route::get('partner-translation-image/{partnerTranslationImage}/download', [PartnerTranslationImageController::class, 'download'])->name('partner-translation-image.download');
        Route::get('partner-translation-image/{partnerTranslationImage}/view', [PartnerTranslationImageController::class, 'view'])->name('partner-translation-image.view');
        Route::get('partner-translation-image/{partnerTranslationImage}', [PartnerTranslationImageController::class, 'show'])->name('partner-translation-image.show');
        Route::get('partner-translation-image', [PartnerTranslationImageController::class, 'index'])->name('partner-translation-image.index');

        // Contributor routes (read)
        Route::get('contributor/{contributor}', [ContributorController::class, 'show'])->name('contributor.show');
        Route::get('contributor', [ContributorController::class, 'index'])->name('contributor.index');

        // Contributor Translation routes (read)
        Route::get('contributor-translation/{contributorTranslation}', [ContributorTranslationController::class, 'show'])->name('contributor-translation.show');
        Route::get('contributor-translation', [ContributorTranslationController::class, 'index'])->name('contributor-translation.index');

        // Contributor Image routes (read)
        Route::get('contributor-image/{contributorImage}/download', [ContributorImageController::class, 'download'])->name('contributor-image.download');
        Route::get('contributor-image/{contributorImage}/view', [ContributorImageController::class, 'view'])->name('contributor-image.view');
        Route::get('contributor-image/{contributorImage}', [ContributorImageController::class, 'show'])->name('contributor-image.show');
        Route::get('contributor-image', [ContributorImageController::class, 'index'])->name('contributor-image.index');

        // Item routes (read)
        Route::get('item/for-tag/{tag}', [ItemController::class, 'forTag'])->name('item.forTag');
        Route::post('item/with-all-tags', [ItemController::class, 'withAllTags'])->name('item.withAllTags');
        Route::post('item/with-any-tags', [ItemController::class, 'withAnyTags'])->name('item.withAnyTags');
        Route::get('item/type/{type}', [ItemController::class, 'byType'])->name('item.byType');
        Route::get('item/parents', [ItemController::class, 'parents'])->name('item.parents');
        Route::get('item/children', [ItemController::class, 'children'])->name('item.children');
        Route::get('item/{item}', [ItemController::class, 'show'])->name('item.show');
        Route::get('item', [ItemController::class, 'index'])->name('item.index');

        // ItemImage routes (read)
        Route::get('item/{item}/images', [ItemImageController::class, 'index'])->name('item.images.index');
        Route::get('item-image/{itemImage}/download', [ItemImageController::class, 'download'])->name('item-image.download');
        Route::get('item-image/{itemImage}/view', [ItemImageController::class, 'view'])->name('item-image.view');
        Route::get('item-image/{itemImage}', [ItemImageController::class, 'show'])->name('item-image.show');

        // ImageTranslation routes (read): an image's texts per language
        Route::get('image-translation', [ImageTranslationController::class, 'index'])->name('image-translation.index');
        Route::get('image-translation/{imageTranslation}', [ImageTranslationController::class, 'show'])->name('image-translation.show');

        // CollectionItemTranslation routes (read): a placement's texts per language
        Route::get('collection-item-translation', [CollectionItemTranslationController::class, 'index'])->name('collection-item-translation.index');
        Route::get('collection-item-translation/{collectionItemTranslation}', [CollectionItemTranslationController::class, 'show'])->name('collection-item-translation.show');

        // CollectionItemExploreMonument routes (read): the Explore monuments a placement stands for
        Route::get('collection-item-explore-monument', [CollectionItemExploreMonumentController::class, 'index'])->name('collection-item-explore-monument.index');
        Route::get('collection-item-explore-monument/{collectionItemExploreMonument}', [CollectionItemExploreMonumentController::class, 'show'])->name('collection-item-explore-monument.show');

        // Link routes (read): the links of items, collections, partners and publication editions
        Route::get('item/{item}/links', [LinkController::class, 'indexForItem'])->name('item.links.index');
        Route::get('collection/{collection}/links', [LinkController::class, 'indexForCollection'])->name('collection.links.index');
        Route::get('partner/{partner}/links', [LinkController::class, 'indexForPartner'])->name('partner.links.index');
        Route::get('publication-edition/{publicationEdition}/links', [LinkController::class, 'indexForPublicationEdition'])->name('publication-edition.links.index');
        Route::get('link/{link}', [LinkController::class, 'show'])->name('link.show');

        // ItemDocument routes (read)
        Route::get('item/{item}/documents', [ItemDocumentController::class, 'index'])->name('item.documents.index');
        Route::get('item-document/{itemDocument}/download', [ItemDocumentController::class, 'download'])->name('item-document.download');
        Route::get('item-document/{itemDocument}', [ItemDocumentController::class, 'show'])->name('item-document.show');

        // ItemItemLink routes (read)
        Route::get('item-item-link/{itemItemLink}', [ItemItemLinkController::class, 'show'])->name('item-item-link.show');
        Route::get('item-item-link', [ItemItemLinkController::class, 'index'])->name('item-item-link.index');

        // ItemItemLinkTranslation routes (read)
        Route::get('item-item-link-translation/{itemItemLinkTranslation}', [ItemItemLinkTranslationController::class, 'show'])->name('item-item-link-translation.show');
        Route::get('item-item-link-translation', [ItemItemLinkTranslationController::class, 'index'])->name('item-item-link-translation.index');

        // Image upload routes (read)
        Route::get('image-upload/{id}/status', [ImageUploadController::class, 'status'])->name('image-upload.status');
        Route::get('image-upload/{image_upload}', [ImageUploadController::class, 'show'])->name('image-upload.show');
        Route::get('image-upload', [ImageUploadController::class, 'index'])->name('image-upload.index');

        // Available image routes (read)
        Route::get('available-image/{available_image}/download', [AvailableImageController::class, 'download'])->name('available-image.download');
        Route::get('available-image/{available_image}/view', [AvailableImageController::class, 'view'])->name('available-image.view');
        Route::get('available-image/{available_image}', [AvailableImageController::class, 'show'])->name('available-image.show');
        Route::get('available-image', [AvailableImageController::class, 'index'])->name('available-image.index');

        // Translation routes (read)
        Route::get('item-translation/{item_translation}', [ItemTranslationController::class, 'show'])->name('item-translation.show');
        Route::get('item-translation', [ItemTranslationController::class, 'index'])->name('item-translation.index');
        Route::get('collection-translation/{collection_translation}', [CollectionTranslationController::class, 'show'])->name('collection-translation.show');
        Route::get('collection-translation', [CollectionTranslationController::class, 'index'])->name('collection-translation.index');

        // Collection routes (read)
        Route::get('collection/type/{type}', [CollectionController::class, 'byType'])->name('collection.byType');
        Route::get('collection/{collection}', [CollectionController::class, 'show'])->name('collection.show');
        Route::get('collection', [CollectionController::class, 'index'])->name('collection.index');

        // CollectionImage routes (read)
        Route::get('collection/{collection}/images', [CollectionImageController::class, 'index'])->name('collection.images.index');
        Route::get('collection-image/{collectionImage}/download', [CollectionImageController::class, 'download'])->name('collection-image.download');
        Route::get('collection-image/{collectionImage}/view', [CollectionImageController::class, 'view'])->name('collection-image.view');
        Route::get('collection-image/{collectionImage}', [CollectionImageController::class, 'show'])->name('collection-image.show');

        // Publication routes (read)
        Route::get('publication/{publication}', [PublicationController::class, 'show'])->name('publication.show');
        Route::get('publication', [PublicationController::class, 'index'])->name('publication.index');

        // Publication Translation routes (read)
        Route::get('publication-translation/{publicationTranslation}', [PublicationTranslationController::class, 'show'])->name('publication-translation.show');
        Route::get('publication-translation', [PublicationTranslationController::class, 'index'])->name('publication-translation.index');

        // Visit information routes (read, M16 D1)
        Route::get('visit-information/{visitInformation}', [VisitInformationController::class, 'show'])->name('visit-information.show');
        Route::get('visit-information', [VisitInformationController::class, 'index'])->name('visit-information.index');

        // Partner contact routes (read, M16 D2)
        Route::get('partner-contact/{partnerContact}', [PartnerContactController::class, 'show'])->name('partner-contact.show');
        Route::get('partner-contact', [PartnerContactController::class, 'index'])->name('partner-contact.index');

        // Publication Edition routes (read)
        Route::get('publication-edition/{publicationEdition}', [PublicationEditionController::class, 'show'])->name('publication-edition.show');
        Route::get('publication-edition', [PublicationEditionController::class, 'index'])->name('publication-edition.index');
        Route::get('publication-edition-translation/{publicationEditionTranslation}', [PublicationEditionTranslationController::class, 'show'])->name('publication-edition-translation.show');
        Route::get('publication-edition-translation', [PublicationEditionTranslationController::class, 'index'])->name('publication-edition-translation.index');

        // PublicationImage routes (read)
        Route::get('publication/{publication}/images', [PublicationImageController::class, 'index'])->name('publication.images.index');
        Route::get('publication-image/{publicationImage}/download', [PublicationImageController::class, 'download'])->name('publication-image.download');
        Route::get('publication-image/{publicationImage}/view', [PublicationImageController::class, 'view'])->name('publication-image.view');
        Route::get('publication-image/{publicationImage}', [PublicationImageController::class, 'show'])->name('publication-image.show');

        // PublicationDocument routes (read; the public URL is /doc/{filename})
        Route::get('publication/{publication}/documents', [PublicationDocumentController::class, 'index'])->name('publication.documents.index');
        Route::get('publication-document/{publicationDocument}/download', [PublicationDocumentController::class, 'download'])->name('publication-document.download');
        Route::get('publication-document/{publicationDocument}', [PublicationDocumentController::class, 'show'])->name('publication-document.show');

    });

    // CREATE operations: create
    Route::middleware(['scopes:'.OAuthScope::API_WRITE->value, AuthorizeApiRequest::class.':create'])->group(function () {
        Route::post('context', [ContextController::class, 'store'])->name('context.store');
        Route::post('language', [LanguageController::class, 'store'])->name('language.store');
        Route::post('language-translation', [LanguageTranslationController::class, 'store'])->name('language-translation.store');
        Route::post('glossary', [GlossaryController::class, 'store'])->name('glossary.store');
        Route::post('glossary/{glossary}/attach-synonym', [GlossaryController::class, 'attachSynonym'])->name('glossary.attachSynonym');
        Route::post('glossary-translation', [GlossaryTranslationController::class, 'store'])->name('glossary-translation.store');
        Route::post('glossary-spelling', [GlossarySpellingController::class, 'store'])->name('glossary-spelling.store');
        Route::post('country', [CountryController::class, 'store'])->name('country.store');
        Route::post('country-translation', [CountryTranslationController::class, 'store'])->name('country-translation.store');
        Route::post('tag', [TagController::class, 'store'])->name('tag.store');
        Route::post('artist', [ArtistController::class, 'store'])->name('artist.store');
        Route::post('dynasty', [DynastyController::class, 'store'])->name('dynasty.store');
        Route::post('dynasty-translation', [DynastyTranslationController::class, 'store'])->name('dynasty-translation.store');
        Route::post('author', [AuthorController::class, 'store'])->name('author.store');
        Route::post('author-translation', [AuthorTranslationController::class, 'store'])->name('author-translation.store');
        Route::post('timeline', [TimelineController::class, 'store'])->name('timeline.store');
        Route::post('timeline-translation', [TimelineTranslationController::class, 'store'])->name('timeline-translation.store');
        Route::post('timeline-event', [TimelineEventController::class, 'store'])->name('timeline-event.store');
        Route::post('timeline-event-translation', [TimelineEventTranslationController::class, 'store'])->name('timeline-event-translation.store');
        Route::post('partner', [PartnerController::class, 'store'])->name('partner.store');
        Route::post('partner/{partner}/attach-image', [PartnerImageController::class, 'attachFromAvailable'])->name('partner.attachImage');
        Route::post('partner-translation', [PartnerTranslationController::class, 'store'])->name('partner-translation.store');
        Route::post('partner-translation/{partnerTranslation}/attach-image', [PartnerTranslationImageController::class, 'attachFromAvailable'])->name('partner-translation.attachImage');
        Route::post('partner-image', [PartnerImageController::class, 'store'])->name('partner-image.store');
        Route::post('partner-logo', [PartnerLogoController::class, 'store'])->name('partner-logo.store');
        Route::post('partner-translation-image', [PartnerTranslationImageController::class, 'store'])->name('partner-translation-image.store');
        Route::post('contributor', [ContributorController::class, 'store'])->name('contributor.store');
        Route::post('contributor/{contributor}/attach-image', [ContributorImageController::class, 'attachFromAvailable'])->name('contributor.attachImage');
        Route::post('contributor-translation', [ContributorTranslationController::class, 'store'])->name('contributor-translation.store');
        Route::post('contributor-image', [ContributorImageController::class, 'store'])->name('contributor-image.store');
        Route::post('item', [ItemController::class, 'store'])->name('item.store');
        Route::post('item/{item}/images', [ItemImageController::class, 'store'])->name('item.images.store');
        Route::post('image-translation', [ImageTranslationController::class, 'store'])->name('image-translation.store');
        Route::post('collection-item-translation', [CollectionItemTranslationController::class, 'store'])->name('collection-item-translation.store');
        Route::post('collection-item-explore-monument', [CollectionItemExploreMonumentController::class, 'store'])->name('collection-item-explore-monument.store');
        Route::post('item/{item}/attach-image', [ItemImageController::class, 'attachFromAvailable'])->name('item.attachImage');
        Route::post('item/{item}/links', [LinkController::class, 'storeForItem'])->name('item.links.store');
        Route::post('collection/{collection}/links', [LinkController::class, 'storeForCollection'])->name('collection.links.store');
        Route::post('partner/{partner}/links', [LinkController::class, 'storeForPartner'])->name('partner.links.store');
        Route::post('publication-edition/{publicationEdition}/links', [LinkController::class, 'storeForPublicationEdition'])->name('publication-edition.links.store');
        Route::post('item/{item}/documents', [ItemDocumentController::class, 'store'])->name('item.documents.store');
        Route::post('item/{item}/attach-tag', [ItemController::class, 'attachTag'])->name('item.attachTag');
        Route::post('item/{item}/attach-tags', [ItemController::class, 'attachTags'])->name('item.attachTags');
        Route::post('item-item-link', [ItemItemLinkController::class, 'store'])->name('item-item-link.store');
        Route::post('item-item-link-translation', [ItemItemLinkTranslationController::class, 'store'])->name('item-item-link-translation.store');
        Route::post('project', [ProjectController::class, 'store'])->name('project.store');
        Route::post('project-translation', [ProjectTranslationController::class, 'store'])->name('project-translation.store');
        Route::post('image-upload', [ImageUploadController::class, 'store'])->name('image-upload.store');
        Route::post('item-translation', [ItemTranslationController::class, 'store'])->name('item-translation.store');
        Route::post('collection-translation', [CollectionTranslationController::class, 'store'])->name('collection-translation.store');
        Route::post('collection', [CollectionController::class, 'store'])->name('collection.store');
        Route::post('collection/{collection}/attach-item', [CollectionController::class, 'attachItem'])->name('collection.attachItem');
        Route::post('collection/{collection}/attach-items', [CollectionController::class, 'attachItems'])->name('collection.attachItems');
        Route::post('collection/{collection}/images', [CollectionImageController::class, 'store'])->name('collection.images.store');
        Route::post('collection/{collection}/attach-image', [CollectionImageController::class, 'attachFromAvailable'])->name('collection.attachImage');
        Route::post('publication', [PublicationController::class, 'store'])->name('publication.store');
        Route::post('publication-translation', [PublicationTranslationController::class, 'store'])->name('publication-translation.store');
        Route::post('publication-edition-translation', [PublicationEditionTranslationController::class, 'store'])->name('publication-edition-translation.store');
        Route::post('visit-information', [VisitInformationController::class, 'store'])->name('visit-information.store');
        Route::post('partner-contact', [PartnerContactController::class, 'store'])->name('partner-contact.store');
        Route::post('publication/{publication}/images', [PublicationImageController::class, 'store'])->name('publication.images.store');
        Route::post('publication/{publication}/attach-image', [PublicationImageController::class, 'attachFromAvailable'])->name('publication.attachImage');
    });

    // UPDATE operations: update
    Route::middleware(['scopes:'.OAuthScope::API_WRITE->value, AuthorizeApiRequest::class.':update'])->group(function () {
        Route::patch('context/{context}/default', [ContextController::class, 'setDefault'])->name('context.setDefault');
        Route::delete('context/default', [ContextController::class, 'clearDefault'])->name('context.clearDefault');
        Route::patch('context/{context}', [ContextController::class, 'update'])->name('context.update');
        Route::put('context/{context}', [ContextController::class, 'update'])->name('context.update.put');

        Route::patch('language/{language}/default', [LanguageController::class, 'setDefault'])->name('language.setDefault');
        Route::delete('language/default', [LanguageController::class, 'clearDefault'])->name('language.clearDefault');
        Route::patch('language/{language}', [LanguageController::class, 'update'])->name('language.update');
        Route::put('language/{language}', [LanguageController::class, 'update'])->name('language.update.put');

        Route::patch('language-translation/{languageTranslation}', [LanguageTranslationController::class, 'update'])->name('language-translation.update');
        Route::put('language-translation/{languageTranslation}', [LanguageTranslationController::class, 'update'])->name('language-translation.update.put');

        Route::patch('glossary/{glossary}', [GlossaryController::class, 'update'])->name('glossary.update');
        Route::put('glossary/{glossary}', [GlossaryController::class, 'update'])->name('glossary.update.put');

        Route::patch('glossary-translation/{glossaryTranslation}', [GlossaryTranslationController::class, 'update'])->name('glossary-translation.update');
        Route::put('glossary-translation/{glossaryTranslation}', [GlossaryTranslationController::class, 'update'])->name('glossary-translation.update.put');

        Route::patch('glossary-spelling/{glossarySpelling}', [GlossarySpellingController::class, 'update'])->name('glossary-spelling.update');
        Route::put('glossary-spelling/{glossarySpelling}', [GlossarySpellingController::class, 'update'])->name('glossary-spelling.update.put');

        Route::patch('project/{project}', [ProjectController::class, 'update'])->name('project.update');
        Route::put('project/{project}', [ProjectController::class, 'update'])->name('project.update.put');
        Route::patch('project-translation/{projectTranslation}', [ProjectTranslationController::class, 'update'])->name('project-translation.update');
        Route::put('project-translation/{projectTranslation}', [ProjectTranslationController::class, 'update'])->name('project-translation.update.put');

        Route::patch('country/{country}', [CountryController::class, 'update'])->name('country.update');
        Route::put('country/{country}', [CountryController::class, 'update'])->name('country.update.put');

        Route::patch('country-translation/{countryTranslation}', [CountryTranslationController::class, 'update'])->name('country-translation.update');
        Route::put('country-translation/{countryTranslation}', [CountryTranslationController::class, 'update'])->name('country-translation.update.put');

        Route::patch('tag/{tag}', [TagController::class, 'update'])->name('tag.update');
        Route::put('tag/{tag}', [TagController::class, 'update'])->name('tag.update.put');

        Route::patch('artist/{artist}', [ArtistController::class, 'update'])->name('artist.update');
        Route::put('artist/{artist}', [ArtistController::class, 'update'])->name('artist.update.put');
        Route::patch('dynasty/{dynasty}', [DynastyController::class, 'update'])->name('dynasty.update');
        Route::put('dynasty/{dynasty}', [DynastyController::class, 'update'])->name('dynasty.update.put');

        Route::patch('dynasty-translation/{dynastyTranslation}', [DynastyTranslationController::class, 'update'])->name('dynasty-translation.update');
        Route::put('dynasty-translation/{dynastyTranslation}', [DynastyTranslationController::class, 'update'])->name('dynasty-translation.update.put');

        Route::patch('author/{author}', [AuthorController::class, 'update'])->name('author.update');
        Route::put('author/{author}', [AuthorController::class, 'update'])->name('author.update.put');

        Route::patch('author-translation/{authorTranslation}', [AuthorTranslationController::class, 'update'])->name('author-translation.update');
        Route::put('author-translation/{authorTranslation}', [AuthorTranslationController::class, 'update'])->name('author-translation.update.put');

        Route::patch('timeline/{timeline}', [TimelineController::class, 'update'])->name('timeline.update');
        Route::put('timeline/{timeline}', [TimelineController::class, 'update'])->name('timeline.update.put');
        Route::patch('timeline-translation/{timelineTranslation}', [TimelineTranslationController::class, 'update'])->name('timeline-translation.update');
        Route::put('timeline-translation/{timelineTranslation}', [TimelineTranslationController::class, 'update'])->name('timeline-translation.update.put');

        Route::patch('timeline-event/{timelineEvent}', [TimelineEventController::class, 'update'])->name('timeline-event.update');
        Route::put('timeline-event/{timelineEvent}', [TimelineEventController::class, 'update'])->name('timeline-event.update.put');

        Route::patch('timeline-event-translation/{timelineEventTranslation}', [TimelineEventTranslationController::class, 'update'])->name('timeline-event-translation.update');
        Route::put('timeline-event-translation/{timelineEventTranslation}', [TimelineEventTranslationController::class, 'update'])->name('timeline-event-translation.update.put');

        Route::patch('timeline-event-image/{timelineEventImage}', [TimelineEventImageController::class, 'update'])->name('timeline-event-image.update');
        Route::put('timeline-event-image/{timelineEventImage}', [TimelineEventImageController::class, 'update'])->name('timeline-event-image.update.put');
        Route::patch('timeline-event-image/{timelineEventImage}/move-up', [TimelineEventImageController::class, 'moveUp'])->name('timeline-event-image.moveUp');
        Route::patch('timeline-event-image/{timelineEventImage}/move-down', [TimelineEventImageController::class, 'moveDown'])->name('timeline-event-image.moveDown');

        Route::patch('partner/{partner}', [PartnerController::class, 'update'])->name('partner.update');
        Route::put('partner/{partner}', [PartnerController::class, 'update'])->name('partner.update.put');

        Route::patch('partner-translation/{partnerTranslation}', [PartnerTranslationController::class, 'update'])->name('partner-translation.update');
        Route::put('partner-translation/{partnerTranslation}', [PartnerTranslationController::class, 'update'])->name('partner-translation.update.put');

        Route::patch('partner-image/{partnerImage}', [PartnerImageController::class, 'update'])->name('partner-image.update');
        Route::put('partner-image/{partnerImage}', [PartnerImageController::class, 'update'])->name('partner-image.update.put');
        Route::patch('partner-image/{partnerImage}/move-up', [PartnerImageController::class, 'moveUp'])->name('partner-image.moveUp');
        Route::patch('partner-image/{partnerImage}/move-down', [PartnerImageController::class, 'moveDown'])->name('partner-image.moveDown');
        Route::patch('partner-image/{partnerImage}/tighten-ordering', [PartnerImageController::class, 'tightenOrdering'])->name('partner-image.tightenOrdering');

        Route::patch('partner-logo/{partnerLogo}', [PartnerLogoController::class, 'update'])->name('partner-logo.update');
        Route::put('partner-logo/{partnerLogo}', [PartnerLogoController::class, 'update'])->name('partner-logo.update.put');
        Route::patch('partner-logo/{partnerLogo}/move-up', [PartnerLogoController::class, 'moveUp'])->name('partner-logo.moveUp');
        Route::patch('partner-logo/{partnerLogo}/move-down', [PartnerLogoController::class, 'moveDown'])->name('partner-logo.moveDown');
        Route::patch('partner-logo/{partnerLogo}/tighten-ordering', [PartnerLogoController::class, 'tightenOrdering'])->name('partner-logo.tightenOrdering');

        Route::patch('partner-translation-image/{partnerTranslationImage}', [PartnerTranslationImageController::class, 'update'])->name('partner-translation-image.update');
        Route::put('partner-translation-image/{partnerTranslationImage}', [PartnerTranslationImageController::class, 'update'])->name('partner-translation-image.update.put');
        Route::patch('partner-translation-image/{partnerTranslationImage}/move-up', [PartnerTranslationImageController::class, 'moveUp'])->name('partner-translation-image.moveUp');
        Route::patch('partner-translation-image/{partnerTranslationImage}/move-down', [PartnerTranslationImageController::class, 'moveDown'])->name('partner-translation-image.moveDown');
        Route::patch('partner-translation-image/{partnerTranslationImage}/tighten-ordering', [PartnerTranslationImageController::class, 'tightenOrdering'])->name('partner-translation-image.tightenOrdering');

        Route::patch('item/{item}/tags', [ItemController::class, 'updateTags'])->name('item.updateTags');
        Route::patch('item/{item}', [ItemController::class, 'update'])->name('item.update');
        Route::put('item/{item}', [ItemController::class, 'update'])->name('item.update.put');

        Route::patch('item-image/{itemImage}', [ItemImageController::class, 'update'])->name('item-image.update');
        Route::patch('image-translation/{imageTranslation}', [ImageTranslationController::class, 'update'])->name('image-translation.update');
        Route::put('image-translation/{imageTranslation}', [ImageTranslationController::class, 'update'])->name('image-translation.update.put');
        Route::patch('collection-item-translation/{collectionItemTranslation}', [CollectionItemTranslationController::class, 'update'])->name('collection-item-translation.update');
        Route::put('collection-item-translation/{collectionItemTranslation}', [CollectionItemTranslationController::class, 'update'])->name('collection-item-translation.update.put');
        Route::patch('collection-item-explore-monument/{collectionItemExploreMonument}', [CollectionItemExploreMonumentController::class, 'update'])->name('collection-item-explore-monument.update');
        Route::put('collection-item-explore-monument/{collectionItemExploreMonument}', [CollectionItemExploreMonumentController::class, 'update'])->name('collection-item-explore-monument.update.put');
        Route::put('item-image/{itemImage}', [ItemImageController::class, 'update'])->name('item-image.update.put');
        Route::patch('item-image/{itemImage}/move-up', [ItemImageController::class, 'moveUp'])->name('item-image.moveUp');
        Route::patch('item-image/{itemImage}/move-down', [ItemImageController::class, 'moveDown'])->name('item-image.moveDown');
        Route::patch('item-image/{itemImage}/tighten-ordering', [ItemImageController::class, 'tightenOrdering'])->name('item-image.tightenOrdering');

        Route::patch('link/{link}', [LinkController::class, 'update'])->name('link.update');
        Route::put('link/{link}', [LinkController::class, 'update'])->name('link.update.put');
        Route::patch('link/{link}/move-up', [LinkController::class, 'moveUp'])->name('link.moveUp');
        Route::patch('link/{link}/move-down', [LinkController::class, 'moveDown'])->name('link.moveDown');

        Route::patch('item-document/{itemDocument}', [ItemDocumentController::class, 'update'])->name('item-document.update');
        Route::put('item-document/{itemDocument}', [ItemDocumentController::class, 'update'])->name('item-document.update.put');
        Route::patch('item-document/{itemDocument}/move-up', [ItemDocumentController::class, 'moveUp'])->name('item-document.moveUp');
        Route::patch('item-document/{itemDocument}/move-down', [ItemDocumentController::class, 'moveDown'])->name('item-document.moveDown');

        Route::patch('item-item-link/{itemItemLink}', [ItemItemLinkController::class, 'update'])->name('item-item-link.update');
        Route::put('item-item-link/{itemItemLink}', [ItemItemLinkController::class, 'update'])->name('item-item-link.update.put');

        Route::patch('item-item-link-translation/{itemItemLinkTranslation}', [ItemItemLinkTranslationController::class, 'update'])->name('item-item-link-translation.update');
        Route::put('item-item-link-translation/{itemItemLinkTranslation}', [ItemItemLinkTranslationController::class, 'update'])->name('item-item-link-translation.update.put');

        Route::patch('collection-image/{collectionImage}', [CollectionImageController::class, 'update'])->name('collection-image.update');
        Route::put('collection-image/{collectionImage}', [CollectionImageController::class, 'update'])->name('collection-image.update.put');
        Route::patch('collection-image/{collectionImage}/move-up', [CollectionImageController::class, 'moveUp'])->name('collection-image.moveUp');
        Route::patch('collection-image/{collectionImage}/move-down', [CollectionImageController::class, 'moveDown'])->name('collection-image.moveDown');
        Route::patch('collection-image/{collectionImage}/tighten-ordering', [CollectionImageController::class, 'tightenOrdering'])->name('collection-image.tightenOrdering');

        Route::patch('contributor/{contributor}', [ContributorController::class, 'update'])->name('contributor.update');
        Route::put('contributor/{contributor}', [ContributorController::class, 'update'])->name('contributor.update.put');

        Route::patch('contributor-translation/{contributorTranslation}', [ContributorTranslationController::class, 'update'])->name('contributor-translation.update');
        Route::put('contributor-translation/{contributorTranslation}', [ContributorTranslationController::class, 'update'])->name('contributor-translation.update.put');

        Route::patch('contributor-image/{contributorImage}', [ContributorImageController::class, 'update'])->name('contributor-image.update');
        Route::put('contributor-image/{contributorImage}', [ContributorImageController::class, 'update'])->name('contributor-image.update.put');
        Route::patch('contributor-image/{contributorImage}/move-up', [ContributorImageController::class, 'moveUp'])->name('contributor-image.moveUp');
        Route::patch('contributor-image/{contributorImage}/move-down', [ContributorImageController::class, 'moveDown'])->name('contributor-image.moveDown');
        Route::patch('contributor-image/{contributorImage}/tighten-ordering', [ContributorImageController::class, 'tightenOrdering'])->name('contributor-image.tightenOrdering');

        Route::patch('item-translation/{item_translation}', [ItemTranslationController::class, 'update'])->name('item-translation.update');
        Route::put('item-translation/{item_translation}', [ItemTranslationController::class, 'update'])->name('item-translation.update.put');

        Route::patch('collection-translation/{collection_translation}', [CollectionTranslationController::class, 'update'])->name('collection-translation.update');
        Route::put('collection-translation/{collection_translation}', [CollectionTranslationController::class, 'update'])->name('collection-translation.update.put');

        Route::patch('collection/{collection}', [CollectionController::class, 'update'])->name('collection.update');
        Route::put('collection/{collection}', [CollectionController::class, 'update'])->name('collection.update.put');

        Route::patch('publication/{publication}', [PublicationController::class, 'update'])->name('publication.update');
        Route::put('publication/{publication}', [PublicationController::class, 'update'])->name('publication.update.put');

        // The publication's links: changes to the publication, so update-data
        Route::post('publication/{publication}/attach-collection', [PublicationController::class, 'attachCollection'])->name('publication.attachCollection');
        Route::delete('publication/{publication}/detach-collection', [PublicationController::class, 'detachCollection'])->name('publication.detachCollection');
        Route::post('publication/{publication}/attach-item', [PublicationController::class, 'attachItem'])->name('publication.attachItem');
        Route::delete('publication/{publication}/detach-item', [PublicationController::class, 'detachItem'])->name('publication.detachItem');
        Route::post('publication/{publication}/attach-tag', [PublicationController::class, 'attachTag'])->name('publication.attachTag');
        Route::post('publication/{publication}/attach-tags', [PublicationController::class, 'attachTags'])->name('publication.attachTags');
        Route::delete('publication/{publication}/detach-tag', [PublicationController::class, 'detachTag'])->name('publication.detachTag');
        Route::delete('publication/{publication}/detach-tags', [PublicationController::class, 'detachTags'])->name('publication.detachTags');

        Route::patch('publication-translation/{publicationTranslation}', [PublicationTranslationController::class, 'update'])->name('publication-translation.update');
        Route::put('publication-translation/{publicationTranslation}', [PublicationTranslationController::class, 'update'])->name('publication-translation.update.put');
        Route::patch('publication-edition-translation/{publicationEditionTranslation}', [PublicationEditionTranslationController::class, 'update'])->name('publication-edition-translation.update');
        Route::put('publication-edition-translation/{publicationEditionTranslation}', [PublicationEditionTranslationController::class, 'update'])->name('publication-edition-translation.update.put');
        Route::patch('visit-information/{visitInformation}', [VisitInformationController::class, 'update'])->name('visit-information.update');
        Route::put('visit-information/{visitInformation}', [VisitInformationController::class, 'update'])->name('visit-information.update.put');
        Route::patch('partner-contact/{partnerContact}', [PartnerContactController::class, 'update'])->name('partner-contact.update');
        Route::put('partner-contact/{partnerContact}', [PartnerContactController::class, 'update'])->name('partner-contact.update.put');

        // Editions have no policy of their own: every mutation is an update of the publication
        Route::post('publication-edition', [PublicationEditionController::class, 'store'])->name('publication-edition.store');
        Route::patch('publication-edition/{publicationEdition}', [PublicationEditionController::class, 'update'])->name('publication-edition.update');
        Route::put('publication-edition/{publicationEdition}', [PublicationEditionController::class, 'update'])->name('publication-edition.update.put');
        Route::delete('publication-edition/{publicationEdition}', [PublicationEditionController::class, 'destroy'])->name('publication-edition.destroy');

        Route::patch('publication-image/{publicationImage}', [PublicationImageController::class, 'update'])->name('publication-image.update');
        Route::put('publication-image/{publicationImage}', [PublicationImageController::class, 'update'])->name('publication-image.update.put');
        Route::patch('publication-image/{publicationImage}/move-up', [PublicationImageController::class, 'moveUp'])->name('publication-image.moveUp');
        Route::patch('publication-image/{publicationImage}/move-down', [PublicationImageController::class, 'moveDown'])->name('publication-image.moveDown');
        Route::patch('publication-image/{publicationImage}/tighten-ordering', [PublicationImageController::class, 'tightenOrdering'])->name('publication-image.tightenOrdering');

        // Documents have no permission of their own: every change is an update of the publication
        Route::post('publication/{publication}/documents', [PublicationDocumentController::class, 'store'])->name('publication.documents.store');
        Route::patch('publication-document/{publicationDocument}', [PublicationDocumentController::class, 'update'])->name('publication-document.update');
        Route::put('publication-document/{publicationDocument}', [PublicationDocumentController::class, 'update'])->name('publication-document.update.put');
        Route::delete('publication-document/{publicationDocument}', [PublicationDocumentController::class, 'destroy'])->name('publication-document.destroy');
    });

    // DELETE operations: delete (a detach: update)
    Route::middleware(['scopes:'.OAuthScope::API_WRITE->value, AuthorizeApiRequest::class.':delete'])->group(function () {
        Route::delete('context/{context}', [ContextController::class, 'destroy'])->name('context.destroy');
        Route::delete('language/{language}', [LanguageController::class, 'destroy'])->name('language.destroy');
        Route::delete('language-translation/{languageTranslation}', [LanguageTranslationController::class, 'destroy'])->name('language-translation.destroy');
        Route::delete('glossary/{glossary}', [GlossaryController::class, 'destroy'])->name('glossary.destroy');
        Route::delete('glossary/{glossary}/detach-synonym', [GlossaryController::class, 'detachSynonym'])->name('glossary.detachSynonym');
        Route::delete('glossary-translation/{glossaryTranslation}', [GlossaryTranslationController::class, 'destroy'])->name('glossary-translation.destroy');
        Route::delete('glossary-spelling/{glossarySpelling}', [GlossarySpellingController::class, 'destroy'])->name('glossary-spelling.destroy');
        Route::delete('country/{country}', [CountryController::class, 'destroy'])->name('country.destroy');
        Route::delete('country-translation/{countryTranslation}', [CountryTranslationController::class, 'destroy'])->name('country-translation.destroy');
        Route::delete('tag/{tag}', [TagController::class, 'destroy'])->name('tag.destroy');
        Route::delete('artist/{artist}', [ArtistController::class, 'destroy'])->name('artist.destroy');
        Route::delete('dynasty/{dynasty}', [DynastyController::class, 'destroy'])->name('dynasty.destroy');
        Route::delete('dynasty-translation/{dynastyTranslation}', [DynastyTranslationController::class, 'destroy'])->name('dynasty-translation.destroy');
        Route::delete('author/{author}', [AuthorController::class, 'destroy'])->name('author.destroy');
        Route::delete('author-translation/{authorTranslation}', [AuthorTranslationController::class, 'destroy'])->name('author-translation.destroy');
        Route::delete('timeline/{timeline}', [TimelineController::class, 'destroy'])->name('timeline.destroy');
        Route::delete('timeline-translation/{timelineTranslation}', [TimelineTranslationController::class, 'destroy'])->name('timeline-translation.destroy');
        Route::delete('timeline-event/{timelineEvent}', [TimelineEventController::class, 'destroy'])->name('timeline-event.destroy');
        Route::delete('timeline-event-translation/{timelineEventTranslation}', [TimelineEventTranslationController::class, 'destroy'])->name('timeline-event-translation.destroy');
        Route::delete('timeline-event-image/{timelineEventImage}', [TimelineEventImageController::class, 'destroy'])->name('timeline-event-image.destroy');
        Route::delete('partner/{partner}', [PartnerController::class, 'destroy'])->name('partner.destroy');
        Route::delete('partner-translation/{partnerTranslation}', [PartnerTranslationController::class, 'destroy'])->name('partner-translation.destroy');
        Route::delete('partner-image/{partnerImage}', [PartnerImageController::class, 'destroy'])->name('partner-image.destroy');
        Route::post('partner-image/{partnerImage}/detach', [PartnerImageController::class, 'detachToAvailable'])->name('partner-image.detach');
        Route::delete('partner-logo/{partnerLogo}', [PartnerLogoController::class, 'destroy'])->name('partner-logo.destroy');
        Route::delete('partner-translation-image/{partnerTranslationImage}', [PartnerTranslationImageController::class, 'destroy'])->name('partner-translation-image.destroy');
        Route::post('partner-translation-image/{partnerTranslationImage}/detach', [PartnerTranslationImageController::class, 'detachToAvailable'])->name('partner-translation-image.detach');
        Route::delete('item/{item}', [ItemController::class, 'destroy'])->name('item.destroy');
        Route::delete('item/{item}/detach-tag', [ItemController::class, 'detachTag'])->name('item.detachTag');
        Route::delete('item/{item}/detach-tags', [ItemController::class, 'detachTags'])->name('item.detachTags');
        Route::delete('item-image/{itemImage}', [ItemImageController::class, 'destroy'])->name('item-image.destroy');
        Route::delete('image-translation/{imageTranslation}', [ImageTranslationController::class, 'destroy'])->name('image-translation.destroy');
        Route::delete('collection-item-translation/{collectionItemTranslation}', [CollectionItemTranslationController::class, 'destroy'])->name('collection-item-translation.destroy');
        Route::delete('collection-item-explore-monument/{collectionItemExploreMonument}', [CollectionItemExploreMonumentController::class, 'destroy'])->name('collection-item-explore-monument.destroy');
        Route::post('item-image/{itemImage}/detach', [ItemImageController::class, 'detachToAvailable'])->name('item-image.detach');
        Route::delete('link/{link}', [LinkController::class, 'destroy'])->name('link.destroy');
        Route::delete('item-document/{itemDocument}', [ItemDocumentController::class, 'destroy'])->name('item-document.destroy');
        Route::delete('item-item-link/{itemItemLink}', [ItemItemLinkController::class, 'destroy'])->name('item-item-link.destroy');
        Route::delete('item-item-link-translation/{itemItemLinkTranslation}', [ItemItemLinkTranslationController::class, 'destroy'])->name('item-item-link-translation.destroy');
        Route::delete('collection-image/{collectionImage}', [CollectionImageController::class, 'destroy'])->name('collection-image.destroy');
        Route::post('collection-image/{collectionImage}/detach', [CollectionImageController::class, 'detachToAvailable'])->name('collection-image.detach');
        Route::delete('project/{project}', [ProjectController::class, 'destroy'])->name('project.destroy');
        Route::delete('project-translation/{projectTranslation}', [ProjectTranslationController::class, 'destroy'])->name('project-translation.destroy');
        Route::delete('image-upload/{image_upload}', [ImageUploadController::class, 'destroy'])->name('image-upload.destroy');
        Route::delete('available-image/{available_image}', [AvailableImageController::class, 'destroy'])->name('available-image.destroy');
        Route::patch('available-image/{available_image}', [AvailableImageController::class, 'update'])->name('available-image.update');
        Route::put('available-image/{available_image}', [AvailableImageController::class, 'update'])->name('available-image.update.put');
        Route::delete('item-translation/{item_translation}', [ItemTranslationController::class, 'destroy'])->name('item-translation.destroy');
        Route::delete('collection-translation/{collection_translation}', [CollectionTranslationController::class, 'destroy'])->name('collection-translation.destroy');
        Route::delete('collection/{collection}', [CollectionController::class, 'destroy'])->name('collection.destroy');
        Route::delete('collection/{collection}/detach-item', [CollectionController::class, 'detachItem'])->name('collection.detachItem');
        Route::delete('collection/{collection}/detach-items', [CollectionController::class, 'detachItems'])->name('collection.detachItems');
        Route::delete('contributor/{contributor}', [ContributorController::class, 'destroy'])->name('contributor.destroy');
        Route::delete('contributor-translation/{contributorTranslation}', [ContributorTranslationController::class, 'destroy'])->name('contributor-translation.destroy');
        Route::delete('contributor-image/{contributorImage}', [ContributorImageController::class, 'destroy'])->name('contributor-image.destroy');
        Route::post('contributor-image/{contributorImage}/detach', [ContributorImageController::class, 'detachToAvailable'])->name('contributor-image.detach');
        Route::delete('publication/{publication}', [PublicationController::class, 'destroy'])->name('publication.destroy');
        Route::delete('publication-translation/{publicationTranslation}', [PublicationTranslationController::class, 'destroy'])->name('publication-translation.destroy');
        Route::delete('publication-edition-translation/{publicationEditionTranslation}', [PublicationEditionTranslationController::class, 'destroy'])->name('publication-edition-translation.destroy');
        Route::delete('visit-information/{visitInformation}', [VisitInformationController::class, 'destroy'])->name('visit-information.destroy');
        Route::delete('partner-contact/{partnerContact}', [PartnerContactController::class, 'destroy'])->name('partner-contact.destroy');
        Route::delete('publication-image/{publicationImage}', [PublicationImageController::class, 'destroy'])->name('publication-image.destroy');
        Route::post('publication-image/{publicationImage}/detach', [PublicationImageController::class, 'detachToAvailable'])->name('publication-image.detach');
    });
});

// Markdown conversion routes - utility endpoints (no auth required)
// These are stateless utility functions that don't access user data
Route::prefix('markdown')->group(function () {
    Route::post('to-html', [MarkdownController::class, 'markdownToHtml'])
        ->name('markdown.toHtml');

    Route::post('from-html', [MarkdownController::class, 'htmlToMarkdown'])
        ->name('markdown.fromHtml');

    Route::post('validate', [MarkdownController::class, 'validateMarkdown'])
        ->name('markdown.validate');

    Route::post('preview', [MarkdownController::class, 'previewMarkdown'])
        ->name('markdown.preview');

    Route::post('is-markdown', [MarkdownController::class, 'isMarkdown'])
        ->name('markdown.isMarkdown');

    Route::get('allowed-elements', [MarkdownController::class, 'getAllowedElements'])
        ->name('markdown.allowedElements');
});
