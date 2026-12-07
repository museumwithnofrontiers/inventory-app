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
  entries also carry `extra.bibliography` (per language). Only the `extra`
  keys the site reads are exported (pass 8, N11): an event's own `extra`
  (`ongoing`) and an event item link's `extra` (legacy's `sh_hcr_image_texts`
  captions, which no legacy page showed) are not.
- **Project chronology** — legacy's Chronology (the MWNF activity tree
  `act_activities` 351) is the timeline bound to the project's root
  collection (no parent): its `extra` carries the root activity's `title`
  and `subtitle`, and its events' translations the other legacy columns
  (`subtitle`, `organisers`, `coorganisers`, `sponsors`, `remarks`,
  `rea_cities`, `rea_countries`) in `extra`, each its own field.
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
  `catalogue_references` from their columns. Their legacy keys (`description2`,
  `third_name`, `archival`, `holding_institution_org`, `notice_c`,
  `province`, `linkcatalogs`) no longer ship. `second_name` stays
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

### Pass 3: columns, not legacy keys

- **Item texts** ship every column under its own name (`materials`,
  `dynasty`, `history`, `keywords`, `artist`, `artist_birth_date`,
  `artist_birth_place`, `artist_death_date`, `artist_death_place`,
  `artist_period_of_activity`, `workshop`, `scribe`, `patrons`,
  `architects`, `notice`, `external_sources`, and the pass-1 ones). No column
  goes back under a legacy key in `extra` first, and only the keys no column
  holds are read from `extra` (`structured_bibliography`,
  `country_id_present_days`, `responsible_institution_org`, and `name2`,
  the "Also known as" shipped as `alternate_name`). `copyright` is the
  text's `image_rights` column, and `monument_contact` the item's visit
  information (shared `withVisitInformation`), as before. The names
  viewer-core's shared sheet still reads (`artist_birthdate`,
  `artist_birthplace`, `artist_deathdate`, `artist_deathplace`,
  `period_activity`, `scriber`, `second_name`) ship beside them, from the
  same columns. `second_name` is the `alternate_name` column (a Sharing
  History text's second name, B7).
- **Collection texts** ship `subtitle`, `introduction`, `duration`,
  `cover_caption` and their credits (`curated_by`, `source_text_author`,
  `exhibition_credits`…) under their own names, beside `extra`.
- **Not read any more:** a collection image's `extra.link`, a partner
  picture's credits in `extra`. `manifest.projectKeys` names the site
  (`sharinghistory`), not the legacy project key.
- `backward_compatibility` still ships on items, partners and collections,
  for comparison; nothing reads it.
- No text is invented (pass 6): a record with no text in a language has none
  in that language's file, with no English or internal name standing in, and
  no National Context title is written (the site shows the country's name).
  No legacy setting ships: `manifest.site.legacy_url` and
  `translation_extra.legacy_exhibition` are gone.
- No legacy restore (pass 6): a collection text's columns ship only under
  their own names (`subtitle`, `introduction`, `duration`, `cover_caption`),
  not back under legacy keys in `extra` (`intro_text`, `cover_images` …); the
  history pages' `image_captions` and the profiles' `map_descriptions`, which
  the shared helper rebuilt by legacy key, are each image's `texts`; and no
  `legacy_exhibition.show` flag (a draft is `published: false`).

### Pass 8: own links only, read keys only

- **Related items follow the link-context rule (N10):** `items.json`
  `related_items` holds only the links made in Sharing History's own
  contexts, in the default context, or with no context
  (`shared/link-context.mjs`). Explore's and the thematic galleries' links on
  the same records are theirs; legacy's own tables of related records
  (`rel_object_objects`, `rel_object_monuments`) are empty, so today no
  Sharing History item has a related item.
- **Partner texts** are read in Sharing History's contexts or the default
  context, an own-context text replacing the default one in its language.
- **Timeline `extra` (N11):** see "Permanent Collection timelines" and
  "Project chronology" above (`TIMELINE_EXTRA_KEYS`,
  `EVENT_TEXT_EXTRA_KEYS` in `timeline-exporter.ts`).

### Ready-made fields (pass 3)

What the sites used to work out from raw records, worked out once by the
exporter (`src/exporters/package-finisher.ts`, which runs last and reads the
files the other exporters wrote). All additive.

| File | Field | Meaning |
|---|---|---|
| items.json | `sort_key` | 1..n: by country id, then `mwnf_reference` in natural order (digits as numbers), then id |
| items.json | `bibliography` | `{ <language code>: string[] }`, the structured bibliography every text of the item carries |
| items.json | `on_display_in` | `[{ exhibition_id, theme_id, at }]`: the exhibitions, themes and chapters that place the item with a confirmed relation (curator_status not 'N'), a chapter as its theme, a National Context page as the exhibition's `'introduction'`; `at` is `'introduction'` or `{ theme, page }` on the mini-site, numbered over the siblings titled in English (page 0 = overview) |
| translations/items.&lt;lang&gt;.json | `tile_dates`, `location_line`, `place_line`, `holder_line`, `caption_place` | display lines, each part without line breaks or a final full stop: dates + dynasty; location + region + country; location + country; an object's holder; the mini-site caption's place (object: holder, location, present-day country, country; monument: location, present-day country, country) |
| collections.json | `level`, `children` | the published exhibition tree under the exhibitions root: `exhibition`, `theme` or `chapter`, and each node's children in order (no unpublished exhibition, no National Context page) |
| translations/{countries,partners,collections}.&lt;lang&gt;.json | `sort_key` | the rank of the name (title) in that language, accents and case folded as MySQL's utf8_general_ci; a record with no name in that language is ranked by its English name, and one with neither comes last (ties by id) |
| countries.json | `has_timeline` | the country has timeline events |
| countries.json | `timeline_bibliography` | `{ <language code>: string[] }`: the bibliographies of all the country's timelines, each entry once, in folded text order (pass 6) |
| collections.json | `url` | on every node of the published exhibition tree: the page's address on its exhibition's mini-site (`<origin>/#/`, `<origin>/#/theme/<n>[/<page>]`), the origin from the instance files (`shared/sites.mjs` `minisiteOrigins`); absent for an exhibition without a mini-site, and on the mini-site packages (pass 6) |
| items.json | `on_display_in[].url` | the same address for each place (pass 6) |
| manifest.json | `sections` | `{ exhibitions, historical_profiles, historical_background, topics }`: the id of each tree's root, so a site never matches `purpose` codes (pass 6) |
| collections.json | `images[].id`, `images[].texts` | each collection image's id, and its own texts `{ <language code>: { caption, name, date, museum, location } }` (the Historical Profiles' map captions, the history pages' picture lines), only the fields that hold one (pass 6) |
| mini-site manifest.json | `site.parent.profiles` | `[{ country_id, collection_id, page_id, names }]`: the parent site's Historical Profiles in its order (display order, then internal name), each with its first page and its country's name in the languages it has one (pass 6) |
| timelines.json | `kind`, `gallery_collection_id` | `political` (no published exhibition) or `thematic`; the exhibition whose placements the timeline gallery lists |
| timelines.json | `extra.bibliography` | keyed by language code (was by language id) |
| timeline_events.json | `sort_key`, `pictures` | by start year, then date; `[{ url, item_id }]`, the event's own pictures then its items' first pictures |
| translations/timeline_events.&lt;lang&gt;.json | `date_label`, `picture_captions` | "from - to" (one date when they match); a caption per picture: the item relation's justification in that language, else the picture's caption, else empty (the exporter writes no text a record does not hold) |
| partners.json | `listed`, `items_kind` | in the partner list: a name in English and a country; what "View objects/monuments" opens (objects when it holds searchable ones, else monuments, else null) |
| mini-site collections.json | `slots` | `[{ position, variants }]`: the page's picture slots by position, one per main view (variant 1), `variants` being indexes into the collection's `items`, main view first; only placements with a picture the curator approved |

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
