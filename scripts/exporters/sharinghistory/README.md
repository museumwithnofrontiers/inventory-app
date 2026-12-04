# Sharing History Exporter

Reads the `inventory-app` database directly and writes a set of denormalized,
static JSON files for public-facing frontends to consume — no API server, no
auth, no runtime database dependency. Optionally stages that
output as the public npm package `@museumwnf/sharinghistory-data` in
[data-packages](https://github.com/museumwithnofrontiers/data-packages), which
publishes it on npmjs for any consumer to install.

This exporter produces the Sharing History data-package (one exporter per
dataset lives under `scripts/exporters/<dataset>`).

## The SH data-package

The package is shaped by what the Sharing History dataset actually contains:

- **Scope** — the project the instance file
  [`../instances/sharinghistory.json`](../instances/sharinghistory.json)
  names in `project_ids` ("Arab World – Europe", the single real SH
  project), and its context (`projects.context_id`). No legacy key is read
  to find them. The manifest still lists the legacy project key `awe` in
  `projectKeys`, for the sites that read it until it is removed.
- **3-level exhibitions** — `collections.json` carries
  exhibition → theme → **subtheme** ("Chapter" in the legacy UI). The
  exhibitions root marker carries `purpose: "exhibitions-root"` (importer
  step `sh-exhibition-root-keying`; legacy key
  `mwnf3_sharing_history:sh_exhibitions:root:awe` kept as informational
  `backward_compatibility`).
- **`display_status` on items** — `'N'` marks the ~462 items legacy kept
  only to illustrate Historical Background / timeline pages; consumers must
  exclude them from database search and Permanent Collection browse (`'A'`
  is the default).
- **Dual justifications on collection items** — collection item entries can
  carry `justifications: {lang: {partner, curator}}` and `curator_status`,
  at exhibition, theme AND subtheme level (legacy's curator-vs-partner hover
  cards).
- **Permanent Collection timelines** — SH timelines are per
  (country × exhibition). Timelines bound to a Draft exhibition
  (`collections.draft`: exhibition 2 "Political Context", which legacy kept
  unpublished) are exported with `collection_id: null` — they are the project-level
  "Permanent Collection timeline" of the legacy site. `timelines.json`
  entries also carry `extra` (per-language bibliography), and
  `timeline_events.json` entries can carry `item_extras` (legacy per-item
  caption texts from `sh_hcr_image_texts`).
- **Project chronology** — legacy's Chronology (the MWNF activity tree
  `act_activities` 351) is the timeline bound to the project's root
  collection (no parent): its `extra` carries the root activity's own
  fields, its events their EU funding columns in `extra`, and their
  translations the other legacy columns (subtitle, place, organisers,
  sponsors, remarks) in `extra`, each its own field.
