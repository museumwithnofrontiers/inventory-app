This document defines how Claude must interact with this repository.
It is a behavioral contract for all AI assistance.

Follow these rules strictly when generating code, explanations, refactors, or reviews.

## Repository Identity & Scope

This monorepo contains the backend and frontend for the Museum With No Frontiers — Inventory Management System.

### Components (in-scope):
- Laravel 13 backend + API
- Filament 5 admin panel (/admin, on Livewire 4), the application's only UI
- Read-only inventory MCP server (app/Mcp/, routes/ai.php): see docs/mcp.md
- Global search service (scripts/search/) and its exporter (scripts/exporters/search/): see docs/adr/005-global-search.md and docs/adr/008-search-data-on-the-server.md
- Data importer scripts (scripts/importer/)
- Documentation site (docs/, Jekyll)

If unsure whether something is in-scope you must ask the question to the user.

## Filament‑Only Architecture (Critical)

The Filament admin panel under /admin is the application's ONLY UI, and `/` redirects to it. Entry requires the `access-admin-panel` permission (see the Authorization Model).

You must:
1. Always use Filament patterns: Resources, Schemas (forms and infolists), Relation Managers, Pages, Tables, Actions
2. Never add a UI outside the panel: no Blade pages, Livewire components or routes of their own for back-office features
3. Build authentication pages (login, MFA, password reset, registration, e-mail verification) as Filament pages under `app/Filament/Auth/`. They call Laravel Fortify's actions directly; Fortify serves no route (`Fortify::ignoreRoutes()`), and none may be added. See docs/adr/003-filament-only-admin.md

## Authorization Model

The policies (App\Policies\*) are the only authorization mechanism, on the panel, the REST API and the MCP server alike.

1. Roles: four, defined in `App\Enums\Role` and nowhere else; `RoleSync` keeps the database on it (seeders, migrations, `permissions:sync`, every deploy). A user holds exactly one role or none (a unique index enforces it); permissions are never given to a user directly.
   1. Visitor: reads everything (`view data`), changes nothing.
   2. Manager of Data: reads and changes all data, reference data included (`view data`, `create data`, `update data`, `delete data`).
   3. Manager of Users: break-glass, accounts and their role only (`manage users`), no data.
   4. Superadmin: one user; a Manager of Users who also manages the other user managers (`manage user managers`). It moves only with `php artisan user:superadmin`.
2. Tier 1 — Entry: an active account (verified, approved, not suspended: `User::isActive()`) with `access-admin-panel` for `/admin`, `access-mcp` for the MCP server (every role holds both). The API and the MCP server check the account state too (`EnsureAccountIsActive`).
3. Tier 2 — Navigation & resource visibility: `getViewAnyAuthorizationResponse()` returns `Gate::inspect('viewAny', static::getModel())`; `shouldRegisterNavigation()` returns `canViewAny()`. Filament reads the `get*AuthorizationResponse()` methods, so never override a `can*()` method on a resource or relation manager (a test enforces it). Never `hasPermissionTo` in a resource.
4. Tier 3 — Records and actions: the model's policy. Every data model has one (`App\Policies\DataPolicy`); a missing policy denies, in Filament too. A custom action carries `->visible()` and `->authorize()` from its policy. The API asks the policies on every data route (`AuthorizeApiRequest`).
5. Accounts (`UserPolicy`): only the superadmin changes another user manager; nobody changes the superadmin in the panel or their own role. Sensitive changes ask for the actor's password (`ConfirmPassword`). The API never edits users, roles or permissions; it only reads the signed-in user's own profile, role and permissions.
6. Every account change, and every `user:`, `permissions:`, `auth:` and `passport:` command, is written to the audit log (`AuditLog`), which user managers read and nobody edits. Suspending a user revokes their sessions and tokens.
7. Never bypass or duplicate authorization logic.

## Tokens: OAuth 2.1 only

- Laravel Passport is the only way to obtain a token. The only grant is authorization code with PKCE, S256, for every client (`App\Support\OAuth\AuthorizationCodeClient` refuses the other grants). Every authorization goes through the panel's consent page, even for an app approved before (`App\Http\Controllers\OAuth\AuthorizationController`). Never add personal access tokens, client credentials or a password grant.
- Scopes (`App\Enums\OAuthScope`: `mcp:use`, `api:read`, `api:write`) limit a token; permissions and policies still apply to every request.
- Users sign in and approve apps on panel pages (the Filament login with MFA, `AuthorizeApplicationPage`); never a Blade auth view.
- The REST API is off unless `API_ENABLED` is set (`EnsureApiEnabled` answers 404).

## Inventory MCP Server (read-only)

- Every tool only reads: it carries `#[IsReadOnly]` and is listed in `InventoryServer::TOOLS` (a test enforces both). Never add a tool that creates, changes or deletes data, and never attach, detach or upload images through it.
- Tools act as the signed-in user (OAuth over HTTP, `MCP_LOCAL_USER` over Artisan) and authorize through the existing policies and permissions.
- Images: only burned renditions through `PublicRenditions`, never originals.
   
