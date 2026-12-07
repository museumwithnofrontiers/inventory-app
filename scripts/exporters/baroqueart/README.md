# Baroque Art Exporter

Reads the `inventory-app` database directly and writes a set of denormalized,
static JSON files for public-facing frontends to consume — no API server, no
auth, no runtime database dependency. Optionally stages that
output as the public npm package `@museumwnf/baroqueart-data` in
[data-packages](https://github.com/museumwithnofrontiers/data-packages), which
publishes it on npmjs for any consumer to install.

This exporter produces the Discover Baroque Art data-package (one exporter
per dataset lives under `scripts/exporters/<dataset>`).

## The BAR data-package

The package is shaped by what the Baroque Art dataset actually contains:

- **Single project** — the project UUID in `../instances/baroqueart.json`
  (`project_ids`); there is no companion project. No legacy code is read to
  find it (pass 1 of the legacy-free work).
- **No dynasties** — the Baroque Art dataset has no dynasty entity, so there
  is no `dynasties.json` and no `translations/dynasties.*`.
- **Exhibitions root** — the collection export includes the per-project
  exhibitions root marker (`purpose: "exhibitions-root"`, created by the
  importer's `project-exhibition-root-keying` step; legacy key
  `mwnf3:exhibitions:root:BAR` kept as informational
  `backward_compatibility`) with the 9 BAR exhibitions under it. Consumers
  resolve the marker by `purpose` (#1505).
- **Timelines/glossary** — BAR timelines are always collection-bound, and
  glossary entries are usage-scoped to BAR items/collections/timeline events
  (the glossary is kept — BAR item pages use glossary tooltips).
- **Multilingual** — every translation present for the BAR context is exported
  (the legacy DBA site was English-only in its UI, but the data layer is
  multilingual).

## Run (TL;DR)

```powershell
cd scripts/exporters/baroqueart
npm install                # first run only
npm run export -- `
  --force `
  --publish `
  --data-packages ../../../../data-packages `
  --base-url https://inventory.metanull.eu
```

The dataset scope is hardcoded — this exporter is single-purpose and takes
no scope arguments: it always exports the project its instance file names to
`output/baroqueart/` as `@museumwnf/baroqueart-data`. Image URLs in the
exported JSON are built from
`BASE_URL` in `.env` (or `--base-url`). `--publish` writes the
export, with the next patch version, into a data-packages checkout; merging
the pull request that carries it publishes the version. (`--package-version`
is optional — omit it to auto-increment instead; see
[`NPM_PUBLISH.md`](NPM_PUBLISH.md).)

## What it exports

One JSON file per entity type, plus a manifest and per-language translation
files, written to `output/baroqueart/`:

| File                                      | Exporter             | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest.json`                           | `ManifestExporter`   | Metadata about the export itself (project UUIDs, generated-at timestamp, available languages); `site` (languages and names). No legacy project code. Also `projects`: one entry per referenced project UUID, with a per-language name and the three URL columns (epic #1727 phase 2, additive)                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `languages.json`                          | `LanguageExporter`   | Language reference data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `countries.json`                          | `CountryExporter`    | Country reference data + translations; `code` and `iso2` are the ISO 3166-1 alpha-2 code of the ISO-3 id (no legacy code)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `timelines.json` / `timeline_events.json` | `TimelineExporter`   | Per-country BAR timelines and their events                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `partners.json`                           | `PartnerExporter`    | Museums/institutions + translations + images. One shape across every dataset (museumwithnofrontiers/inventory-app#1699): `level`/`parent_id`/`project_uuids`, plus `item_count`/`featured`; translations carry `address` (free text) and, when set, the structured `address_line_1`, `address_line_2`, `postal_code`                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `items.json`                              | `ItemExporter`       | Items (objects/monuments), with images (each with its `picture_type` from the global Picture type tag: `plan`, `security`, or null for a photo; ordered as legacy did, photos first, then plans, then the rest, each by number), tag links, related-item links (only the site's own: links in its projects' contexts, the default context, or none — `../shared/link-context.mjs`); monument details are embedded as `details[]` on the parent monument, never as top-level rows (#1515 — the legacy site only ever showed them inline as "Special Features"); legacy's "Related exhibition trails" as `exhibition_trails`, the Travels trails the item is an entry of, each with its page on the Travels site (`src/core/exhibition-trails.ts`; not in a mini-site package) |
| `collections.json`                        | `CollectionExporter` | Collections (project, exhibitions root + exhibitions), with images and item membership                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `glossary.json`                           | `GlossaryExporter`   | Glossary terms used by BAR content + translations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `translations/<entity>.<lang>.json`       | (several)            | Per-language translation fields, lazy-loadable separately                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

There is deliberately **no `dynasties.json`** (see above).

Links to the old MWNF sites ship already on the new sites (pass 12): every
legacy address of a site that has a new one, in any file (the manifest's
project `site_url`, `related_database_url` and `artistic_introduction_url`,
links inside texts and fields), is written as that site's new address,
`<origin>/#<route>`, through `shared/new-site-links.mjs` and viewer-core's
`legacy-addresses` table, as the dxa and Explore packages do. Any other link
(an address the table has no route for, `www.museumwnf.org`) ships as it is. A mini-site's package is written the same way.

Every JSON file is also written gzip-compressed (`.json.gz`) alongside the
plain version — the compressed copies aren't part of the npm package (see
below) but are there for CDN/static-hosting use.

### Project scoping

The export is scoped with inventory ids only (`Database.resolveSiteScope`):

- the project is the UUID in `../instances/baroqueart.json` (`project_ids`);
- its context is the project's `context_id`, used to read the project's own
  texts and to exclude Explore-context translations;
- the collection that represents the project (its names in
  `manifest.site.names` and `manifest.projects`) is the one collection of
  that context with no parent.

Other scoping rules, all on inventory concepts:

- a collection marked Draft, and everything under it, is left out (legacy's
  `show = 'n'` is no longer read);
- a monument detail belongs to the item its `parent_id` names; a detail with
  no exported parent is dropped with a warning (no legacy-key recovery);
- an item's "Related exhibition trails" are the trails under the Travels
  root (purpose `travels-root`), in their display order;
- the galleries that also show an item are the children of the root
  collections in the context of the `galleries-root` collection;
- a placement's picture is its picture item, or else its **Picture shown**
  (`collection_item.picture_item_id`);
- a placement's description and a collection's introduction ship under the
  keys the site reads (`detail_justification` → `justification`,
  `intro_text`) whatever the record's legacy key;
- an item's `short_description` is its own text's Short description field
  (legacy `description2`, decision A1); no other context's text is read;
- every text field is read from the model's own column, under the package's
  field name (pass 8): an item text's columns (`itemColumnFields`, e.g.
  `region` → `province`, `scribe` → `scriber`, `image_rights` → `copyright`,
  `catalogue_link` → `catalogue_holding_link`), a monument's contact from its
  visit information, a picture's photographer and credit (`pictureCredits`),
  a partner's contacts (`partner_contacts`) and featured flag
  (`partners.featured`), a placement's texts (`collection_item_translations`)
  and a collection text's introduction (`introduction` → `intro_text`). No
  legacy key is put back into `extra` first (`../shared/` legacy paths are
  not called), and no instance file setting is read. What is left in a
  text's `extra` is the inventory's (ADR 006): an object's binding
  description, an exhibition's introduction header, a partner's region.

