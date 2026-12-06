# Instance files

An instance file is what turns a parameterised DXA exporter (`dxa-gallery`,
`dxa-exhibition`) into "the exporter for this one site". It replaces the
hardcoded legacy id, site slug and package name that a forked exporter used to
bake into its own source: with an instance file, no legacy id appears
anywhere in the exporters' code, and adding a new site is authoring a JSON
file, not copying a directory.

`docker-entrypoint.sh all` ([story #1922](https://github.com/museumwithnofrontiers/inventory-app/issues/1922))
reads every file here to build its batch plan — including the `kind:
"standalone"` files below, which exist only for that batch and are never read
by `dxa-gallery` or `dxa-exhibition` themselves.

A `kind: "minisite"` file is one of the sites a standalone virtual museum
carried inside it on legacy — a Discover Islamic Art virtual exhibition, say —
now a website of its own. See [Mini-sites](#mini-sites) below.

For a `gallery`/`exhibition` site, authoring an instance file is one step of
a larger procedure — see
[`docs/deployment/new-website.md`](../../../docs/deployment/new-website.md)
for the full ordered recipe, from looking up the legacy collection to a
live, discovered site.

## Naming

One file per site, named `<slug>.json`, where `<slug>` is the site's own
slug — the value used for the output directory, the data-package name and
`manifest.site.key`. It is passed to the exporter with `--instance <slug>`
(a bare name, resolved against this directory) or `--instance <path>` (any
path containing a `/` or `\`, or ending in `.json`, used as-is).

A `<slug>.md` next to a `<slug>.json` is that site's note: legacy scope,
membership and borrowed-record reasoning, gaps, decisions and other
per-site quirks that do not belong in the shared exporter or its
specification doc. It is prose for humans, read by nothing at export time.

## Fields

- `kind` — which exporter this instance is for. `"gallery"` is read by
  `dxa-gallery`; `"exhibition"` is read by `dxa-exhibition`. Each of those two
  exporters refuses an instance file of the other kind, naming the exporter
  that should be used instead — a copy-pasted instance file must fail loudly,
  not export the wrong shape.

  `"collection"` is an exhibition made in the inventory's panel, with no
  legacy record behind it (#2727): read by `collection-site`, which writes
  the same exhibition contract as `dxa-exhibition` from the model's own
  data. Its file holds exactly `kind`, `slug`, `name`, `collection_id` and
  `package_name`; the site's own choices are the site's code. The sites rule
  (`shared/sites.mjs`) shows on it the objects and monuments placed in its
  tree, and the org site lists it as an exhibition.

  `"search"` is the global search site (`search.json`, M15, ADR 005): like a
  standalone file it names its `exporter` (`search`, which writes
  `@museumwnf/search-data` from every other site's items). It shows no item
  itself, and the org site lists it alone, in a group of its own.

  `"standalone"` is a third kind, read only by `docker-entrypoint.sh all`
  (never by `dxa-gallery` or `dxa-exhibition`, which know only `gallery` and
  `exhibition` — see below): it names a standalone exporter, one that makes
  exactly one package and keeps its own hardcoded scope in
  `src/cli/export.ts`. Those are the three forked exporters (`islamicart`,
  `baroqueart`, `sharinghistory`) that predate the instance-file design (see
  the *Why forked per dataset* section of `../README.md`), the galleries
  hub's `galleries`, `explore`, and M14's `publications` and `travels`. A
  `standalone` file carries `slug`, `name`, `exporter`, `package_name` and,
  for a site that is home to projects' records, `project_ids`, or, for a
  site whose items are a collection tree's, `item_scope` — no
  `collection_id`, since the exporter it names does not take `--instance` at
  all.
- `slug` — the site slug (`^[a-z0-9]+(-[a-z0-9]+)*$`). This is deliberately
  a separate field from the collection's own DB slug (see `collection_id`
  below): the two can differ, and conflating them would leak a legacy naming
  accident into the site.
- `name` — a non-empty display name for the site, used in the exporter's own
  console output.
- `collection_id` — the UUID of the `collections` row (type `gallery` or
  `exhibition`) this site is scoped to. This is the one field that replaces
  what used to be a hardcoded legacy id: the exporter resolves the collection
  by this UUID alone and never touches a legacy identifier. Required for
  `kind: "gallery"` and `kind: "exhibition"`; absent from a `standalone` file.
- `package_name` — the npm package name the export becomes
  (`^@museumwnf\/[a-z0-9-]+-data$`).
- `exporter` — `kind: "standalone"` only: the exporter directory name
  (`islamicart`, `baroqueart` or `sharinghistory`) that `docker-entrypoint.sh
  all` runs for this instance, with no `--instance` argument.
- `project_ids` — `kind: "standalone"` only, optional: the UUIDs of the
  projects whose records this site is home to (Discover Islamic Art: ISL and
  Explore Islamic Art Collections). Legacy's item sheet pointed at a record in
  its home database; `dxa-gallery` and `dxa-exhibition` write the slug into
  `manifest.projects`' `home_site`, so a gallery's sheet points at the record
  on this site and a website derives each project's source chip. A
  gallery or exhibition site uses `project_id` below instead. A project may
  be listed by one site only.
- `project_id` — `kind: "gallery"` or `kind: "exhibition"`, optional: the
  UUID of the project whose collection this site is (Carpets: Discover
  Carpet Art; Glass; each of the six online exhibitions). The gallery's own
  project, its partners' "museums of the gallery's project", and the
  `home_site` of that project come from it; no legacy project code is read
  (inventory-app pass 3). Absent, the site has no project of its own, like
  most galleries.
- `notice_project_ids` — `kind: "gallery"` only, optional: the UUIDs of the
  projects whose items carry legacy's notice under the sheet (`items.json`
  `notice`): Exhibitions on the Map in every gallery but Wall Paintings.
  Absent, no item does.
- `timeline_collection_ids` — `kind: "gallery"` and `kind: "exhibition"`,
  optional: the collections whose timelines are the worldwide country
  timeline the site shows (pass 6, M5). The galleries name Discover Islamic
  Art's top collection (`0227731c-df1e-5f3e-8a97-45ca3e10bf2a`, its 18 country
  timelines) and Sharing History's exhibition 2
  (`800eafca-271f-5e32-b26c-35205b5d53db`, 19 timelines), the two chronologies
  legacy merged. Absent, a gallery ships no worldwide timeline.
- `text_context_ids` — `kind: "exhibition"` only, optional: an ordered list of
  context UUIDs an item's text may come from after the exhibition's context
  and its project's. The item takes all its texts from the first of those
  contexts holding any (never two contexts mixed). The Table Is Set and Arts
  in Dialogue name the Travels context: legacy read a placed travel
  monument's text from Travels. Absent, `[]`.
- `timeline_collections` — `galleries.json` only (the galleries hub): the
  collections whose timelines the hub ships, each with the `source` its
  timelines carry in the package (`mwnf3` or `sharing_history`): Discover
  Islamic Art's root collection (its 18 country chronologies, attached by the
  pass-6 re-import) and Sharing History exhibition 2 (19). No legacy key is
  read. Absent, the hub ships no timeline.
- `homepage_item_id` — `kind: "exhibition"` only, optional: the item the home
  page banner links to when it is not the exhibition's cover item
  (water-in-islam: the Qarawiyyin Mosque). Absent, the cover item. The legacy
  item references in `collections` are not read.
- `root_collection_ids`, `languages`, `thematic_gallery_root_ids`,
  `travel_books_project_id`, `dynasty_glossary` —
  `islamicart.json` only: the site's scope by inventory ids, which the
  `islamicart` exporter reads in place of legacy keys (see
  [`../islamicart/README.md`](../islamicart/README.md)). The other readers of
  a standalone file ignore them.
- `languages` — `baroqueart.json` and its
  mini-site files (every Baroque file, required): it lists the
  languages the site offers its interface in, as ISO 639-3 ids, from legacy's
  own list (`Extras::getglobalLanguages` and each exhibition's `$LNGLIST`:
  English, plus Italian on Reformation). The `baroqueart` exporter reads it
  in place of a legacy key (see [`../baroqueart/README.md`](../baroqueart/README.md)).
- `item_scope` — `kind: "standalone"` only, optional, never with
  `project_ids`: the items of a site that is a collection tree (Explore,
  Travels), for the shared rule below. `root_purpose` is the purpose of the
  tree's root collection; `member_of`, optional, the collection types whose
  members are the site's (Travels: `["location"]`, as a trail's own members
  are Islamic Art's).
- `item_path` — `kind: "standalone"` only, optional: the route of an item's
  page when it is not `/item/:id` (Explore: `/monument/:id`).
- `origin` — optional: the site's address, `https://…` with no trailing
  slash, once it has its own domain. Absent, the site is at its GitHub Pages
  address, `https://museumwithnofrontiers.github.io/<slug>`, which is where
  every site is served until its cutover. The DXA and mini-site loaders do
  not take it yet: the first cutover adds it to them.
- `collections` — optional, the last member: the site configuration (M16
  E4b, inventory-app#2673) of the collections whose package this site ships,
  by collection UUID. Each entry holds `extra` (keys of the collection's own
  `extra`: `thg_gallery`, `logos`, `explore_home`, `explore_travel`,
  `explore_itinerary`), `translation_extra` (keys every text of the
  collection carries) and `translations.<language id>` (one text's keys:
  `thg_gallery_lang`, `exhibition_i18n`). The inventory no longer holds them;
  [`../shared/site-configuration.mjs`](../shared/site-configuration.mjs)
  gives them back to the packages, and fails when two files hold the same
  collection. Galleries without a site of their own and the hub are in
  `galleries.json`, Explore's in `explore.json`, Sharing History's and the
  mwnf3 exhibitions in the file of the site that ships them. Never edit this
  member by hand: the importer's `site-config` command writes it from legacy
  (see `scripts/importer/EXTRA.md`). `logos` is kept as reference data: no
  exporter reads it. Sharing History's instance files no longer carry
  `logos` or `new_status`: a mini-site's logos are its own files, and the
  exhibition list is the site's own configuration (pass 6).

### Which sites show an item

[`../shared/sites.mjs`](../shared/sites.mjs) (M14 D1, #2535) reads these files
to say which sites show an item, and at which address, for the packages that
reference another site's item instead of copying it (Publications, Travels)
and the coming search exporter. Each kind has its rule: a standalone site's
`project_ids` (its projects' objects and monuments, the item's home, listed
first) or `item_scope`; a gallery's or an exhibition's collection members; a
mini-site's subtree placements. A site with neither (the galleries hub,
Publications) shows no item.
- `languages_enabled` — `kind: "exhibition"` only, **required** (pass 8,
  E2a): a non-empty array of lowercase, de-duplicated 2-char language codes
  (e.g. `["en", "de"]`), the languages the site publishes:
  `exhibition.json`'s `languages_enabled` and `manifest.site.languages`.
  Legacy's per-language `exhibition_i18n.enabled` flag is not read. Each code
  must be one the `languages` table knows; an unrecognised code fails the
  export rather than silently shipping nothing.
- The exhibition site's other settings, `kind: "exhibition"` only, optional,
  written once on 2026-12-06 from legacy's `thg_gallery` and `exhibition_i18n`
  rows and kept here by hand (pass 8, E2a; the exporter no longer reads the
  importer-written `collections` blocks for the exhibition itself):
  `hidden_partner_ids` (partner UUIDs the site never lists or links, default
  `[]`), `has_timeline` and `has_country_timeline` (booleans, default
  `false`), `banner_image_path` and `homepage_image_path` (the chrome file's
  legacy media path, which the site keeps under `theme/assets/chrome/`, or
  `null`), and `popup` (`{ "<code>": { "text": "…", "show": true } }`, the
  welcome pop-up per language, default `{}`).

Any field not in the list a loader knows (`dxa-gallery`: `kind`, `slug`,
`name`, `collection_id`, `package_name`, `project_id`, `notice_project_ids`,
`timeline_collection_ids`, `collections`;
`dxa-exhibition`: the first five plus `languages_enabled`, `project_id`, `notice_project_ids`, `timeline_collection_ids`, `text_context_ids`, `homepage_item_id`, `hidden_partner_ids`, `has_timeline`, `has_country_timeline`, `banner_image_path`, `homepage_image_path`, `popup` and `collections`) is rejected by that loader: an instance file is
hand-authored, so a typo in a field name (`"sulg"` for `"slug"`) must fail the
load rather than silently produce an instance with a missing field. This is
also why a `standalone` file's `exporter` field — and `kind: "standalone"`
itself — makes both DXA loaders refuse it outright, on purpose: running
`dxa-gallery --instance islamicart` after adding `islamicart.json` below fails
before touching the database, with

```
Error: Instance file .../scripts/exporters/instances/islamicart.json has unknown field(s): exporter. A typo here would otherwise pass silently — known fields are: kind, slug, name, collection_id, package_name.
```

— `dxa-gallery`'s own field check, not `docker-entrypoint.sh all`'s. (A
`standalone` file with no `exporter` field — nothing left to reject — would
instead reach the `kind` check and fail with `must have "kind": "gallery"
(got "standalone")`; either way, the wrong exporter never reaches the
database.) `docker-entrypoint.sh all` itself never invokes `dxa-gallery` or
`dxa-exhibition` for a `standalone` instance in the first place — see the
*Batch* section of `../README.md`.

## Mini-sites

A `kind: "minisite"` file is read by the exporter of the project the site
belongs to (`exporter`), as `npm run export -- --minisite <slug>` — the
islamicart exporter for Discover Islamic Art's exhibitions, the baroqueart\nexporter for Discover Baroque Art's. Its package is
exported from the database in that exporter's own shapes, narrowed to one
collection and everything under it: the collections, the items their pages
place (a placement that links a picture child item counts as that picture's
item) with their parent records, the partners the file names, and the
glossary terms those texts link. Nothing is read from the parent's own
export, and the order of the batch does not matter.

Fields, all required unless marked:

- `kind` — `"minisite"`.
- `slug`, `name`, `package_name` — as for the other kinds.
- `exporter` — the exporter directory of the project the site belongs to.
- `parent` — the key of the site that carried it on legacy (`islamicart`,\n  `baroqueart`):
  written into `manifest.site.parent` with that site's names.
- `collection_id` — the UUID of the collection the site is (an exhibition).
- `partner_ids` — optional: the UUIDs of the partners the site credits itself
  (an exhibition's curators, whose logos its home page shows), so the package
  holds their records.
- No legacy setting: `legacy_url` (the site's address on legacy) is refused
  by the `islamicart` and `baroqueart` loaders, and no instance file carries
  it (Sharing History pass 6, Islamic Art pass 3, Baroque Art pass 8);
  `legacy-minisite.mjs` no longer writes it. A `collections` block is
  accepted and not read; the Islamic Art and Baroque Art files carry none
  (the importer's `site-config` command may write it back from legacy: no
  exporter reads it). A mini-site's old address belongs in its site's own
  redirect list.

Any other field is rejected.

A Discover Islamic Art or Discover Baroque Art exhibition's file is not\nwritten by hand:
`scripts/minisites/legacy-minisite.mjs <legacy exhibition folder> --name
"<English title>"` writes it from the legacy folder (which exhibition it is,
the curators its home page credits), with the importer's own ids. Run again
with `--site <clone>`, the same script writes the site's own values into a
copy of `minisite-template` (see that template's README).

## Obtaining a `collection_id`

Collection UUIDs are importer-deterministic, not assigned by hand. Look one
up with the artisan command, run inside the `app` (or `staging-app`)
container:

```
php artisan importer:find-collection gallery <legacy id|slug|exact English title> --json
php artisan importer:find-collection exhibition <legacy id|slug|exact English title> --json
```

## Why `languages` is not a field

The epic that introduced this exporter family originally proposed a
`languages` field. It was dropped: the languages a site publishes are
curatorial data the importer already stores on the collection (from
`thg_gallery_lang` and the equivalent exhibition table), and the exporter
reads them from there. A copy of that list in the instance file would have no
way to stay in sync with a re-import and would drift the first time a
language is added or removed upstream.

`languages_enabled` (exhibition only, see above) is not that field reborn: it
does not name the exhibition's full language roster, only overrides which of
its *already-known* languages are published, and only for a site where
legacy's own `enabled` flag is wrong. It still drifts if left in place after
legacy is corrected — remove it once a re-import fixes the underlying data.
