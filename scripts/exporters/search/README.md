# The search exporter

Writes the global search's payload ([ADR 005](../../../docs/adr/005-global-search.md), [ADR 008](../../../docs/adr/008-search-data-on-the-server.md)). It reads the inventory database read-only. On the inventory server, `scripts/search/run-export.sh` runs it into `/opt/search/exports/<export id>/`, and the loader loads it there. It is not published: `--publish` is refused, and the export batch skips it.

A local run, for trying a change (then `search-loader --from-dir`, see `scripts/search/README.md`):

```bash
docker compose run --rm exporter search --force
```

## What it writes (`mwnf.search/3`)

The search covers every instance file's site except those `instances/search.json` lists in `excluded_sites`: the search product's own setting (empty today).

- `documents/<0-f>.ndjson`: one document per item that a site shows, sorted by id and split by the id's first character. A detail with no page of its own opens on its monument's page. An item an Islamic Art or Baroque Art mini-site places (on the page itself or through one of its pictures) also links to the first exhibition or Artistic Introduction page that places it, by `shared/minisite-links.mjs`, the same address as Islamic Art's `on_display_in`; Sharing History's mini-sites number their pages otherwise and are not linked yet (`shared/pages.mjs`, `minisitePages`). Items that no site shows are left out, and the manifest counts them.
  - **Reference numbers:** `id`, `mwnf_reference`, `owner_reference`.
  - **`backward_compatibility`:** the item's legacy key (null for a record made in the panel), **for comparison only; no logic may use it**. The index neither searches, filters nor returns it, and the search site never reads it. 
  - **Dates:** `start_date`, `end_date`, and `date_to`, the last year they cover (the end, else the start).
  - **Sites:** `sites` as `{site, path, name, url}`, the home site first, by the shared rule in `../shared/sites.mjs`. `name` is the instance file's name; `url` is the page's address (origin, `/#`, path).
  - **Filter ids:** `partner_id`, `country_id` (the inventory's three-letter country id), `project_id`, `dynasty_ids` (the item's Dynasty records) and `tag_ids` (its tags, every category and language), lists sorted. The search component filters on them; `id` is filterable too, for a search of several rows joined by AND/OR.
  - **The first picture**, as a `/pub` rendition: the first picture item's image, else the item's own first image.
  - **Tags of no language**, in `tags`.
  - **`texts` per language:**
    - the name the item's own site gives it, and every other name;
    - `summary`, the card text My Collection shows: the short description, else the start of the description, in that language and that record only, as plain text of at most 300 characters, cut at a word with an ellipsis (`src/core/summary.ts`); empty when there is neither. The index returns it but does not search it;
    - descriptions and short descriptions;
    - type, holder, dates, dynasty, history;
    - legacy's database-search fields, each its own list: `location` (location and region), `provenance`, `production_place`, `methods` (the dating and provenance methods), `artist` (artist, workshop, architects, scribe) and `patron` (patrons). A field row of the search component searches one of them;
    - keywords, materials and that language's tags;
    - partner and country names.

    The descriptive fields come from the translation's own columns, never from `extra`. Every language of the model that has an ISO 639-1 code is exported, not a fixed list.
  - No display language is chosen: a site shows a result in its language, else falls back to the whole record in another, at runtime (2.0.0 dropped `display_language`).

  Bibliography, credits and copyright are left out.
- `sites.json`: every instance file's slug, name, kind, parent, origin and item route. It is the only list of slugs the search site accepts and of addresses it links to. `filter_sites` lists the sites a search can be narrowed to: those at least one result opens in, by name.
- `synonyms.json`: the glossary's spellings (`glossary_spellings`, every language), each spelling, lowercase, searching the other spellings of the terms it spells, as legacy's database search searched a glossary word's spellings. The loader adds them to `settings.json`'s synonyms.
- `filters/entities.json`: the countries, partners and dynasties the documents point to, each with its name in every language it has one, as written, and its count. Compact JSON.
- `filters/tags-<language>-<category>.json`: the tags of one language and category that the documents have, by label, each with its count. Compact JSON, one file per list, so the search component's type-ahead downloads only the list a visitor types in. A language with no tag of a category has no file; the component then offers the English list. The `material` category holds the Thematic galleries vocabulary (English only); legacy's free-text material statements are in `texts.*.materials`, searched by the Material field.
- `lookup/<00-ff>.json` (from search-data 2.1.0, #2427): the card of every document, for My Collection, split by the id's first two characters so a card needs one file of a few tens of KB. Every one of the 256 files is written, ids in order. A card holds:
  - `picture`, as in the document;
  - `sites` as `{site, path}`, the home site first. There is no address: a page's address is rebuilt from `sites.json` (`<origin>/#<path>`), so a site that moves needs no new lookup;
  - per language, `name` (the name the item's own site gives it, as plain text) and `description`: one line of plain text of at most 300 characters, cut at a word with an ellipsis. It is the language's short description, else the start of its description, the item's own context first. It never comes from another language or another record. In both, Markdown's markers (`**…**`, `*…*`, links, headings…) and any tag are taken out, and white space runs become one space; the words stay as written. A language with no name has no entry.

  Compact JSON. `validate.mjs` checks it when the folder has one: all 256 files, a card for every document and none for anything else.
- `manifest.json`: the export id (`export_id`, the UTC time of the run, `YYYYMMDDTHHMMZ`), the counts per type and language, every shard's SHA-256, and `language_details`: each language's ISO 639-1 code, ISO 639-3 id, its name in itself and its search `locale` (the individual language's ISO 639-3 code: the id, except zho → cmn and fas → pes). The search service and the search site read the locale as given, with no table of their own.

The schema is `schema/mwnf.search-3.schema.json`. `schema/validate.mjs` checks a package folder against it with no dependency:

```bash
node schema/validate.mjs output/search
```

The loader uses the same checks. A breaking change to the documents is a new schema, `mwnf.search/4`.
