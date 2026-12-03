---
layout: default
title: Management API Reference
nav_order: 20
has_children: true
permalink: /api/
---

# Management API Reference

The REST API is the authenticated management API. It lets trusted clients read and manage Inventory data programmatically. It is **switched off** unless `API_ENABLED` is set; while off, every `/api` URL answers 404.

When on, every endpoint requires an OAuth 2.1 bearer token (Laravel Passport, authorization code with PKCE, scope `api:read` for reading or `api:write` for changes), except the informational endpoints (`/api/info`, `/api/health`, `/api/version`) and the `/api/markdown` conversion helpers. The token acts as the user who approved it, and that user's account must be active: their role and the model policies decide every request, as on the panel. The API never edits users, roles or permissions; it only reads the signed-in user (`/api/user`, `/api/user/permissions`). See [ADR 007]({{ '/adr/007-authorization-model' | relative_url }}) for the roles.

The public websites don't use this API: they are built from the published `@museumwnf/*-data` npm packages that the exporters write.

## Quick Access

- [Interactive API Explorer (Swagger UI)]({{ '/swagger-ui.html' | relative_url }}) - Browse and test endpoints directly
- [OpenAPI Specification]({{ '/api.json' | relative_url }}) - Download the full specification (JSON)

The OpenAPI document is generated from the code by Scramble (`php artisan docs:openapi`) and committed as `docs/_openapi/api.json`. CI fails when the committed document differs from the generated one.

## Interactive Documentation

<iframe src="{{ '/swagger-ui.html' | relative_url }}" width="100%" height="800px" frameborder="0" style="border: 1px solid #ddd; border-radius: 4px;"></iframe>

## What the API Offers

- **Create, read, update and delete** on the inventory entities (items, partners, collections, projects, publications, glossary, timelines and others)
- **Multi-language translations** - create and retrieve content in any language and audience context
- **Image management** - upload images, attach them to records and detach them again
- **Collections** - hierarchical collections, with items and partners attached
- **Tags** - attach and detach tags on items and publications
- **Includes and pagination** - load related records with `include` and page through large result sets

### System Endpoints

- `GET /api/info` - Application information (no auth required)
- `GET /api/health` - Health check (no auth required)
- `GET /api/version` - Current application version (no auth required)

### Image Workflow

Images go through three steps:

1. **Upload** - `POST /api/image-upload` stores the file privately.
2. **Processing** - the file is validated and resized, and becomes an available image. `GET /api/image-upload/{id}/status` answers `processing` until then, and `processed` with the available image after.
3. **Attachment** - attach the available image to a record, for example `POST /api/item/{item}/attach-image`; collections, partners, partner translations, contributors and publications have the same endpoint. Detaching (`POST /api/item-image/{itemImage}/detach` and its equivalents) returns the image to the available pool.

The view and download endpoints of an attached image serve its public rendition, with the copyright burned in. Originals are never served through them.

See [Core Model]({{ '/understanding/core-model' | relative_url }}) for the business meaning of images and picture Items.