### Site fields

What the site used to work out for itself ships ready, added by
`SiteFieldsExporter` (the last step) to the records the other exporters
wrote, never from a legacy key (`src/core/site-fields.ts`):

| Field               | On              | What it is                                                                                                                                                                                                                   |
| ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sort_rank`         | `items[]`       | The Permanent Collection order, 1 first: start date (none first), then the MWNF reference (letters, then number), then the id. Legacy broke ties within a start year by its own key; this breaks them by the MWNF reference. |
| `holder_partner_id` | `items[]`       | The partner the holder text links to; null for an associated partner (legacy gave no link).                                                                                                                                  |
| `on_display_in`     | `items[]`       | `[{ exhibition_id, theme_id, url }]`: the first page of each exhibition and theme that places the item, linked on the exhibition's mini-site (`url` null without one).                                                       |
| `url`               | `collections[]` | Under the exhibitions root: an exhibition's mini-site home, a theme's first page, a page. Null elsewhere. The addresses come from the mini-site instance files (`../instances/baroqueart-*.json`).                           |
| `item_ids`          | `partners[]`    | A museum's objects, an institution's monuments, in `sort_rank` order.                                                                                                                                                        |
| `profile_languages` | `partners[]`    | The partner's languages whose text has a description.                                                                                                                                                                        |
| `lists_about`       | `partners[]`    | Whether the Partners lists give the partner an About tab: false for a "Further Associated" entry.                                                                                                                            |
| `export_filename`   | `items[]`       | The base name of the record's Word file, `<type>_<id>`; the site adds `_<language>.doc`.                                                                                                                                     |
| `show_country`      | `items[]`       | Whether the record's place is printed with its country: false for legacy's Jerusalem rule (`../shared/no-country.mjs`). True for every Baroque Art record today.                                                             |
| `has_timeline`      | `items[]`       | Whether the record's country has timeline events, so the sheet offers the timeline window.                                                                                                                                   |
| `facet_province`    | `items[]`       | The Province facet's value: the record's English province (legacy listed the English one in every language).                                                                                                                 |
| `citation_writers`  | `items[]`       | The citation's writers, as the English text names them (legacy's citation always did).                                                                                                                                       |

Each language's item texts (`translations/items.<lang>.json`) gain ready lines, each only when it has a value:

| Field           | What it is                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place_line`    | The location and the province without their ending period or line breaks, then the country's name in that language (else English), when `show_country` is true. |
| `artist_line`   | The artist, then the life data in brackets after a no-break space, as the sheet printed it: `Name (1660, Chemnitz-1736, Augsburg)`.                             |
| `patrons_shown` | A monument's patrons, else its first owner.                                                                                                                     |
| `catalogue_url` | The record's catalogue entry, without its ending period.                                                                                                        |

