# Collection site exporter

Exports what the inventory holds for **one collection tree**, under the
model's own names, for a website built from the inventory's own concepts
only ([#2727](https://github.com/museumwithnofrontiers/inventory-app/issues/2727)).
It reads no legacy key, no legacy setting and no `extra`.

The site's runtime is the site's own code, never the package's: banner and
home picture, palette, chrome, sponsor logos, which language builds and pages
exist, partners it hides, its facets, its welcome popup.

> **Status.** An instance file of kind `collection` in `../instances/` is
> exported, and with `--publish` staged, by `docker-entrypoint.sh all` like
> any other site (plan step 5). The rules below are #2727's recommendations,
> taken as working assumptions. Its D1, a model-shaped package read by the
> viewer, is replaced by the writer stage below.
>
> It was tested on a brand-new exhibition, made through the app's models on a
> throwaway copy of the database, with new collections, items, partners, a
> timeline and links. The readiness check found every gap planted in it.

## Run

```bash
# on the exporter service, which reads the staging database
docker compose --profile jobs run --rm exporter collection-site --instance <slug> --base-url https://inventory.metanull.eu
# … and stage the package into ../data-packages for its release workflow
docker compose --profile jobs run --rm exporter collection-site --instance <slug> --base-url https://inventory.metanull.eu --publish
```

`--instance` takes a name of `../instances/` or a path
(`examples/the-hijaz-railway.json`). `--publish` stages the exhibition
contract (not the model package) into the data-packages checkout
(`--data-packages`, default `DATA_PACKAGES_DIR`), one patch above the later
of what data-packages and npm hold, or nothing when it is unchanged. A package
npm has never seen is published the first time by hand, by someone logged in
to npm (data-packages' `scripts/publish.mjs --first`); the export says so.

The package is written to `output/<slug>/`, and the exhibition contract made
from it to `output/<slug>-exhibition/` (see [Writer stage](#writer-stage)).
The instance file holds exactly
`kind` (`"collection"`), `slug`, `name`, `collection_id` and `package_name`.
Any other field is refused, because it would be a site setting.

## Rules

| | Rule |
|---|---|
| R1 | The site is the instance's collection and every collection below it. A draft collection is left out together with its subtree. |
| R2 | Members are the items placed anywhere in the tree. A placed picture or detail stands for its object or monument. A member ships with its pictures and details. |
| R3 | An item's text, per language, comes from the first context that has one: the site's context, then the item's Project's context, then the context of its home collection (`items.collection_id`, a picture's or detail's taken from its parent; where a Travels monument keeps its texts), then the Default Context. Each text records its `context_id`. |
| R5 | Partners are the holders of members, plus the tree's `collection_partner` rows as stored (`level`, `visible`, `parent_partner_id`). A partner's texts follow R3's order, with its own Project in the middle. |
| R6 | Timelines are those whose `collection_id` is in the tree. |
| R7 | Links are the tree's and the items' `links`, one entry each, as stored. |
| R8 | An item link ships when its source ships and its context is one that R3 reads the source's texts from. A target outside the site ships as a reference in `outside_items.json`. |

Drafts never ship: the shared `drafts.mjs` filters them out, and the export
fails if a draft item's id appears in any file it wrote.

## Readiness check

```bash
npm run check -- output/<slug> [--languages eng,fra]
```

The check reads an exported package and lists what an exhibition website
would lack, using the model's facts only. It writes the list to
`output/<slug>.readiness.json` and prints a summary. Each finding is one of:

- `error`: a page can't be built. Examples: a collection or member without a
  title or name in a site language, placements with no or duplicate order,
  a member with no image.
- `warning`: the page is built but visibly lacks something. Examples: no
  description, no holder, no Project.
- `info`: worth knowing. Examples: no dates, no country, no cover.

A site's languages are those given with `--languages` (inventory language
ids), or else the languages its root collection has a title in. English
(`eng`) is always checked: it is the platform's base language, and the
exhibition viewer hides a record with no English text. `--languages` without
`eng` is an error.

## Writer stage

```bash
npm run exhibition -- output/<slug> [--output <dir>]
```

`npm run export` runs it after the export. It reads the package below, never
the database, and writes the **exhibition contract** that the exhibition
viewer reads, as specified in
[`../docs/dxa-exhibition-data-package.md`](../docs/dxa-exhibition-data-package.md#legacy-free-producer-collection-site)
(decision of 2026-11-30, #2727: one contract, two producers).

- **Codes.** Every selection works on the inventory's three-letter ids.
  Languages are written as ISO 639-1 (`eng` → `en`) and `countries.code` as
  ISO 3166-1 alpha-2 (`jor` → `jo`), through
  [`../shared/iso-codes.mjs`](../shared/iso-codes.mjs). No legacy code is read.
- **English** is the viewer's base language: a root with no English title is
  refused.
- **The tree.** The About node is the root (`display_order` 1), with the items
  placed on the root as its pictures; the root's children are the themes
  (2, 3…), their children the sub-themes (1, 2…). Pictures are numbered by
  placement order. A placed picture or detail links to its object; a placed
  object or monument stands for itself; a placement that names its picture
  shows that picture. Collections below a sub-theme are left out and logged.
- **Links.** Audio and video links become `media` (of the item, theme or
  root); the root's other links become `related_content.json`, with
  `category` the link type. Item links become `related_items` and the related
  pictures of each placement, in the links' display order (M1, pass 10),
  then in a stable order (related items: type, then English name).
- **Left out:** every `backward_compatibility`, and the site's runtime
  (banner and home picture, popup, timeline pages, hidden partners, sibling
  sites), which the site sets in its `exhibitionConfig`.

Until the viewer reads `source: 'site'`, a tag's `id` and the related-content
`category` (plan step 4), the site's timeline, the tag facets and the related
content groups don't show.

Links to the old MWNF sites ship already on the new sites (pass 12): every
legacy address of a site that has a new one, in any file (the manifest's
project `site_url`, `related_database_url` and `artistic_introduction_url`,
links inside texts and fields), is written as that site's new address,
`<origin>/#<route>`, through `shared/new-site-links.mjs` and viewer-core's
`legacy-addresses` table, as the dxa and Explore packages do. Any other link
(an address the table has no route for, `www.museumwnf.org`) ships as it is. Both the package and the exhibition contract are written so.

## Package

Each entity is one file, an array: `collections`, `placements`, `items`,
`partners`, `collection_partners`, `links`, `contributors`, `timelines`, `timeline_events`, `item_links`,
`outside_items`, `tags`, `dynasties`, `artists`, `authors`, `glossary`,
`glossary_spellings`, `projects`, `countries` and `languages`.

Texts go in `translations/<entity>.<language id>.json`: an object keyed by
record id, using the inventory's language ids (`eng`, `fra` …).

`manifest.json` holds:
- `format: "collection-site"` and `format_version`;
- the site's slug and name;
- the root collection and the site's context;
- the languages present;
- the static rights block.