## Global Search (Meilisearch, ADR 005, ADR 008)

- Meilisearch never reads the database. The only feed is the search export: `deploy-search-ovh.yml` runs `scripts/search/run-export.sh` on the inventory server, which runs the search exporter as `deploy` with the read-only MySQL account `search_export` into `/opt/search/exports/<export id>/`. The export is not published to npm.
- The loader loads only a checked export: schema `mwnf.search/3`, every shard's SHA-256, the count, the 5% shrink limit (`--allow-shrink`), the probes and the card check. A failed check leaves the live index as it is.
- Only `sites.json`, `manifest.json` and `filters/` leave the server, through the pull requests the workflow opens in `search` and `my-collection` with the GitHub App's token. The server holds no GitHub credential; the documents stay on it.
- Only the loader (scripts/search/loader.mjs) writes to Meilisearch, with its restricted key. The master key never leaves the host.
- Only `POST /indexes/items/search` and `GET /health` are public, through the edge (scripts/search/edge/), which adds the search key itself. No inventory route serves search.
- The search site takes site slugs from `sites.json`, never addresses.
- Items no site shows are left out of the export.

## Image Upload Pipeline (Extremely Strict)

This is a security boundary.
Never propose shortcuts or alternative flows.

**Three disks:**
1. Uploads: `localstorage.uploads.images` (private `local` disk, `image_uploads/`). Transient.
2. Originals: `localstorage.available.images` (private `image-originals` disk, `images/`). The pristine file of every AvailableImage and every attached image. Never web-reachable.
3. Pictures: `localstorage.pictures` (`public` disk, `pictures/`). Only a cache of burned renditions, written only by `App\Support\Images\PublicRenditions`.

**Canonical pipeline (must always be followed)**:
1. User uploads → ImageUpload (private uploads disk)
2. ImageUploadEvent
3. ImageUploadListener → validates, resizes, creates AvailableImage, deletes ImageUpload, dispatches AvailableImageEvent
4. AvailableImageListener → moves the file from the uploads disk to the private originals disk
5. Entities attach images with `attachFromAvailableImage()` and detach them with `detachToAvailableImage()`. Both exist on every `*Image` model: ItemImage, CollectionImage, PartnerImage, PartnerTranslationImage, ContributorImage, TimelineEventImage and PublicationImage, and on PartnerLogo (DetachableImage).
   - Both are row swaps: the id, path, copyright, photographer and credit carry over, and the original never moves.
   - Detaching also removes the burned rendition from the pictures cache.
6. Deleting an attached image removes its original and its burned rendition (DeletesImageFilesOnDelete).
   - A row removed by a database cascade skips that hook.
   - `images:cleanup-originals` sweeps the originals this leaves behind, and `images:cleanup-pictures` sweeps the cache.

**Serving:**
- **Stable public URL:** `/pub/{filename}` serves every attached image. The npm data packages bake it in, so it never changes.
- **Burning:** the copyright is burned in on demand (ImageBurner) and the rendition is cached.
  - The ETag carries the resolved copyright and `ImageBurner::VERSION`. Bump VERSION whenever the burn output changes.
  - Responses send `Cache-Control: public, no-cache`.
- **API:** the view and download endpoints of the `*Image` models serve the same burned rendition (BurnedImageResponse).
- **Originals:** the admin panel (Filament) view and download serve the original (InlineImageResponse/DownloadImageResponse), as do the AvailableImage and PartnerLogo endpoints.
- **PartnerLogo:** served at `/pub` but never burned. It doesn't implement BurnsCopyright, so `/pub` streams its original.
- **Copyright resolution:** image → owning Project → "© Museum With No Frontiers" (HasCopyright/ResolvesCopyright).
- **Picture credit:** `credit` holds the picture's own text where it is not the burned one (ISL and IAM pictures burn their project's line). It is metadata: never burned, never part of the ETag (ADR 006 Decision 3 (b)).

**Hard prohibitions:**
- Never write to the public disk outside the burn pipeline (only PublicRenditions writes the pictures cache)
- Never store an original on the public disk
- Never serve an attached `*Image` publicly other than through PublicRenditions
- Never create AvailableImage manually
- Never use FileUpload->disk('public') in Filament
- Never treat *Image models as pivot tables
- Never reimplement attach/detach logic

**Testing rules:**
- Fake all three disks:
  - `Storage::fake('local')` for uploads;
  - the originals disk (`localstorage.available.images.disk`), which the base TestCase already fakes for every test;
  - `Storage::fake('public')` for pictures.
- tests/bootstrap.php and phpunit.xml pin the image disk variables, so a developer's environment can't change the disks tests use
- Dispatch real events

## Document Pipeline