Two more ready parts:

- `partner_lists.json`: the Partners pages' lists, `{ museum | institution: { <lang>: [{ label, main: [{ id, label }], associated: [{ id, label }] }] } }`. Partners of level `partner` with an English name, grouped by English country name and, when the page language's text (else the English one) has a region, by region; each "name, city" in English, in legacy's folded order; under each group its members' associated partners, the "Further Associated" entries by name alone, last.
- `manifest.site.period` (`{ start: 1500, end: 1800, step: 25 }`, the Permanent Collection's date steps and the Timeline's open period) and `manifest.site.timeline` (`{ countries, countries_with_objects, years: { <country>: [first, last] } }`, from the events' `year_from`).

A mini-site's package (`--minisite`) gets its own ready fields from `MinisiteFieldsExporter` (`src/minisite/fields-exporter.ts`), the last step there:

- `items[].export_filename` and `items[].show_country`, as above;
- each collection text's `intro_text`, `intro_header` and `exhibition_credits` under their own names, and `title_placeholder: true` for the importer's placeholder titles ("Theme 5", "Artintro Page 15"). The text's `extra` is not shipped;
- `manifest.site.parent.url`, the parent site's address, and `manifest.site.curators`, `[{ partner_id, url }]`: the instance file's partners, each with its partner page on the parent site. Both come from `../instances/` through `../shared/sites.mjs`.

Every record keeps its `backward_compatibility` for comparison; no site logic reads it. Collections, partners and countries ship it as `null`.

No legacy key is read. `manifest.site.languages` are the languages the site
offers its interface in, from the instance file's `languages` (legacy offered
English only; Reformation English and Italian). The main site's
`manifest.site.record_languages` lists the languages its records are written
in, which the Database search offers, as legacy's search-language list did.

## Configure

```bash
cp .env.example .env
# edit .env
```

- `DB_*` — the inventory database to read from (same variables/meaning as
  the [importer](../../importer/README.md)'s target-DB connection — point this
  at a tunnel or a local dev DB interchangeably, since the exporter only ever
  reads)
