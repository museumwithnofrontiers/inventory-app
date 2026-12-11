# The global search service

Meilisearch behind a public edge. The search export is written and loaded on
the inventory server; only the files the search site and My Collection serve
leave it. Milestones M15 and M18; the decisions are in
[ADR 005](../../docs/adr/005-global-search.md),
[ADR 008](../../docs/adr/008-search-data-on-the-server.md) and
[ADR 010](../../docs/adr/010-server-actions-as-workflows.md).

```
deploy-search-ovh.yml ──ssh──► run-export.sh ──read-only──► inventory DB
                                 │ /opt/search/exports/<export id>/
                                 ▼
                              loader.mjs: schema, SHA-256, count, 5% shrink limit, probes ──► Meilisearch
   ◄── sites.json, manifest.json, filters/ (artifact search-site-files)
search site (GitHub Pages) → https://search.metanull.eu (edge) → Meilisearch
```

| File | What it is |
|---|---|
| `run-export.sh` | Runs the search exporter on the server as `deploy`, with the read-only database account, into `/opt/search/exports/<export id>/` (the UTC time of the run, `YYYYMMDDTHHMMZ`). The export is written to a temporary folder, checked against the schema, then moved under its id. The newest three are kept. It prints a JSON result. |
| `loader.mjs` | Loads an export (`--export <dir>`, or `--latest`) into a new index, checks it, and swaps it in. It refuses a drop of more than 5% of the documents unless given `--allow-shrink`. `--rollback` swaps the previous version back. It prints a JSON result. `--from-dir` loads a local export (Docker). |
| `package.json`, `package-lock.json` | The last published `@museumwnf/search-data`, which the loader still loads when given no export. |
| `settings.json` | The index settings; every `texts.*.` field is expanded to the package's languages, each with the `locale` the manifest's `language_details` gives it, and the package's `synonyms.json` (the glossary's spellings) added to its synonyms; a locale Meilisearch doesn't know is left to its own detection. A change here alone loads the latest export again on the next deploy: the live state records a fingerprint of these settings. |
| `probes.json` | The searches every new index must pass before it goes live (Arabic, accents, typos, reference numbers). The reference probes (`from`) run on a record of the package being loaded, which the loader picks: its MWNF reference and holder's number are its own and the longest such pair. No release depends on one record staying as it is. |
| `keys.mjs` | Creates the loader key and the search-only key from the master key. |
| `edge/` | nginx: `http.conf.template`, `server.conf.template` (rendered with `envsubst`), and `local.conf` for Docker. |
| `provision-search.sh` | Root, once per server: the pinned binary (`meilisearch.version`, `meilisearch.sha256`), systemd, keys, vhost and certificate, and the export's read-only database account and folder. |
| `docker-loader.sh` | The loader's entry point in the compose `search-loader` service. |

## Export and load

1. **Run:** "Run workflow" on `deploy-search-ovh.yml` (inputs `export`, default on, and `allow_shrink`, default off). It uploads the bundle and runs `run-export.sh` on the server.
2. **Load:** the loader loads that export. It checks the schema, every shard's SHA-256 against `manifest.json`, the document count, the shrink limit and the probes, then swaps the index. A failed check leaves the live index as it was, and the run fails.
3. **Site files:** the run copies back `sites.json`, `manifest.json` and `filters/` of the loaded export as the artifact `search-site-files`. The documents stay on the server.
   Then the job `data-prs` runs `open-data-prs.sh`: with a token of the GitHub App (secrets `SEARCH_DATA_APP_ID` and `SEARCH_DATA_APP_KEY` of the environment `inventory.metanull.eu`, valid for `search` and `my-collection` only), it opens a pull request in `search` (`data/`) and one in `my-collection` (`public/data/sites.json`) on the branch `chore/search-data-<export id>`, with auto-merge. A repository whose files are unchanged gets none. Until the secrets exist, the job only prints a notice.
4. **Push to main:** a change to the search service or its exporter runs the same export and load with the new code. Run workflow with `export` off loads the latest export again.
5. **Roll back:** `node loader.mjs --rollback` on the server swaps `items_previous` back at once.

## Local Docker

```bash
docker compose --profile search up -d
```

```bash
docker compose run --rm search-loader --from-dir ../exporters/search/output/search
```

```bash
curl -s -X POST localhost:8091/indexes/items/search -H 'Content-Type: application/json' -d '{"q":"mihrab","matchingStrategy":"all"}'
```

`--from-dir` loads a local export, so an exporter change can be tried first. The edge on `127.0.0.1:8091` is the server's configuration, with localhost added to its CORS list.

## On the server

```bash
sudo bash provision-search.sh
```

Run it from an unpacked bundle (`/opt/search/current/scripts/search`). It is idempotent, and it never stops nginx.

- Meilisearch runs as `meilisearch` on `127.0.0.1:7700`. Its data is in `/var/lib/meilisearch`, and its master key in `/etc/meilisearch/master.key` (root, 600).
- The loader key is in `/home/deploy/.search-loader-key` (deploy, 600). The search key is in `/etc/nginx/search/search-key.conf` (root:www-data, 640).
- The export's database account is `search_export`@`localhost`, with `SELECT` on `inventory` only. Its credentials are in `/home/deploy/.search-export.env` (deploy, 600).
- Exports are in `/opt/search/exports/<export id>/`, each with its `result.json`.
- Releases are unpacked under `/opt/search/releases/<sha>`, and `/opt/search/current` points to the last one.

A lost data directory needs a re-run of `provision-search.sh`, for the keys, then a re-run of the deploy workflow.

## Tests

```bash
npm test
```

The loader against an in-memory Meilisearch. CI also renders the edge and runs `nginx -t` on it.
