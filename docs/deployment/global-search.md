---
layout: default
title: Global Search
parent: Deployment Guide
nav_order: 12
---

# Global Search

One search over every item the websites show, in every language, served by the search site at `museumwithnofrontiers.github.io/search`. The same index answers My Collection's cards. The decisions are in [ADR 005]({{ '/adr/005-global-search' | relative_url }}), [ADR 008]({{ '/adr/008-search-data-on-the-server' | relative_url }}) and [ADR 010]({{ '/adr/010-server-actions-as-workflows' | relative_url }}).

![The workflow runs the exporter and the loader on the inventory server; the loader fills Meilisearch, served by the edge; the job data-prs opens pull requests with the site files in search and my-collection, whose sites query the edge]({{ '/assets/images/global-search-flow.svg' | relative_url }})

Solid arrows carry data; dashed arrows are the workflow starting a step.

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Search exporter | `scripts/exporters/search/` | Reads the database read-only and writes the search export (schema `mwnf.search/3`): the documents, `sites.json` (the list of sites), `synonyms.json` (the glossary's spellings), `filters/` (the filter labels) and `manifest.json` (the export id, the counts, every shard's SHA-256 and the languages). The search covers every site but those `instances/search.json` excludes. The export is not published: `instances/search.json` names no `package_name`, and the export batch (`exporter all --publish`) skips it. |
| Export | `scripts/search/run-export.sh`, on the inventory server | Runs the exporter as `deploy`, with the read-only MySQL account `search_export` (`SELECT` on `inventory` only), into `/opt/search/exports/<export id>/`. |
| Loader | `scripts/search/loader.mjs`, on the inventory server | Checks an export and loads it into Meilisearch, with the index settings (`settings.json`) and the probes (`probes.json`). It is the only writer to Meilisearch, with its restricted key. |
| Workflow | `.github/workflows/deploy-search-ovh.yml` ("Deploy search to OVH") | Runs the export and the load on the server over SSH, then opens the pull requests that bring the site files to the search site and My Collection. |
| Meilisearch | OVH, `127.0.0.1:7700`; compose profile `search` locally | Installed by `scripts/search/provision-search.sh` (root), pinned by version and SHA-256. Its master key stays on the server. |
| Edge | `search.metanull.eu`, `scripts/search/edge/` | nginx: only `POST /indexes/items/search` and `GET /health`, with the search key added at the edge, a request body of at most 16 KB (`client_max_body_size 16k`), 10 requests/s per address (burst 20), and CORS for `https://museumwithnofrontiers.github.io` and the origins listed in `/etc/nginx/search/cors-extra.conf`. Any other path answers 404. |
| Search site | `museumwithnofrontiers/search` | A site like the others, on GitHub Pages. It builds from its own `data/` (`sites.json`, `manifest.json`, `filters/`) through viewer-core's `defineViewerConfig({ dataDir: 'data' })`, and its CI job `data` checks those files (`scripts/check-data.mjs`). It accepts a site slug only if `sites.json` lists it, never an address. |
| My Collection | `museumwithnofrontiers/my-collection` | Keeps a visitor's collections in their browser. It holds `public/data/sites.json` and reads its cards from the search route. |
| Search box | viewer-core `globalSearch`, viewer-layout `GlobalSearchBox` | Off by default. A site turns it on with `globalSearch: true` in its `src/dataset.config.js`; the parity check names the sites whose legacy version linked to the database search. |

## From the database to a card

1. **Start.** "Deploy search to OVH" runs on "Run workflow" (inputs `export`, default on, and `allow_shrink`, default off), or on a push to `main` that changes `scripts/search/`, `scripts/exporters/search/`, `scripts/exporters/shared/`, `scripts/exporters/instances/` or the workflow itself.
2. **Bundle.** The workflow uploads the search service and the exporter, with the exporter's production dependencies, to `/opt/search/releases/<commit sha>` on the inventory server, and points `/opt/search/current` at it. The three newest releases are kept.
3. **Export.** The workflow runs `run-export.sh` on the server as `deploy`. The exporter reads the database with the account `search_export`, whose credentials are in `/home/deploy/.search-export.env`. It writes the export to a temporary folder; the script checks it against the schema (`schema/validate.mjs`) and moves it to `/opt/search/exports/<export id>/`. The export id is the UTC time of the run, `YYYYMMDDTHHMMZ`, and `manifest.json` carries it as `export_id`. The three newest exports are kept. The script prints a JSON result (export id, outcome, document count, number of items left out because no site shows them), which the run summary shows.
   - A document is one item that a site shows. It carries, per language, `texts.<lang>.summary`: the short description, else the start of the description, from the same language and the same record only, as plain text of at most 300 characters.
   - Items that no site shows are left out. The export has no `lookup/` folder.
