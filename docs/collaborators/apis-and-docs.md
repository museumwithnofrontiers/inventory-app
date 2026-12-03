---
layout: default
title: APIs and Documentation
parent: Collaborator Guide
nav_order: 4
---

# APIs and Documentation

This page explains the programmatic interfaces and the documentation that collaborators maintain.

## Management API

The management API is an authenticated REST API for reading and changing Inventory data. It is switched off unless `API_ENABLED` is set (`EnsureApiEnabled` answers 404 otherwise).

- Routes: `routes/api.php`, with singular nouns (`/api/item`, `/api/context`).
- Controllers: `app/Http/Controllers/`, validating with the Form Requests in `app/Http/Requests/Api/` and returning the resources in `app/Http/Resources/`.
- Tokens: OAuth 2.1 through Laravel Passport, authorization code with PKCE only. The scope (`api:read`, `api:write`) limits a token; the model's policy decides every data request (`AuthorizeApiRequest`), as on the panel.
- Tests: `tests/Api/`.

The [Management API Reference]({{ '/api/' | relative_url }}) has the Swagger UI and the OpenAPI document.

## OpenAPI document

Scramble generates the OpenAPI document from the controllers, requests and resources. `php artisan docs:openapi` (or `composer ci-openapi-doc`) writes it to `docs/_openapi/api.json`, which is committed. Regenerate it whenever an endpoint changes: CI regenerates it and fails when the committed file differs. Never edit it by hand.

## Inventory MCP server

The read-only MCP server lets an AI assistant browse the inventory as the signed-in user. Its code is in `app/Mcp/` and `routes/ai.php`. Every tool carries `#[IsReadOnly]`, is listed in `InventoryServer::TOOLS`, and authorizes through the existing policies. See [Inventory MCP Server]({{ '/mcp' | relative_url }}) for connecting to it and for its tools.

## Public websites

The public websites don't use the API. Each exporter under `scripts/exporters/` reads the inventory database and writes a static data package, published as `@museumwnf/<dataset>-data` on npm; the matching viewer under `scripts/viewers/` installs it at build time. Pictures in those packages link to the stable `/pub/{filename}` URL.

## Jekyll documentation

The `docs/` directory is a Jekyll site with the Just the Docs theme. Manual pages are grouped by audience:

- `docs/understanding/`: the model and the import, for customers and validation teams;
- `docs/user-manual/`: maintaining the websites' content in the panel, for editors;
- `docs/collaborators/`, `docs/frontend-filament/`, `docs/guidelines/`, `docs/development/`: code orientation and conventions, for developers;
- `docs/deployment/`: setup and operations;
- `docs/adr/`: architecture decisions.

Some content is generated, never edited by hand:

- `docs/_openapi/api.json`, by `php artisan docs:openapi`;
- `docs/_model/index.md`, by `php artisan docs:models --force`;
- `docs/_docs/`, the commit pages, by `scripts/generate-commit-docs.py` at every build;
- `docs/development/scripts.md`, `workflows.md` and `documentation-site.md`, copied at every build from `scripts/README.md`, `.github/workflows/README.md` and `docs/README.md`.

Run the site locally with `docker compose --profile docs up -d`; it is served at `http://localhost:4000/inventory-app/`. See [Documentation Site]({{ '/development/documentation-site/' | relative_url }}) for the build and the deployment.

## Documentation rule of thumb

Put business explanations in `understanding/`, editor instructions in `user-manual/`, and code orientation in `collaborators/`. Each page explains what it needs; a link to another page is further reading, not a replacement for the explanation.
