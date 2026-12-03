---
layout: default
title: System Architecture
parent: Understanding the Inventory
nav_order: 6
---

# System Architecture

MWNF Inventory is the content layer between the legacy databases and the MWNF websites. The websites never read the legacy databases or the Inventory database: they are built from data packages that the exporters produce.

## Main parts

| Part | Role |
|---|---|
| Laravel application | Holds the Inventory model, authentication and authorization, the Filament back-office, the management API, the MCP server and queues. |
| Filament `/admin` | The only user interface: the back-office for content and accounts. `/` redirects to it. |
| Management API | Authenticated read/write REST API under `/api`, for programmatic access. Switched off unless `API_ENABLED` is set. |
| Inventory MCP server | Read-only access for AI assistants at `/mcp/inventory`, with an OAuth token and the `access-mcp` permission. |
| Importer | Node.js tool in `scripts/importer/` that reads the legacy databases, transforms the content and writes Inventory records. `scripts/import-tool/` runs it end to end. |
| Exporters | One Node.js exporter per website in `scripts/exporters/`. Each reads the Inventory database and writes a static JSON data package, published on npm under `@museumwnf`. |
| Viewers | The websites in `scripts/viewers/`, built from their data packages. |
| Global search | A Meilisearch service loaded from the `@museumwnf/search-data` package. |
| Documentation site | This Jekyll site: model, import, collaborator orientation, the generated API reference and the generated model reference. |

## Data flow

```text
Legacy databases and files
        |
        v
Importer (stage, then ship)
        |
        v
Inventory database and Laravel model
        |
        +--> Filament /admin back-office
        +--> Management API
        +--> Inventory MCP server
        +--> Exporters --> data packages on npm --> websites and search
```

Content managers work in the panel. Programmatic tools use the management API or the MCP server. Each exporter shapes the content for its website: it denormalizes it, resolves its relations and leaves out drafts, so a website needs no database and no API at runtime.

## Why exporters

The Inventory model is shaped for managing content. A website needs content shaped for display, and each site needs it differently. An exporter per site keeps that shaping out of the model: the Inventory stays one clean model, and each site gets ready-to-use data. A site's own settings live in its instance file next to the exporters.

## Further reading

- [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) explains what belongs in the Inventory.
- [Management API Reference]({{ '/api/' | relative_url }}) describes the API and its authentication.