- `BASE_URL` — prepended to image paths in the exported JSON (defaults to
  `./images`, relative to wherever the JSON is served from)
- `DATA_PACKAGES_DIR` — the data-packages checkout `--publish` stages into
- `PACKAGE_AUTHOR` / `PACKAGE_LICENSE` / `NPM_REGISTRY` — npm package
  metadata and the registry asked for the latest version, only used with
  `--publish`

## Usage

```bash
npm run export -- [options]
```

```bash
# Standard export
npm run export -- --force

# Custom output location and image base URL
npm run export -- --force --output-dir /tmp/export --base-url https://cdn.example.com/storage

# Export and stage the package, with the next version, into data-packages
npm run export -- --force --publish --data-packages ../data-packages --base-url https://inventory.metanull.eu
```

| Option                       | Description                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `--force`                    | Overwrite the output directory if it already exists (refuses to run otherwise)                               |
| `--output-dir <path>`        | Base output directory (default: `output`, relative to cwd)                                                   |
| `--base-url <url>`           | Base URL prepended to image paths (default: `BASE_URL` env var, then `./images`)                             |
| `--publish`                  | Stage the export, with the next version, into the data-packages checkout for its release workflow to publish |
| `--data-packages <path>`     | The data-packages checkout (default: `DATA_PACKAGES_DIR` env var)                                            |
| `--package-version <semver>` | Set an explicit version instead of auto-incrementing                                                         |
| `--npm-registry <url>`       | The registry asked for the latest published version (default: `NPM_REGISTRY` env var, then npmjs)            |

See [`NPM_PUBLISH.md`](NPM_PUBLISH.md) for the full publishing workflow —
versions, package structure, how data-packages publishes,
and the consumer-side install/import story.

## How this fits together

```
inventory-app DB
      │  (exporter reads directly — no API involved)
      ▼
scripts/exporters/baroqueart  ──--publish──▶  data-packages: packages/baroqueart-data
                                              │  pull request merged: release workflow
                                              ▼
                                              @museumwnf/baroqueart-data (npmjs)
                                              │  npm install
                                                       ▼
                                                 any consumer
```

The exporter and its consumers are decoupled entirely through the published
package — a consumer never talks to the exporter or the database, it just
depends on whatever version of the data package it installs. A routine
content update is one re-export with `--publish --force` and one merged pull
request in data-packages; consumers pick the new version up on their own
schedule.

## Troubleshooting

**`Output directory already exists`** — pass `--force` to overwrite it, or
pick a different `--output-dir`.

**Export completes with `EXPORT COMPLETED WITH ERRORS`** — one or more
exporters failed independently (the CLI continues through all exporters
regardless, then reports every failure at the end); `--publish` is skipped
entirely if any exporter errored. Check the per-exporter error line in the
final summary for which one failed and why.

**`collections.json` is missing the exhibitions root** — the importer's
`project-exhibition-root-keying` step has not been run against this database
yet; run `npm run import -- --only project-exhibition-root-keying` from
`scripts/importer` (after verifying the `.env` target) and re-export.

**`--publish` refuses to start: "is not a checkout of museumwithnofrontiers/data-packages"** — see [`../docs/publishing.md`](../docs/publishing.md#troubleshooting).

**Database connection fails** — same `DB_*` variables and troubleshooting as
the [importer](../../importer/README.md#troubleshooting).

## Licence

The published package is Content of the MWNF Website under the
[MWNF legal notice](https://www.museumwnf.org/about/legal-notice) (story
museumwithnofrontiers/inventory-app#1690): `package.json`'s `license` defaults to
`SEE LICENSE IN LICENSE.md` (override with `PACKAGE_LICENSE`), the notice
text itself ships as `LICENSE.md` — a copy of the single shared
`scripts/exporters/docs/LICENSE.md.template` all seven exporters copy from,
so the terms cannot drift between packages — and `manifest.json` carries a
`rights` block (`rights_holder`, `terms_url`, `attribution`) a consuming
website reads to render a source credit.
