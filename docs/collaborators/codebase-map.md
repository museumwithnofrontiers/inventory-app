---
layout: default
title: Codebase Map
parent: Collaborator Guide
nav_order: 1
---

# Codebase Map

Use this map to find the part of the repository that owns a task.

## Laravel application

| Path | Purpose |
|---|---|
| `app/Models/` | Eloquent models for the Inventory entities. |
| `app/Filament/` | The Filament 5 `/admin` panel: resources, relation managers, pages, widgets, and the authentication pages (`Auth/`). |
| `app/Providers/Filament/` | The panel provider (`AdminPanelProvider`), with the panel's own file routes. |
| `app/Policies/` | The authorization policies, used by the panel, the API and the MCP server. |
| `app/Enums/` | Roles, permissions, OAuth scopes and the content vocabularies (item types, collection types...). |
| `app/Http/Controllers/` | Management API controllers. Subdirectories hold the panel's file and e-mail verification controllers (`Filament/`), the OAuth consent page (`OAuth/`), the public picture URL `/pub` (`Pub/`) and the public publication documents `/doc` (`Doc/`). |
| `app/Http/Requests/Api/` | Form Requests validating the API. |
| `app/Http/Resources/` | API response resources. |
| `app/Mcp/` | The read-only inventory MCP server and its tools. |
| `app/Support/Images/` | The image pipeline's serving side: burning the copyright, the renditions cache, the attached image registry. |
| `app/Events/`, `app/Listeners/` | The image and document upload pipelines, glossary spelling sync and the audit log. |
| `app/Console/Commands/` | Artisan commands: cleanups, audits, documentation generators, user management. |
| `routes/` | `web.php`, `api.php`, `ai.php` (MCP), `pub.php` (`/pub`), `doc.php` (`/doc`), `console.php`. |
| `config/localstorage.php` | The disks and directories of uploads, originals, pictures and documents. |
| `database/migrations/` | Schema changes. Create new migrations instead of editing existing ones. |
| `database/factories/` | Test data factories. |
| `database/seeders/` | Reference and development seed data. |
| `tests/` | The test suites: `Unit/`, `Api/`, `Pub/`, `Filament/`, `Configuration/`, `Console/`, `Event/`, `Integration/`. |

## Tools and services under `scripts/`

| Path | Purpose |
|---|---|
| `scripts/importer/` | The Node.js (TypeScript) legacy data importer. |
| `scripts/import-tool/` | The Docker pipeline that runs the importer against a staging copy, then ships the result. |
| `scripts/exporters/` | One exporter per public website, writing its `@museumwnf/*-data` package. |
| `scripts/viewers/` | One static Vue viewer per public website, built from its data package. |
| `scripts/search/` | The global search: Meilisearch settings, its loader and its public edge. |
| `scripts/data-packages-mcp/` | Read-only MCP server over the published `@museumwnf/*-data` packages, for import-quality assessment. |
| `scripts/parity/` | Compares each new website with the legacy site it replaces, and gates a data-package publish on it. |
| `scripts/*.ps1`, `scripts/deploy.sh` | Development checks, deployment and maintenance scripts, described in `scripts/README.md`. |

## Infrastructure and documentation

| Path | Purpose |
|---|---|
| `compose.yml`, `.docker/` | The Docker development stack. The `dev` target of `.docker/Dockerfile` is the canonical environment; `.docker/Dockerfile.docs` builds the documentation tools. |
| `.github/workflows/` | CI, builds, deployments and Dependabot, described in `.github/workflows/README.md`. |
| `docs/` | This Jekyll documentation site. |
| `.legacy-database/` | Legacy DDL and data exports used for migration analysis (private submodules). |
| `.legacy-code/` | Legacy application sources kept for behavioural reference (private submodules). |
| `.new-architecture/` | The website platform repositories, checked out for reference (public submodules). |

## Submodules

`.legacy-database/` and `.legacy-code/` are declared in `.gitmodules` but ignored by `.gitignore`, so this repository records no commit for them. They mirror **private** Bitbucket repositories: pinning them would make `git submodule update --init --recursive` fail for every contributor without Bitbucket access, and legacy code must never be copied into a public repository. Clone them when you need them:

```bash
git submodule update --init .legacy-database .legacy-code
```

`.new-architecture/` holds the public [website platform](https://github.com/museumwithnofrontiers/website-template) repositories: `viewer-core`, `viewer-layout`, `viewer-i18n`, `viewer-workflows`, `website-template` and one repository per website. They are useful to read while working on the exporters and viewers under `scripts/`. They are public, so they are pinned like ordinary submodules:

```bash
git submodule update --init .new-architecture
```

Each is released on its own cadence, so these pointers fall behind. Git doesn't notice by itself: `git status` reports *new commits* under `.new-architecture/` only once a submodule's own `HEAD` has moved, so drift shows when you refresh, never when the upstream repository advances. Refresh with

```bash
git submodule update --remote .new-architecture
```

and commit the resulting pointer bump only when you mean to record it. The recorded commit is what makes a refresh a reviewable diff and lets a clone return to a known state.

Nothing in this repository builds, tests or deploys against these submodules, and CI doesn't fetch them, so a stale pointer breaks nothing here; it only misleads a reader. When you need a website's *current* state rather than a local snapshot, read its `main` branch on GitHub.

## Main boundaries

- Use Filament resources and pages for new back-office features: the panel is the only UI.
- Build authentication pages as Filament pages under `app/Filament/Auth/`; Fortify provides actions, not routes.
- Authorize through the policies only; never duplicate or bypass them.
- Follow the image pipeline: attach and detach images only with `attachFromAvailableImage()` and `detachToAvailableImage()`, and never write to the public disk outside the burn pipeline.
- Keep importer transformation logic in `scripts/importer/src/domain/transformers/` when the logic maps source data to Inventory data.
- Keep importer persistence in the write strategy instead of scattering SQL across helpers.
- Never edit generated files by hand: `docs/_openapi/api.json`, `docs/_model/index.md`, the commit pages.

## Business references

- [Core Model]({{ '/understanding/core-model' | relative_url }}) explains the meaning of the main entities.
- [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}) explains source-to-target import behavior.