- **Historical Background / National Context** — exported as regular
  collections (children of the project collection); consumers resolve them
  via the `purpose` field (`historical-background-root` / `topics-root` /
  `historical-profiles-root` / `national-context`, #1505), never by parsing
  `backward_compatibility`.
- **Item translations spread their `extra`** — the SH importer stores a
  wider, item-type-dependent field set in `item_translations.extra`
  (archival, materials, artist + artist_* details, notices,
  monument_contact, external_sources, structured_bibliography, …); the
  translation files include all of them (dedicated columns win on
  collision).
- **No dynasty exporter** — SH has no dynasty entity (free-text field only).
- **Glossary** — SH content carries ~2,800 usage-scoped glossary spelling
  links.
- **Multilingual** — every translation present for the SH context is
  exported. In practice `en` is complete and `fr` a substantial partial
  (~16% of item texts); other languages are scraps.

## Run (TL;DR)

```powershell
cd scripts/exporters/sharinghistory
npm install                # first run only
npm run export -- `
  --force `
  --publish `
  --data-packages ../../../../data-packages `
  --base-url https://inventory.metanull.eu
```

The dataset scope is hardcoded — this exporter is single-purpose and takes
no scope arguments: it always exports the project its instance file names to
`output/sharinghistory/` as `@museumwnf/sharinghistory-data`. Image URLs in
the exported JSON are built from `BASE_URL` in `.env` (or `--base-url`). `--publish` writes the
export, with the next patch version, into a data-packages checkout; merging
the pull request that carries it publishes the version. (`--package-version`
is optional — omit it to auto-increment instead; see
[`NPM_PUBLISH.md`](NPM_PUBLISH.md).)

## What it exports

One JSON file per entity type, plus a manifest and per-language translation
files, written to `output/sharinghistory/`:

| File | Exporter | Contents |
|---|---|---|
| `manifest.json` | `ManifestExporter` | Metadata about the export itself (project keys, generated-at timestamp, available languages) and `site` — the languages the items carry, in switcher order with native labels, and the project name per language: what the website reads before it mounts. Also `projects`: one entry per referenced project UUID, with a per-language name and the three URL columns (epic #1727 phase 2, additive) |
| `languages.json` | `LanguageExporter` | Language reference data |
| `countries.json` | `CountryExporter` | Country reference data + translations |
| `timelines.json` / `timeline_events.json` | `TimelineExporter` | Per-(country × exhibition) SH timelines (+ Permanent Collection timelines with `collection_id: null`), events with images, item links and legacy captions |
| `partners.json` | `PartnerExporter` | SH partners (flat tiers via `level`: `partner` / `associated_partner`) + translations + logos + images. One shape across every dataset (museumwithnofrontiers/inventory-app#1699): `level`/`parent_id`/`project_uuids`, plus `item_count`/`featured` |
| `items.json` | `ItemExporter` | Items (objects/monuments), with `display_status` and `searchable`, images and `thumbnail_url`, media/documents, related-item links |
| `collections.json` | `CollectionExporter` | Project, exhibitions root, exhibitions → themes → subthemes, Historical Background and National Context collections — with images, item membership, justifications |
| `glossary.json` | `GlossaryExporter` | Glossary terms used by SH content + translations |
| `translations/<entity>.<lang>.json` | (several) | Per-language translation fields, lazy-loadable separately |

There is deliberately **no `dynasties.json`** (see above).

Every JSON file is also written gzip-compressed (`.json.gz`) alongside the
plain version — the compressed copies aren't part of the npm package (see
below) but are there for CDN/static-hosting use.

### Project scoping

The export is scoped to the project ids its instance file names
(`project_ids` in `../instances/sharinghistory.json`) — nothing else in the
database is exported. Each project's `context_id` gives the contexts, used
internally to filter item translations to the project's own context. The
site's root collection is the project's context's collection with no parent.

### Where the data comes from (pass 1, no legacy keys)

The exporter reads model fields, not legacy keys or legacy-shaped values:

- **Draft collections** — a Draft collection and everything under it keep
  titles and placements only, and a timeline bound to a Draft exhibition is
  the Permanent Collection timeline (`collections.draft`).
- **Placements** — captions and justifications come from the placement's
  texts (`collection_item_translations`), and a placement shows the picture
  its `picture_item_id` names.
- **Partners** — `featured` and `city` are the partner's own columns; the
  contact persons are its first two `partner_contacts`; other websites are
  its links.
- **Pictures** — the photographer and credit are the image's
  (`item_images`), or its own per language (`image_translations`) where it
  has them. A picture's `languages` are the languages of its texts.
- **Illustration-only items** — `display_status` is read from
  `sh_display_status` in the Sharing History text's `extra` (no column yet).
- **Texts under their model names** — an item text ships
  `short_description`, `original_name`, `archival_reference`,
  `holder_original_name`, `external_notice`, `region` and
  `catalogue_references` from their columns. The same texts still ship under
  their legacy keys (`description2`, `third_name`, `archival`,
  `holding_institution_org`, `notice_c`, `province`, `linkcatalogs`) until
  the sites read the new names; then the legacy keys go. `second_name` stays
  until `alternate_name` has one meaning.
- **Ready-to-display item fields** — `searchable` is false for an
  illustration-only item (`display_status` 'N'), and `thumbnail_url` is the
  item's first image.
- **Countries** — `code` is the ISO 3166-1 alpha-2 code derived from the
  country's ISO-3 id (`shared/iso-codes.mjs`); null for `xxx` and `zzz`.
- **Partner addresses** — a partner's translation ships `address_line_1`,
  `address_line_2` and `postal_code` where it has them.
- **Thematic galleries on a sheet** — the galleries under the galleries root
  (`purpose = 'galleries-root'`) and the exhibitions with a site of their own
  (instance files of kind `exhibition`).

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
scripts/exporters/sharinghistory  ──--publish──▶  data-packages: packages/sharinghistory-data
                                                  │  pull request merged: release workflow
                                                  ▼
                                                  @museumwnf/sharinghistory-data (npmjs)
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
`sh-exhibition-root-keying` step has not been run against this database
yet; run `npm run import -- --only sh-exhibition-root-keying` from
`scripts/importer` (after verifying the `.env` target) and re-export. The
same applies to `sh-exhibition-show-flag` (unpublished-exhibition filter),
`sh-item-display-status`, `sh-exhibition-item-justifications` and
`sh-partner-project-linker` (without the latter, `partners.json` is empty).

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
