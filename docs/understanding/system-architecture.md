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
| Importer | Development tool in `scripts/importer/` that reads the legacy databases, fits their content into the model and writes Inventory records. `scripts/import-tool/` runs it end to end. |
| Exporters | Node.js exporters in `scripts/exporters/`, one per product or family of products (galleries, exhibitions, mini-sites, Explore, Travels, Books, search…). Each reads the Inventory database and writes, per site, a static JSON data package. They run on the inventory server with a read-only database account, through the "Export data packages" workflow, which opens the data-packages pull request; its merge publishes the packages and propagates them to the websites. The search exporter writes the search export on the inventory server instead. One site's own settings are in its instance file in `scripts/exporters/instances/`. |
| Data packages | The `@museumwnf/*-data` npm packages. The data-packages repository releases them. |
| Websites | One repository per website, built from its data package on the shared viewers (viewer-core, viewer-layout, viewer-i18n) and deployed as static files. Older viewers of a few sites are still in `scripts/viewers/`. |
| Global search | A Meilisearch service on the inventory server, behind a public edge that answers only the search route. The search exporter runs on that server with a read-only database account, and the loader loads its export. The search site and My Collection receive `sites.json` (and the search site `manifest.json` and `filters/`) through pull requests that the "Deploy search to OVH" workflow opens. |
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
        +--> Exporters --> data packages on npm --> websites
        +--> Search exporter (on the server) --> Meilisearch --> search site and My Collection
```

Content managers work in the panel. Programmatic tools use the management API or the MCP server. Each exporter shapes the content for the products it serves: it reorganizes and denormalizes it, resolves its relations and leaves out drafts, so a website needs no database and no API at runtime.

## Why exporters

The Inventory model is shaped for managing curatorial content. A website needs content shaped for display, and each product needs it differently. An exporter per product or family keeps that shaping out of the model and out of the websites: the Inventory stays one clean model, and each website gets ready-to-use data without knowing the Inventory's structure. A site's own settings live in its instance file next to the exporters, or in its own repository.

## Further reading

- [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) explains what each part is for and what belongs in the Inventory.
- [Management API Reference]({{ '/api/' | relative_url }}) describes the API and its authentication.
