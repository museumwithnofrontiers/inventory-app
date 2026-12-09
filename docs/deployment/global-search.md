---
layout: default
title: Global Search
parent: Deployment Guide
nav_order: 12
---

# Global Search

One search over every item the websites show, in every language, served by the search site at `museumwithnofrontiers.github.io/search`. The decisions are in [ADR 005]({{ '/adr/005-global-search' | relative_url }}).

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Search exporter | `scripts/exporters/search/` | Runs in the export batch (`exporter all`), reads the database read-only and writes `@museumwnf/search-data` (schema `mwnf.search/2`): the documents, `sites.json` (the list of sites), `synonyms.json` (the glossary's spellings), `filters/` (the filter labels) and `lookup/` (the cards My Collection shows, #2427). The search covers every site but those `instances/search.json` excludes. |
| Package | data-packages, npmjs | Released like every data package: a reviewed data-packages pull request, then `release.yml` publishes it with provenance. Its CI checks the schema and refuses a drop of more than 5% of the documents without the label `search-shrink-ok`. |
| Pin and loader | `scripts/search/` | The pinned version (`package.json` and its lockfile), the index settings, the probes and the loader. |
| Deploy | `.github/workflows/deploy-search-ovh.yml` | Runs on a push to `main` that changes `scripts/search/`. It checks the pinned package's integrity and provenance (`npm ci`, `npm audit signatures`), uploads it and loads it. |
| Meilisearch | OVH, `127.0.0.1:7700`; compose profile `search` locally | Installed by `scripts/search/provision-search.sh` (root), pinned by version and SHA-256. |
| Edge | `search.metanull.eu` | nginx: only `POST /indexes/items/search` and `GET /health`, with the search key added at the edge, 10 requests/s per address (burst 20), and CORS for `museumwithnofrontiers.github.io` only. Any other path answers 404. |
| Search site | `museumwithnofrontiers/search` | A site like the others, on GitHub Pages. It accepts a site slug only if `sites.json` lists it, never an address. |
| Search box | viewer-core `globalSearch`, viewer-layout `GlobalSearchBox` | Off by default. A site turns it on with `globalSearch: true` in its `src/dataset.config.js`; the parity check names the sites whose legacy version linked to the database search. |

## Operating it

- **A new version:**
  1. The export batch stages `packages/search-data` with the other packages, and the data-packages pull request releases it.
  2. Propagation with `--expect search-data@<version>` opens a pull request on inventory-app that bumps the pin in `scripts/search`, and one on the search site for its `sites.json`.
  3. Merging the inventory-app pull request runs `deploy-search-ovh.yml`, which loads the version into a new index, runs the probes and swaps it in. A load that fails leaves the live index as it was.
- **Rollback:** revert the pin pull request; the deploy loads the previous version. For an immediate switch, run `node loader.mjs --rollback` as `deploy` in `/opt/search/current/scripts/search`.
- **A change to the index settings:** change `scripts/search/settings.json` through a pull request. Its merge reloads the pinned version with the new settings.
- **A Meilisearch upgrade:**
  1. Change `scripts/search/meilisearch.version` and `meilisearch.sha256`, and the image tag in `compose.yml` (a test checks they match).
  2. Re-run `provision-search.sh` on the server.
  3. Re-run the deploy workflow.

  The index is rebuilt from the package, so no dump has to be migrated.
- **Health:** `curl https://search.metanull.eu/health`.

The full procedures, including the local Docker setup, are in [`scripts/search/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/search/README.md).