PDFs follow their own pipeline (ADR 004, docs/adr/004-public-publication-documents.md).
- Uploads: `localstorage.uploads.documents` (private `local` disk, `document_uploads/`). A `DocumentUpload` belongs to exactly one item or one publication; `DocumentUploadListener` validates it on the queue.
- Originals: `localstorage.documents` (private `document-originals` disk, `documents/`). Never web-reachable.
- Serving: an `ItemDocument` is never served publicly. `/doc/{uuid}.pdf` serves `PublicationDocument` files only, streamed unstamped.
- Never write a document to the public disk.

## Attached Image Contract & Registry

Any model storing an attached image must:
1. Extend Eloquent Model and implement StreamableImageFile, with correct:
   1. imageDisk() and imageStoragePath(): the private original
   2. imageMimeType()
   3. imageDownloadFilename()
2. Implement HasCopyright (use ResolvesCopyright). Also implement BurnsCopyright if its public rendition carries the copyright: every `*Image` model does, PartnerLogo doesn't.
3. Use the DeletesImageFilesOnDelete trait
4. Be added to AttachedImageRegistry. `AttachedImageRegistry::validate()` fails fast on a member missing any of 1 to 3.
5. Have tests covering:
   1. Contract compliance
   2. Registry completeness

Never hardcode lists of image models — always use the registry.

## Inventory Principles (Critical)

Before you propose a model, panel, importer, exporter or website change, read docs/understanding/inventory-principles.md, then docs/understanding/core-model.md and docs/adr/006-what-goes-in-extra.md, and follow them. In short, each part has one job:
- **The Inventory holds curatorial content, for every product.** It holds no site's or family's settings or business rules: those belong to the site (its instance file or repository), even when the panel then can't edit them. A concern most sites share may reach the model, using its existing structures first (the collection tree, translations, tags, contributors, partners in a collection, item links, picture items). Special products (the Galleries hub, the global search) never drive a model or panel change.
- **The importer is a development tool** that fits legacy content into the model. It puts each value where it fits best, never stores unrelated data in a field, keeps text as written, and keeps only true one-offs in `extra`. Legacy data that is not rare and has no home calls for an assessment of a new field or model for the whole Inventory.
- **An exporter serves one product or family.** It reshapes the content to what that product needs (a package is not a copy of the model), reads no legacy key or legacy setting, leaves drafts out, and never invents content: no text filled from another language or another record.
- **A website defines its own needs** and reads only its data package. It knows neither the Inventory's structure and rules nor legacy's. A missing translation falls back at runtime, for the whole record. Interface labels come from legacy where legacy had them, in the languages legacy offered.
- `backward_compatibility` stays in records and packages for comparison with legacy; no exporter, viewer or website logic reads it.
- "Keep the legacy behaviour for now" is not a design option: the goal is websites that run on the Inventory alone.

## Model: what goes in `extra` (ADR 006)

See docs/adr/006-what-goes-in-extra.md.
- Translation columns hold the display text as written. Links hold the structure next to it. One never replaces the other, and neither is derived from the other: never create a Dynasty, Artist or Tag link from a display text, and never rebuild a display line from links.
- The row's legacy key goes in `backward_compatibility` (one string), never in `extra`.
- Site configuration goes in the instance files (`scripts/exporters/instances/`) and the site repos, not the inventory.
- `extra` keeps only true one-offs. A key that more than one importer step writes, or that an exporter reads as content, gets a column, a link or a model, with its field in the panel.
- Never merge legacy fields, and never edit text on the way in.
- `inventory:extra-census` measures `extra`. `--expect docs/models/extra-census.json --strict` fails on a key above its ceiling, a moved key that reappears, or a key the file doesn't list.

## Code Rules

**Rules**
- No hardcoded secrets — use environment variables.
- Use Laravel abstractions (Storage, Config, etc.).
- Routes use singular nouns: /api/context, /api/language, /api/item
- Every new model must include: migration, factory, seeder, API resource, controller with Form Request validation, tests. Exception: `AuditLog` has no API resource or controller, because the API serves no account data (ADR 007).

**Models:**
- UUID primary keys for all models except: Language (ISO code), Country (ISO code), User (integer)

**Validation:**
- Always use Form Requests
- No raw SQL — Eloquent only
- Input sanitization at system boundaries only.


**API Controllers:**
- Use App\Http\Requests\Api\*
- Return *Resource
- Support includes & pagination via HasPaginationAndIncludes

## Development Environment

Development tools run inside **Docker**
- .docker/Dockerfile (the `dev` target) is the canonical environment
- No host-side PHP/Node tools

Documentation website tools run inside **Docker**
- .docker/Dockerfile.docs is the canonical environment
- No host-side python/ruby tools

## Git Workflow
You must:
- Never commit to main
- Use feature/* or fix/* branches
- Respect CI constraints (lint, tests, security)

## When Generating Code
You must:
- Always Follow Laravel & Filament best practices
- Always Respect all constraints in this document
- Always Ask for clarification if a change risks violating architecture
- Never Add a UI outside the Filament panel
- Never Bypass image pipeline
- Never Use or modify out-of-scope components unless explicitly asked
- Never Suggest raw SQL
- Never Break CI/CD assumptions
