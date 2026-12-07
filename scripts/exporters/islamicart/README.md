# Islamic Art Exporter

Reads the `inventory-app` database directly and writes a set of denormalized,
static JSON files for public-facing frontends to consume — no API server, no
auth, no runtime database dependency. Optionally stages that output as the
public npm package `@museumwnf/islamicart-data` in
[data-packages](https://github.com/museumwithnofrontiers/data-packages), which
publishes it on npmjs for any consumer to install.

This exporter produces the Discover Islamic Art data-package (one exporter
per dataset lives under `scripts/exporters/<dataset>`).

## Run (TL;DR)

```powershell
cd scripts/exporters/islamicart
npm install                # first run only
npm run export -- `
  --force `
  --publish `
  --data-packages ../../../../data-packages `
  --base-url https://inventory.metanull.eu
```

The site is named by inventory ids, not legacy keys: the exporter takes no
scope arguments and reads its instance file,
[`../instances/islamicart.json`](../instances/islamicart.json)
(`src/core/site-instance.ts`). It always exports the projects Discover Islamic
Art **and** Explore Islamic Art Collections together as
`@museumwnf/islamicart-data`; they are one dataset, and the instance file
lists both (`project_ids`, the primary one first, which is what
`manifest.json`'s `projectIds` lists).

What the file names, and what the exporter reads from it (pass 1 of the
legacy-free exporter):

| Field | Read for |
|---|---|
| `project_ids` | the items, partners' projects, the project names (`project_translations`) |
| `root_collection_ids` | one per project, in the same order: the site's collections are these and every collection below them (`src/core/site-tree.ts`); collections, timelines and glossary are scoped to that tree, and the partners to their participations on the roots |
| `languages` | the ISO 639-3 ids the language switcher may offer (`manifest.site.languages`), where the items carry them. Pass 8: only these languages ship; a text in another language (Hebrew, Czech…) is left out of every file |
| `thematic_gallery_root_ids` | an item sheet's Thematic Galleries: the children of these collections that place the item |
| `travel_books_project_id` | the project whose publications are the "Related MWNF Travel Book" |
| `dynasty_glossary` | ship the glossary terms the dynasty texts link |

The exporter computes on ISO 639-3 / ISO 3166-1 alpha-3 ids; the two-letter
codes in the package (`code` of a country, the language keys) are derived
from them when the files are written.

Image URLs in the exported JSON are built from `BASE_URL` in `.env` (or
`--base-url`). `--publish` writes the export, with the next patch version,
into `packages/islamicart-data/` of a data-packages checkout; merging the pull
request that carries it publishes the version. `--package-version` is
optional — omit it to auto-increment the patch version; see
[`NPM_PUBLISH.md`](NPM_PUBLISH.md).

## What it exports

One JSON file per entity type, plus a manifest and per-language translation
files, written to `output/islamicart/`:

| File | Exporter | Contents |
|---|---|---|
| `manifest.json` | `ManifestExporter` | Metadata about the export itself (project ids, generated-at timestamp, available languages; no legacy project keys) and `site` — the languages the items carry, in switcher order with native labels, and the project's name per language: what the website reads before it mounts. Also `projects`: one entry per referenced project UUID, with a per-language name and the three URL columns (epic #1727 phase 2, additive) |
| `languages.json` | `LanguageExporter` | Language reference data |
| `countries.json` | `CountryExporter` | Country reference data + translations |
| `dynasties.json` | `DynastyExporter` | Dynasty reference data + translations Pass 3 (`SiteFieldsExporter`): `sort_rank` (the order they rose: `from_ad`, undated last), `object_count`, `monument_count` |
| `timelines.json` | `TimelineExporter` | Timelines and their events Pass 3: each event's `sort_rank` (first year, then its order) |
| `partners.json` | `PartnerExporter` | Museums/institutions + translations + images. One shape across every dataset (museumwithnofrontiers/inventory-app#1699): `level`/`parent_id`/`project_uuids`, plus `item_count`/`featured` Pass 3: `is_further_associated` (legacy's "Further Associated Museums" entries, by English name) |
| `items.json` | `ItemExporter` | Items (objects/monuments/details), with images (pass 8: the photos by number, then the plans by number, as legacy's sheet listed them, so the record's main picture comes first; each image's `picture_type` is its Picture type tag, `plan`, or null for a photo), dynasty/tag links, related-item links (`related_items`: the item's own links only, those in the site's contexts, the default context or none (`shared/link-context.mjs`); another family's links, such as Explore's records of one monument, are left out: a link's context is the editorial use it was made for, and legacy never showed them. Pass 6: 33 Explore links on 13 monuments dropped, 5,202 to 5,169), and legacy's "Related MWNF Travel Book": `travel_book`, the first IAM publication of the item's country with its page on the Publications site (`src/core/travel-books.ts`, D-P10; not in a mini-site package). Also `sort_key` (the item's position in the catalogue order: start date, none first, then project, country, holder and name; `src/core/order.ts`), `thg_galleries` (`[{ id, name, names }]`: the THG galleries placing the item, `name` its English name, `names` its name in each language it has, pass 6) and `export_filename` (the Word export's base name: type and id; `src/core/site-rules.ts`). Added last by `SiteFieldsExporter` (main package only, `src/core/site-fields.ts`): `holder_partner_id` (the partner an object's holder links to; null for an associated partner and on a monument) and `on_display_in` (`[{ exhibition_id, theme_id, url }]`: each exhibition page placing the item, once per exhibition and theme, `shared/minisite-links.mjs`) |
| `collections.json` | `CollectionExporter` | Collections (exhibitions/themes/galleries), with images and item membership Pass 3: `url`, an exhibition's, theme's or page's address on its mini-site (and the Artistic Introduction's), from the mini-site instance files (`shared/minisite-links.mjs`); null elsewhere |
| `glossary.json` | `GlossaryExporter` | Glossary terms + translations |
| `translations/items.<lang>.json` | `ItemExporter` | Per-language item translation fields, lazy-loadable separately from `items.json`; `credit_ids` lists the credited people's ids per role, in the order their names print Pass 3: `dynasty_line` (the sheet's Period / Dynasty line: the free text without its ending point, else the linked dynasties' names in that language) and, on a monument, `patrons_line` (patrons, else original owner). `description` and `short_description` are the item's own translation's columns, as written (decision A1: legacy description2 is `short_description`; no other context's text is read). A language with only the short text has no `description`; the site then shows the short text as the Description |
| `authors.json` | `ItemExporter` | The credited people: id, name, first and last name, Arabic spelling (not in a mini-site's package). Pass 6 (N6): the sheet credits the linked Author records, as legacy Discover Islamic Art printed them (`database_item.php`: the authors table's names, the original-script name on Arabic pages, the CV beside the name). That shows a curatorial record, so it is not display text rebuilt from links (ADR 006 rule 2). The as-written credit columns are not shipped as a fallback. The name's casing (Firstname LASTNAME) is the site's presentation |
| `translations/authors.<lang>.json` | `ItemExporter` | Each such person's biography (`curriculum`) in each language it has one, shown beside the credited name |
| `translations/collections.<lang>.json` | `CollectionExporter` | Per-language collection translation fields: `introduction`, `subtitle` and `exhibition_credits` under their inventory names (pass 6: `extra` no longer repeats the introduction and subtitle; the credits copy in `extra` stays). A placement's `caption` per language is built from its texts (`collection_item_translations`), with the description as `justification`. A mini-site's `manifest.site.parent` carries `url`, the parent site's address from its instance file |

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

The export is scoped by inventory ids from the instance file (`project_ids`,
`root_collection_ids`; see above), never by legacy keys. The projects' contexts
select the item translations read: each item has one translation per language
in its own project's context, holding both its `description` and its
`short_description` (legacy description2, decision A1).

## Configure

```bash
cp .env.example .env
# edit .env
```

- `DB_*` — the inventory database to read from (same variables/meaning as
  the [importer](../importer/README.md)'s target-DB connection — point this
  at a tunnel, a local dev DB, or [import-tool](../import-tool/README.md)'s
  `local-mysql` interchangeably, since the exporter only ever reads)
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

| Option | Description |
|---|---|
| `--force` | Overwrite the output directory if it already exists (refuses to run otherwise) |
| `--output-dir <path>` | Base output directory (default: `output`, relative to cwd) |
| `--base-url <url>` | Base URL prepended to image paths (default: `BASE_URL` env var, then `./images`) |
| `--publish` | Stage the export, with the next version, into the data-packages checkout for its release workflow to publish |
| `--data-packages <path>` | The data-packages checkout (default: `DATA_PACKAGES_DIR` env var) |
| `--package-version <semver>` | Set an explicit version instead of auto-incrementing |
| `--npm-registry <url>` | The registry asked for the latest published version (default: `NPM_REGISTRY` env var, then npmjs) |

See [`NPM_PUBLISH.md`](NPM_PUBLISH.md) for the full publishing workflow —
versions, package structure, how data-packages publishes,
and the consumer-side install/import story.

## How this fits together

```
inventory-app DB
      │  (exporter reads directly — no API involved)
      ▼
scripts/exporters/islamicart  ──--publish──▶  data-packages: packages/islamicart-data
                                                       │  pull request merged: release workflow
                                                       ▼
                                             @museumwnf/islamicart-data (npmjs)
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

**Content missing from the package (e.g. the "Explore Islamic Art
Collections" project or its partners)** — the installed
package predates the exporter's fixed two-project scope and was exported
with Discover Islamic Art only; check `manifest.json`'s `projectIds` (must
list both projects of `instances/islamicart.json`) and re-export/republish.

**`Output directory already exists`** — pass `--force` to overwrite it, or
pick a different `--output-dir`.

**Export completes with `EXPORT COMPLETED WITH ERRORS`** — one or more
exporters failed independently (the CLI continues through all exporters
regardless, then reports every failure at the end); `--publish` is skipped
entirely if any exporter errored. Check the per-exporter error line in the
final summary for which one failed and why.

**`--publish` refuses to start: "is not a checkout of museumwithnofrontiers/data-packages"** — see [`../docs/publishing.md`](../docs/publishing.md#troubleshooting).

**Database connection fails** — same `DB_*` variables and troubleshooting as
the [importer](../importer/README.md#troubleshooting); this exporter has no
`validate` command of its own, so a quick `--force` export against a small
single project is the fastest way to confirm connectivity.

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
