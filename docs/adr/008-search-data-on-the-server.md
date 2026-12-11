---
layout: default
title: ADR 008 — Search data produced and loaded on the inventory server
parent: Architecture Decisions
nav_order: 8
---

# ADR 008 — Search data produced and loaded on the inventory server

- **Status:** Accepted (Pascal, 2026-12-09). It replaces points 2, 3, 5 and 6 of [ADR 005](005-global-search) and the integrity check of its Consequences. The rest of ADR 005 stands.
- **Date:** 2026-12-09
- **Milestone:** M18 — Search data stays on the inventory server (design #3022, Epic A #3023, Story A1 #3028)

## Context

Under ADR 005 the search exporter writes `@museumwnf/search-data` in the export batch. data-packages releases it to npm with provenance, propagation opens a pull request that bumps the pin in `scripts/search`, and merging it loads that version on the server.

- The package holds every searchable text of every published item in one download. Only Meilisearch on the server and two public sites read it: the search site uses `sites.json`, `manifest.json` and `filters/`, and My Collection uses `sites.json` and `lookup/`.
- The documents are produced next to the database, sent to npm, and installed again on the same server.

## Decision

### 1. The export runs on the inventory server

1. A workflow in inventory-app starts the search exporter on the OVH server over SSH, as `deploy-search-ovh.yml` does.
2. The exporter reads the database with an account that can only `SELECT`. Its credentials are in an environment file on the server. They are never in the repository or in a workflow log.
3. Each run writes to `/opt/search/exports/<export id>/`. The export id is the UTC time of the run (`YYYYMMDDTHHMMZ`) and is recorded in `manifest.json`. The last three exports are kept.
4. The files and the schema are those of ADR 005 point 3, without `lookup/` (section 3 below). The export fails when two records of one entity share a short id ([ADR 009](009-site-addresses), B4).
5. The search instance is no longer staged into data-packages, and `--publish` is refused for it.

### 2. The loader reads the export on the server

1. The loader takes an export folder, not a package version. It checks the schema, each shard's SHA-256 against `manifest.json`, the document count and the probes.
2. It builds `items_<export id>`, swaps it with `items`, and keeps the previous index for `--rollback`.
3. A failed check leaves the live index as it is, and the workflow fails.
4. Only the loader writes to Meilisearch, with its restricted key. The master key never leaves the server (unchanged).

### 3. Only the files the sites serve leave the server

1. After a successful load, the workflow copies `sites.json`, `manifest.json` and `filters/` back from the server.
2. It opens a pull request with those files in `museumwithnofrontiers/search`, and one with `sites.json` in `museumwithnofrontiers/my-collection`. Each site's CI checks them before merge.
3. The workflow opens these pull requests with a token from a GitHub App installed on those two repositories only, with Contents and Pull requests write access. The server holds no GitHub credential.
4. The documents and `synonyms.json` stay on the server.

### 4. My Collection reads its cards from the search route

1. My Collection asks `POST /indexes/items/search` for the items of a collection by full UUID (`filter: id IN [...]`), at most 100 ids per request.
2. Schema `mwnf.search/3` adds a card text per language to each document (`texts.<language>.summary`, plain text, at most 300 characters), which the route returns.
3. A card links to `origin` (from `sites.json`) + `/#` + the document's `sites[].path`, through viewer-core's `siteLink`.
4. When the route does not answer, My Collection shows the card copy saved with the collection.
5. `lookup/` is no longer exported.

### 5. search-data leaves npm

1. `packages/search-data` is removed from data-packages. The pin in `scripts/search` and the propagation target for it are removed.
2. The versions on npm are deprecated. Whether to unpublish them is decided separately.

### Unchanged from ADR 005

Meilisearch as the engine (point 1), the choice of items (point 4), the hosting (point 7), the edge (point 8), the search site (point 9), the link contract (point 10), the opt-in (point 11) and the search component (point 12). ADR 009 sets the addresses those links take.

## Consequences

- **Security boundary:** Meilisearch never reads the database, and only the loader writes to it. The loader trusts an export because it was written on the same server by the exporter, and it checks every shard against the manifest. npm provenance is no longer part of the check.
- **What is public:** the answers of the search route, and the `sites.json`, `manifest.json` and `filters/` files that the search site and My Collection serve. The full documents are not published.
- **Freshness:** the index changes when the workflow runs, not when a pin is merged. The site files change when their pull requests are merged.
- **Rollback:** `loader --rollback` restores the previous index. Reverting a pull request no longer changes the index.
- **Schema changes:** a breaking change is a new schema, and the loader refuses a schema it does not know (unchanged). The search site and My Collection read only the files committed to them, so a schema change reaches them through those pull requests.