4. **Load.** The workflow runs `loader.mjs --export /opt/search/exports/<export id>` (with `export` off: `--latest`, the newest export on the server). An export that is live with the same `settings.json` is not loaded again (outcome `unchanged`). Otherwise the loader checks, in order:
   1. the schema `mwnf.search/3`, and each shard's SHA-256 against `manifest.json`;
   2. the shrink limit: an export with more than 5% fewer documents than the live index is refused unless the run sets `allow_shrink` (`--allow-shrink`);
   3. the document count of the new index against `manifest.json`;
   4. the probes of `probes.json`, on the new index;
   5. the card check: a record asked for by id returns its summary.

   It then swaps the new index in as `items` and keeps the one it replaces as `items_previous`. A failed check leaves the live index as it was, and the run fails. The loader prints a JSON result, which the run summary shows.
5. **Site files.** The workflow copies `sites.json`, `manifest.json` and `filters/` of the loaded export back from the server and keeps them as the artifact `search-site-files`. The documents and `synonyms.json` stay on the server.
6. **Pull requests.** The job `data-prs` runs `scripts/search/open-data-prs.sh` on the GitHub runner, with a token of a GitHub App: the secrets `SEARCH_DATA_APP_ID` and `SEARCH_DATA_APP_KEY` of the environment `inventory.metanull.eu`, the token limited to the repositories `search` and `my-collection`. On the branch `chore/search-data-<export id>`, it opens:
   - in `search`: `data/sites.json`, `data/manifest.json` and `data/filters/`;
   - in `my-collection`: `public/data/sites.json`.

   Each pull request has auto-merge on. A repository whose files are unchanged gets no pull request. Without the secret `SEARCH_DATA_APP_ID`, the job prints a notice and opens nothing. The server holds no GitHub credential.
7. **Search site.** Its CI job `data` checks the files (`node scripts/check-data.mjs`). The pull request merges when its checks pass, and the merge deploys the site. A search on the site calls the edge, which forwards it to the `items` index with the search key.
8. **My Collection.** Its pull request merges the same way. To show a card, the page sends `POST https://search.metanull.eu/indexes/items/search` with the body `{filter: 'id IN ["<uuid>",...]', attributesToRetrieve: ['id','picture','sites','languages','texts.<lang>.name','texts.<lang>.summary'], limit}`, at most 100 ids per request. It asks for the interface language and English; an item that has neither is asked for again in its first language.
9. **The card.** The card shows the picture, the name (through `plainText`) and the summary as its description. Its address is rebuilt from `sites.json` (the site's `origin`, `/#`, the document's `sites[].path`) and passed through viewer-core's `siteLink`. When the route does not answer, the page shows the copy of the card saved with the collection.

## Operating it

- **A new export:** "Run workflow" on "Deploy search to OVH", with `export` on.
- **Load the latest export without a new one:** "Run workflow" with `export` off. The load is skipped when that export is live with the same `settings.json`.
- **An export that drops by more than 5%:** check the drop, then "Run workflow" with `allow_shrink` on.
- **Rollback:** run `MEILI_KEY_FILE=~/.search-loader-key node loader.mjs --rollback` as `deploy` in `/opt/search/current/scripts/search`. It swaps `items_previous` back at once. Reverting a site data pull request changes that site's files, not the index.
- **A change to the index settings:** change `scripts/search/settings.json` through a pull request. Its merge runs the workflow, which exports and loads with the new settings.
- **A site at another origin:** the edge sends CORS headers to `https://museumwithnofrontiers.github.io` and to the origins in `/etc/nginx/search/cors-extra.conf` only. A site served at another origin, such as its own domain, needs that origin added there as a line `"<origin>" $http_origin;`, followed by an nginx reload, before its search box and My Collection's cards can reach the route.
- **A Meilisearch upgrade:**
  1. Change `scripts/search/meilisearch.version` and `meilisearch.sha256`, and the image tag in `compose.yml` (a test checks they match).
  2. Re-run `provision-search.sh` on the server.
  3. Re-run the deploy workflow.

  The index is rebuilt from an export, so no dump has to be migrated.
- **Health:** `curl https://search.metanull.eu/health`.

The full procedures, including the local Docker setup, are in [`scripts/search/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/search/README.md).
