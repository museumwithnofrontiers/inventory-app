---
layout: default
title: ADR 005 — Global search, fed by a pinned public package
parent: Architecture Decisions
nav_order: 5
---

# ADR 005 — Global search, fed by a pinned public package

- **Status:** Accepted (Pascal, 2026-11-13); points 2, 3, 5 and 6 and the integrity check are replaced by [ADR 008](008-search-data-on-the-server).
- **Date:** 2026-11-13
- **Milestone:** M15 — Global search across the inventory (design #2566, epics #2567–#2571)

## Context

Visitors want one search over the whole inventory, in every language, with Arabic weighted like the others. It has to cover the descriptions, the tags and the reference numbers, and open each result in the site or sites that show the item. The sites live on many domains and read only their own npm data package. They never reach the inventory.

The inventory should gain no public surface: no public route, no token held by a visitor-facing server, and no network path to its database. A spike on 2026-11-13 compared Pagefind with Meilisearch on the 87 published packages: 9,485 items, 12 languages, 36.7 MB of text.
- **Pagefind** costs no server, but it has no typo tolerance, searches one language at a time, and its fragments publish the indexed text in full.
- **Meilisearch** has typo tolerance, searches every language in one query, and handles Arabic (definite article, alef and hamza, ta marbuta, diacritics). It needs a small server process.

## Decision

1. **Meilisearch is the engine.**
2. **A search exporter feeds it.** `scripts/exporters/search/` runs in the export batch with the others. It reads the staging database read-only and writes `@museumwnf/search-data`.
3. **The package is public, released like every data package.** It goes through data-packages, with provenance. It is engine-neutral, schema `mwnf.search/2` (search-data 2.0.0; `mwnf.search/1` until 1.2.0):
   - `manifest.json`: counts and a SHA-256 per shard;
   - `sites.json`: the slug whitelist;
   - `documents/<0-f>.ndjson`: one item per line, sorted by id;
   - `synonyms.json`: the glossary's spellings, which the loader adds to the index's synonyms;
   - `filters/`: the labels of the filters (countries, partners, dynasties, and the tags by language and category), as written, with their counts;
   - `lookup/<00-ff>.json` (search-data 2.1.0, #2427): each document's card (its picture, its sites' slugs and routes, and per language its name and a description of at most 300 characters, both as plain text), split by the id's first two characters. My Collection reads it, from its own copy of the package. It is no route of the inventory: My Collection keeps the visitor's collections in their browser, and nothing reaches MWNF.
4. **Which items:** only those a site shows, by the shared rule (`scripts/exporters/shared/sites.mjs`). A detail with no page of its own opens on its monument's page. Items no site shows are left out.
5. **The search service lives in inventory-app, under `scripts/search/`:**
   - the Meilisearch settings;
   - the loader;
   - the **pinned** version of `@museumwnf/search-data`.
6. **Pinned, never polled.** After a publish, propagate opens a PR that bumps the pin. Merging it runs `deploy-search-ovh.yml`, which loads that exact version. The loader:
   1. checks the package's integrity and provenance;
   2. builds `items_<version>`;
   3. checks the count and the probes;
   4. swaps it with `items` and keeps the previous index.

   Rollback is reverting the PR.
7. **Hosting:** the Meilisearch binary on the OVH server, and a `search` profile in the local compose stack. Both listen on a private address only.
8. **The public edge is `search.metanull.eu`:**
   - it accepts only `POST /indexes/items/search` and `GET /health`;
   - it adds the search-only key itself;
   - it limits each address to 10 requests/s with a burst of 20;
   - it answers CORS only for `https://museumwithnofrontiers.github.io`.
9. **The search UI is a site like the others,** `museumwithnofrontiers/search` on GitHub Pages, listed alone in its own group on the org site (instance kind `search`).
10. **The link contract takes slugs, never addresses.** `?q=&lang=&site=<slug>&from=<slug>`: a slug counts only if it is in `sites.json`. Every link the site writes is `origin + path` from that file, which prevents open redirects.
11. **Sites opt in.** viewer-core has a `globalSearch` setting, off by default, and viewer-layout has the search box. M15 changes no site; the parity check turns search on where legacy had a similar feature.
12. **One search component for every site that searches (search pass 6, the user's decision of 2026-12-05).** Islamic Art, Baroque Art and Sharing History drop their own database search (`useLegacySearch`) and use the global search through one viewer-layout component, which the search site uses too. It mirrors legacy's database search form (`database.php`):
    - **Field rows:** up to three rows, each a text and a field: keyword (every searchable field), name, location, provenance, dynasty, patron, artist, material, other (the descriptions, history, type, holder, dates, production place and tags). Each row is one request to `POST /indexes/items/search` with `attributesToSearchOn` set to that field in every language. Rows are joined by AND or OR, read left to right (legacy's SQL let AND bind first and could escape its project filter; that is not kept). A search of one row is paged by Meilisearch; a search of several takes each row's ids (at most `maxTotalHits`, 1000) and keeps their intersection or union, ordered by the best ranking score, then fetches each page by `id IN [...]`.
    - **Filters:** the year range (legacy's rule), and country, partner, dynasty and tag, by id (`country_id`, `partner_id`, `dynasty_ids`, `tag_ids`). Every tag category is offered as a type-ahead over the package's `filters/tags-<language>-<category>.json`.
    - **Scope:** a site's search is limited to its own items by default (`sites.site = <slug>`), with a site-specific default subset and widenings in the site's own config (Islamic Art: its project only, with the Exhibition Partner Museums an option the visitor ticks, as in legacy), and a "search all MWNF" switch.
    - **Labels:** the filter files, `sites.json` and `manifest.json` are published by the search site with its pages (under `data/`), so a site's component reads the search product's own files, never another site's package. A label missing in the display language falls back to the whole record in another language, at runtime.
    - **No edge change:** every request is the existing search route, so the edge, its key and its rate limits stay as in point 8.

## Consequences

- **The security boundary:**
  - Meilisearch never reads the database.
  - Only the loader writes to it, from a package anyone can check.
  - The edge exposes the search route only.
  - No inventory route serves search.
- **Freshness:** search changes when a batch is published and its pin merged. A result may briefly point to a site that is still redeploying, which is accepted.
- **The text is already public:** the package gathers what the 87 site packages already publish separately.
- **Hosting can change** to another server or to containers without touching the exporter or the package: only the loader's surroundings change.
- **Schema changes:** a breaking change to the documents is a new schema (`mwnf.search/2` was the first, search-data 2.0.0), and the loader refuses a schema it does not know.
- **A search of several rows** costs one request per row plus one per page, all on the search route, inside the edge's per-address limits. A row with more than 1000 hits contributes only its first 1000 to an AND or OR.
