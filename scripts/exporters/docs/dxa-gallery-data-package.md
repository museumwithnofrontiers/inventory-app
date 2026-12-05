# DXA Gallery data package — specification

Date: 2026-08-27 · Applies to every DXA Gallery site (pilots: **amulets**
gallery 4/AMU, **carpets** gallery 9/DCA; generalizes to the ~38 gallery
instances). Requirements source: `dxa-legacy-analysis.md`.

One package per gallery website, published to npmjs: `@museumwnf/<site>-data`
with `<site>` the kebab-cased legacy slug (`amulets`, `carpets` — decision Q4).
Produced by a discrete exporter per site
(`scripts/exporters/<site>`), reading the production inventory DB. Exporters
are read-only; media stays out of the package (absolute URLs to
`https://inventory.metanull.eu/pub/…`).

## Design principles

1. **The package is the pre-scoped API.** Legacy scoped everything server-side
   per instance; the package ships only the gallery's own universe — the
   member items of the gallery collection (native ∪ linked, G1) and
   everything derivable from them.
2. **Same skeleton as the existing three packages** (manifest / entity files /
   `translations/<entity>.<lang>.json`) so tooling and viewers stay familiar —
   plus a `gallery.json` that carries what legacy kept in per-instance `.env` +
   `thg_gallery`.
3. **UI strings are not data.** About/Credits/How-to-search/labels come from
   `scripts/site-i18n` at scaffold time, not from the package.

## File layout

```
manifest.json
gallery.json               ← site anchor (new, DXA-specific)
items.json                 ← the membership union, full sheets
tags.json                  ← THG facet tags with category (new)
partners.json
countries.json
languages.json
glossary.json
dynasties.json             ← only if member items reference dynasties
timelines.json             ← the 18 global country timelines
timeline_events.json
legacy_paths.json          ← legacy partner/item addresses, resolved (pass 3)
translations/
  items.<lang>.json
  partners.<lang>.json
  countries.<lang>.json
  glossary.<lang>.json
  timeline_events.<lang>.json
```

## manifest.json

As in existing packages: `generatedAt`, `version`, `languages` (every
language the gallery collection carries a translation row for), `kind:
"gallery"`, and `site` — the one thing a website reads before it mounts, now
that every entity is loaded lazily:

```jsonc
"site": {
  "key": "carpets",
  "languages": [                      // thg_gallery_lang, switcher order, native labels
    { "code": "ar", "label": "العربية" },
    { "code": "en", "label": "English" }
  ],
  "names": { "en": "Carpets", "ar": "…" }   // the gallery's name per language
}
```

The website offers `site.languages` where the item translation files actually
carry the language (`offeredLanguages()` in viewer-core), and takes its name
from `site.names`.

Also (epic #1727 phase 2, additive): `manifest.projects`, one entry per
project UUID referenced by anything this package ships — the source project
of every member item (a hybrid gallery borrows from several — see
`items.json`'s `project_id`), plus the gallery's own native project even when
it happens to hold no member itself, keyed by that UUID:

```jsonc
"projects": {
  "<project uuid>": {
    "name": { "en": "Discover Carpet Art", "ar": "…" },  // the project's own
                                                          // translations
                                                          // (project_translations)
    "site_url": "https://carpets.museumwnf.org" | null,
    "related_database_url": "https://…" | null,
    "artistic_introduction_url": "https://…" | null,
    "home_site": "islamicart" | null,
    "tone": "isl" | null
  }
}
```

The three URL columns are nullable `projects` columns populated at import
time from a legacy-key map (epic #1727 phase 1, #1753/#1756) — a project this
fork has never seen a URL for simply reports `null` for all three.

`home_site` is the slug of the site that is the project's records' home, from
the instance files: a standalone site's `project_ids`, else the gallery or
exhibition site whose collection is the project's own. Legacy's item sheet
pointed at the record in its home database ("Source"); a website points at
the record on that site, a sibling of its own origin. A project with no site
of its own (the galleries' common project) has `null` (inventory-app#2423).
`partners.json` gets the parallel `project_uuids` field described below.

`tone` (pass 3, V8) is the colour token a website gives the project's chip
and badge, from its home site: `galleries` for a project with none, `isl`,
`dba`, `awe`, `dca` or `dga` for Discover Islamic Art, Discover Baroque Art,
Sharing History, Carpets and Glass, `exh` for any other exhibition or
mini-site, else null. A website keeps its own colours per token; no legacy
project code is read.

## gallery.json (new)

The per-site identity legacy spread across `.env`, `thg_gallery`,
`thg_gallery_lang`, `thg_gallery_url` — now read from the gallery collection +
`extra.thg_gallery`:

```jsonc
{
  "id": "<collection uuid>",
  "backward_compatibility": "mwnf3_thematic_gallery:thg_gallery:4",
  "kind": "gallery",
  "slug": "amulets_and_talismans",        // thg_gallery.link — NOT the folder name
  "legacy_host": "https://amulets.museumwnf.org",
  "mwnf3_project_id": "AMU",
  "site": "amulets",                      // the website's slug, from its instance file
  "url": "https://museumwithnofrontiers.github.io/amulets/#/",  // its home page
  "languages": ["ar", "en", "es", "fr"],  // thg_gallery_lang
  "names": { "en": "Amulets and Talismans", "ar": "…", "es": "…", "fr": "…" },
  "banner_item_id": "<item uuid|null>",   // resolved from the banner_item composite key
  "homepage_item_id": "<item uuid|null>",
  "image_path": "thematic_gallery/thg_galleries/4/1.jpg",       // legacy media path
  "banner_image_path": "thematic_gallery/thg_galleries/4/banner.jpg",
  "homepage_image_path": null,
  "has_timeline": false,                   // THG-local timeline (galleries: false)
  "has_country_timeline": false,
  "featured": false,                       // thg_gallery.featured = 'H'; see below
  "hidden": false,                         // false: an instance file names it
  "live_date": "2022-12-01T00:00:00Z",
  "sibling_galleries": [                   // the featured-galleries strip
    { "id": "<collection uuid>",
      "backward_compatibility": "mwnf3_thematic_gallery:thg_gallery:18",
      "slug": "…",                         // thg_gallery.link
      "site": "ceramics",                  // the sibling website's slug (instance file)
      "url": "https://museumwithnofrontiers.github.io/ceramics/#/",  // ready to link
      "legacy_host": "https://…|null",     // thg_gallery_url — metadata, not a resolved link
      "names": { "en": "…" },
      "image_path": "…",
      "featured": true, "hidden": false, "live_date": "…" }
  ]
}
```

Three things a fork must not get wrong, all verified against the live legacy
API while building the amulets exporter:

- **`slug` is the legacy value, folder names are not.** Gallery 4's
  `thg_gallery.link` is `amulets_and_talismans`, while the site, its package
  and its exporter directory are all `amulets` (decision Q4, the public
  subdomain). Only gallery 9 happens to have both the same (`carpets`).
- **`hidden` means "has no website"; `featured` is legacy's portal flag.**
  - A gallery or exhibition is hidden when no instance file in
    `scripts/exporters/instances/` names its collection.
  - That holds for the package's own `hidden`, which is always `false` because
    the package is built from its instance, and for every `sibling_galleries`
    entry. Hidden siblings are dropped.
  - Legacy's `thg_gallery.status` (*A: Active; H: Hidden*) is not imported: it
    is the old sites' runtime state, not curatorial data (Pascal, 2026-10-20,
    #2233). The exhibitions legacy kept at `H` that have a site (Arts in
    Dialogue, Hijaz, Water) are therefore shown.
  - `featured` is *A: should appear in "featured Galleries"; H: hidden from
    the featured galleries*, defaulting to `H`. It marks a hand-picked set
    (`carpets`, `glass`, `textiles`, `toys`, `precious_stones`,
    `the_use_of_colours_in_art`, …).

  **dxa-api gets this wrong**: `WithTHGTemporaryTables.php` builds `featured`
  by copying the `hidden` projection — `CASE WHEN featured = 'A' THEN 0 ELSE 1
  END` — without flipping the polarity, so its JSON is the inverse of the
  record. Amulets is `featured = 'H'` (not featured) yet `/thg/galleries/self`
  reports `featured: true`. The defect never surfaced on the legacy sites:
  `/thg/galleries/featured` returns random non-exhibition galleries and ignores
  the flag, the `bf` filter compares the derived integer against `'A'` (MySQL
  casts that to `0`, inverting a second time and accidentally working), and
  dxa-client never reads the field. **Packages ship the documented meaning**
  (`featured = 'A'`), so this is the one place a live-API parity check is
  expected to disagree.
- **Chrome images are legacy-hosted.** `image` / `banner_image` /
  `homepage_image` point into the legacy media server
  (`https://images.museumwnf.org/{size}/…`, a per-deployment env constant) and
  were never imported into inventory storage. The package therefore ships the
  **path** and the viewer supplies the host — the one exception to the
  absolute-image-URL convention.

`sibling_galleries` reproduces `/thg/galleries/featured` (4 random siblings in
legacy — the exporter ships the full active-gallery roster; the viewer picks).
The siblings are the other galleries under the galleries root (purpose
`galleries-root`), in that root's Display order, then by id; before pass 1
they came in legacy-key order, which no page showed (the viewer shuffles).
Each carries the identity and imported metadata (slug, legacy host) of
decision Q3 plus, since pass 1, `site` and `url`: the sibling's website and
its home page, from the instance files (`origin`, else the GitHub Pages
address). The viewer links `url` and falls back to the legacy host for an
older package (viewer-core 2.25.0).

## items.json

Same field set as the islamicart package (id, type, internal_name,
backward_compatibility, partner_id, country_id, project_id, owner_reference,
mwnf_reference, start_date, end_date, lat/long, images[], dynasty_ids,
related_items, glossary_ids, artist_names, media, languages), with these
gallery deltas:

- **Membership and order** (pass 1): the members are the objects and
  monuments placed in the gallery collection or in any collection under it
  that is not a draft (a picture or detail placed there stands for its
  parent). The order is the placements' Display order first, for the
  members an editor ordered, then the item order as before (type, Display
  order, internal name). On today's data no gallery has a sub-collection or
  an ordered placement, so both read as before.
- **`images[]`** are the member's own pictures, whatever project a picture
  carries (pass 1 dropped the "same project as the item" condition, which
  removed none on today's data). Custom exhibition pictures stay out.
- **`tag_ids`** replaces the flat `tags` string list: references into
  `tags.json` so the facet **category** survives (legacy infers
  type/dynasty/subject/material from the tag id — the flat list cannot).
- Member items span many projects; the sheet shows the source database via
  `project_id` (the item's own project UUID) + `backward_compatibility`. Per
  decision Q3 the package does NOT construct the legacy
  `remote-object`/`remote-monument` URL — a future resolver turns that pair
  into a link, and the viewer omits the link until then.
- **`sort_key`** (pass 3, V3): the member's rank from 0 in the gallery's
  default order, legacy's: English country name, then English partner name
  (case aside), then legacy's own tiebreak, the record's legacy key (numbers
  as numbers), cut at export like `legacy_paths.json`; a record with no key
  comes after, by Display order, internal name and id. The website sorts by
  the names in the visitor's language first and breaks ties by `sort_key`,
  where it used to compare legacy keys itself.
- **`notice`** (pass 3, V9): true when the member's project is one of the
  instance file's `notice_project_ids` (Exhibitions on the Map for every
  gallery but Wall Paintings): legacy printed a notice under those sheets.
- **`source_url`** (pass 3, V13): the member's page on its project's home
  site (`manifest.projects[…].home_site`), legacy's "Source" link; null when
  this site is that home or the project has no site.
- Every member carries **`details[]`**: its details (items of type `detail`
  under it that ship), each `{id, internal_name, display_order, names}` with
  `names` by language code (the detail's own project's context first), in
  Display order. No gallery has a monument member today, so every list is
  empty; the viewer does not show them yet (inventory-app pass 1).
- **`related_items`** keeps every outgoing link, including targets outside the
  gallery, each with `in_package` saying whether the viewer can open it
  locally, plus `backward_compatibility` and `project_id` for the ones it
  cannot (decision Q3 — the links must not be dropped). Amulets' 45 members
  carry 56 outgoing links, none of them to another member. A target outside
  the gallery also carries what legacy's Related Objects showed of it:
  `names` (its name by language code, its own project's context first),
  `country_id` (also listed in `countries.json`) and `image` (its first
  picture's `/pub` address, or null). Every entry carries the target's
  `type` (`object` or `monument`): legacy's Related Objects showed only the
  object targets, and Discover Islamic Art's sheet drew the monuments apart
  under "Related monuments". A target outside the gallery also carries `url` (pass 3, V13): its page
  on its project's home site, or null; null for a member. Entries come in
  the order of the target's name in the inventory (its internal name, case
  aside, numbers as numbers), then id (pass 6, M3, user decision). No legacy
  key is read.
- **`gallery_references`** replaces the legacy `galleries` array of
  constructed URLs: the thematic galleries and exhibitions featuring this
  item, as `{id, backward_compatibility, kind, slug, legacy_host, site, url, item_url, name, names}`
  (`site`: the website's own slug, from its instance file; `url`: that
  site's home page, the same field the galleries hub package ships;
  `item_url`: the item's page on that site, which the sheet links; both
  null when the site has no instance file; `name`: the English title, kept
  for sites that predate `names`; `names` (pass 6, P3): the title by
  language code, every language the collection has a non-empty title in,
  nothing filled from another language),
  the exporting gallery itself included, as legacy's "On display in" named
  it (inventory-app#2423). A thematic gallery or exhibition is a collection
  under the galleries root (purpose `galleries-root`), or under the
  exhibitions root that shares that root's context, never matched by a
  legacy key (pass 1). Only galleries and exhibitions
  that have a website are listed, i.e. whose collection an instance file in
  `scripts/exporters/instances/` names: a reference to one with none (e.g.
  "Doubts") would lead nowhere. Legacy's live/hidden `status` is not read
  here; it is the old sites' runtime state (Pascal, 2026-10-20, #2233 C15).
  Every placement counts, including the 58 the importer added because the
  item's project is the gallery's own (pass 6, M6): legacy listed only the
  galleries a link table named, so an item of Carpets' own project now also
  lists Carpets.
- **`exhibition_references`**: the exhibition pages that show the item, as
  legacy's "On display in → Exhibition(s)" listed them (dxa-api's
  `exhibitions`, `sharingHistoryExhibitions` and `x_all_exhibitions`), each
  `{list, site, path, project, exhibition, theme, subtheme, legacy_order, order}`:
  `list` says which legacy list (`virtual`: a Discover Islamic Art or Baroque
  Art mini-site, once per exhibition, on the first page placing the item;
  `sharing_history`: a Sharing History mini-site, every theme and subtheme
  whose curator kept the item; `exhibition`: an online exhibition, every
  sub-theme placing one of the item's pictures, outside the About theme);
  `site` and `path` are the page on our site (a sibling of the gallery's
  address); `project` is a mini-site's project `{id, name}`; `exhibition`,
  `theme` and `subtheme` are `{id, titles}` with a title per language;
  `legacy_order` is legacy's order inside its list; `order` (pass 3, V12)
  is the line's place among the item's references, from 1: by list
  (virtual, sharing_history, exhibition), then the exhibition's Display
  order, then its theme's, sub-theme's and placement's — the galleries hub
  package's field, no legacy key read. The lists come from the instance
  files (a mini-site whose root is an exhibition; Sharing History's are
  those whose parent site is `sharinghistory`), the About theme is an
  exhibition's first theme by Display order. Only exhibitions with a
  site of their own (an instance file of kind `exhibition` or `minisite`) are
  listed (inventory-app#2423).
- **`artist_names`** comes from the artist entities. A Sharing History record
  has none, so it carries the artist from its English translation (else the
  first language), and each translation carries that language's own spelling
  as **`artist`** (#2233 C22).
- Translations (`translations/items.<lang>.json`): name, description,
  short_description, object_date, location, provenance, holder line fields —
  context selection = a text written for this gallery (in the gallery
  collection's own context) first, then the item's own project context (the
  rule established for islamicart/baroqueart), then the first row (pass 1; no
  gallery has a text of its own today, so a borrowed EPM item still shows its
  EPM texts exactly as legacy does). **EPM is a special case**: legacy keeps the
  short text in `objects.description2`, which the importer files as an
  EPM-context translation, so the EPM row is the short description for every
  item — including EPM-native items, whose long description is then correctly
  empty (`planTranslations` in the importer's `object-transformer.ts`).
- Translations also carry **`materials[]`**, the sheet's Material(s) /
  Technique(s) line (#2233 C23).
  - It is the record's own column in that language
    (`item_translations.extra.materials`, mwnf3 and Sharing History records
    alike), as one entry.
  - Legacy prints the column as written. One entry keeps the language's own
    spelling, its separators ("؛" in Arabic) and its final period; the viewer
    joins entries with "; ".
  - The material tags are shared across records, so they are not read.
- And **`keywords[]`**, the same way:
  - the record's own column, as one entry: `extra.keywords`, for mwnf3 and
    Sharing History records alike.
  - Legacy prints no keyword line; the viewers search the keywords.
  - The mwnf3 keyword and material tags (`mwnf3:tags:{keyword,material}:…`)
    are not read, and must never be mixed into `tags.json`: on amulets alone
    that would add 441 keyword and 188 unfaceted material links to the search
    dropdowns.
- A **Sharing History** record keeps each field legacy prints under its own
  heading apart: `description`, `alternate_name` (its "also known as"),
  `short_description` (its second description, `extra.description2`),
  `history` (`extra.history`), and `dimensions` and `artist` from `extra`.
  A Sharing History record is one whose project is among the projects the
  Sharing History site is home to (`instances/sharinghistory.json`'s
  `project_ids`), not one with a legacy key prefix (pass 1; the same 2,636
  records on today's data).
- Credits, as dxa-api printed them:
  - `author`, `copy_editor`, `translator` and `translation_copy_editor`, each
    the line joined with ", ";
  - **`credit_names`**: per role, each person apart, in legacy's order —
    `{firstname, lastname}`, which the site prints as "Firstname LASTNAME"
    (dxa-api's SQL capitalised the surname; the data keeps it as written), or
    `{name}` for the original spelling on an Arabic row and for a role's text
    as written;
  - a role the credit table has nobody for falls back to the row's own credit
    column (`extra.credits_as_written`), printed as written, as dxa-api did,
    for every record. Sharing History monuments included: dxa-api's lower-case
    keys made legacy's galleries drop theirs, a bug not copied (pass 6, P2).
- Each picture carries **`languages`**: the languages it has a row in, empty
  or not. Legacy lists a picture on a page only where it has one.

## tags.json (new)

```jsonc
[{ "id": "<uuid>", "backward_compatibility": "thg:tags:material_22c4",
   "legacy_tag_id": "material_22c4",     // what legacy search URLs carry
   "category": "material", "label": "Wool" }]
```

Categories: `artist`, `dynasty`, `material`, `subject`, `type`. English-only
(G5). The collection-search facets and their dependent narrowing are computed
client-side from `items[].tag_ids` × `tags.json`.

Two scoping rules make this file correct, and getting either wrong shows up
immediately in the facet counts (amulets: artist 1, dynasty 13, material 53,
subject 4, type 44 — 115 total, matching `/items/tags` exactly):

- **THG tags only.** Filter on `backward_compatibility LIKE '%thg:tags:%'`, and
  note the `LIKE`: a THG tag that matched an existing mwnf3 tag was
  deduplicated by the importer, which appends the THG key to the one already
  there (`mwnf3:tags:material:eng:carnelian;thg:tags:material_1ce4`).
- **Members only.** Tags reached through `item_tag` from the gallery's member
  items, never the whole `thg_tags` table.

## partners.json

Existing partner shape (contacts, images, logos, lat/long/zoom). Scope: partners
holding ≥1 member item, **plus** museums created in the gallery's own project
even when they hold nothing (legacy MWNF-384, below). Additions:

- **`featured`**: from `partner_translations.extra.portal_display` — legacy's
  `showOnPortal` (`museums.portal_display = 'y'`), verified against
  `/mwnf3/partners/at/Mus22/en` on the live amulets instance. It is not what
  the home's carousel draws from: legacy's `/partners/featured` takes up to
  `DXA_NUMBER_OF_FEATURED_PARTNERS` (3) at random from *every* partner of the
  gallery, whatever this flag (`ApiV2Controller::partnersFeatured`; checked live
  on cars.museumwnf.org, 2026-11-06). The viewer does that picking over the whole
  `partners.json` (viewer-layout 3.65.1).
- **`item_count`**: member items held — the count the partners list prints,
  and the reason most partners appear at all. It is legitimately `0` for an
  MWNF-384 partner.
- **`level` / `parent_id`**: the same curated hierarchy the project-scoped
  exporters read (the project-tier `level`, and `parent_id` from the row's
  `parent_partner_id`, M16 J2), scoped to the gallery's own single native
  project rather than a project list. `null` for an uncurated partner, and
  for every partner on a gallery with no native project (43, 45) — there is
  no project to curate the hierarchy under.
- **`project_uuids`**: the project UUIDs of the member items this partner
  holds here, resolved from the held items' own `project_id` column the same
  way `item_count` is derived so the two fields never disagree about which
  items back them. An MWNF-384 partner holds no member item and so has
  nothing to resolve from; it reports the gallery's own project (its
  `projectId` UUID) instead, since that branch means the partner belongs to
  it regardless.
- **`languages`**: the language codes (sorted) the partner's page offers, as
  dxa-api lists them: every language a mwnf3 museum has a translation in, but
  only those where a Sharing History partner's translation has a description.
  `[]` for a partner with no translation.
- **`contact_persons`**: the legacy `cp1_*`/`cp2_*` contacts as a list in
  legacy order (person 1 first), leaving out the ones the partner doesn't
  have. This is how DXA's API builds `contactPerson`, and it keeps the order
  visible once one of the two is missing. It replaced the two keys
  `contact_person_1`/`contact_person_2` (#1959), removed once every viewer
  and site read the list (#2007).

`translations/partners.<lang>.json` holds each partner's `name`,
`description`, `city`, `address`, `website`, `phone`, `fax` and `email`, with
null fields omitted. `phone` and `fax` are the partner's own numbers,
repeated in every language. Since pass 1 it also carries the structured
address beside the one-line `address`: `address_line_1`, `address_line_2`
and `postal_code`, as the editor entered them (null fields omitted, as
above); no partner has one yet, and no viewer reads them.

One shape across every dataset (decision D4, museumwithnofrontiers/inventory-app#1699):
every `partners.json` row carries `level`, `parent_id`, `project_uuids`,
`item_count`, `featured` and `languages`, so the derivation in viewer-core
can read one shape regardless of which family exported the package.

Legacy's list (`app/MWNF/SQL/mwnf3/Partners.blade.php`) is a three-branch union,
and only the first two reduce to "holds a member item". The third (MWNF-384)
adds museums created in the gallery's own project even when they hold nothing.
Every gallery exporter must implement all three:

```sql
FROM partners p
LEFT JOIN items i ON i.partner_id = p.id AND i.id IN (<member ids>)
WHERE i.id IS NOT NULL
   OR (p.type = 'museum' AND p.project_id = ?)   -- MWNF-384
```

Three things about that branch are not optional:

- **LEFT JOIN, not JOIN.** An MWNF-384 partner holds no member item; an inner
  join drops it and the shortfall is silent.
- **`p.type = 'museum'`.** Legacy selects the branch from `mwnf3.museums` alone,
  while `partners.project_id` is also set on the ten ISL schools — a gallery
  whose native project were ISL would otherwise list schools legacy never shows.
- **The project comes from the instance file.** The gallery's own project is
  its instance file's `project_id` (pass 3, I1); never hardcoded, never read
  from a legacy key. Null when the file names none (every gallery but
  carpets and glass) — `project_id = NULL` is
  never true, so the branch simply contributes nothing.

The branch is empty on amulets (no `mwnf3.museums` row has
`project_id = 'AMU'`; 26 partners with or without it) and fires on carpets,
where `jo/Mus31` and `pt/Mus31` are `hasObjects: 0` DCA creations and take the
list from 70 to legacy's 72. It depends on `partners.project_id` being populated
for museums, which `PartnerImporter` now does from `mwnf3.museums.project_id`
(with a `museum-project-link-backfill` step for databases imported before that).
A package built against a database that predates the backfill will be short by
exactly the museums its own project owns but never filled — the export logs
`N holding no member item` so that is visible rather than silent.

The same query also carries two hardcoded exclusions (`uk/Mus51`, `us/Mus51`), a
per-gallery `exhibition_hidden_mwnf3_museums` filter, and an MWNF-371 filter
dropping partners of a not-yet-live project. None is reproduced, and all are
worth re-checking per gallery — none changes anything on amulets or carpets.

## glossary.json

As islamicart: entry + per-language spellings + definitions, scoped to terms
referenced by member items (`glossary_ids`). Spelling lists are required —
the item sheet regex-links terms inside descriptions (incl. the Arabic
word-boundary variant).

## timelines.json / timeline_events.json

The global country timeline is a **merge of two chronologies**, and both are
required (corrected 2026-08-27 while building the carpets exporter — the rule
below originally named only the first, which is why the amulets package ships
18 timelines where the live API serves 26 countries). `/v2/events` is served by
`App\MWNF\DAO\v2\Events`, which queries both and sorts the union by year:

| Source | Legacy SQL | Keyspace to match | Timelines | Events |
|---|---|---|---|---|
| Discover Islamic Art country chronologies | `app/MWNF/SQL/mwnf3/Events.blade.php` | `mwnf3:hcr:country:%` | 18 | 1,075 |
| Sharing History, **exhibition 2 only** | `app/MWNF/SQL/sh/Events.blade.php` | `mwnf3\_sharing\_history:sh\_hcr:country:%:exhibition:2` | 19 | 315 |

Total: **37 timelines over 26 countries, 1,390 events** — still small. The
Sharing History half is pinned to `exhibition_id = 2` ("Political Context") by a
`WHERE` clause the legacy source labels a HARDCODED BUSINESS DECISION; the other
142 SH chronologies (exhibitions 1, 3–11) are not part of the DXA timeline, and
North Macedonia drops out with them — it has exhibitions 4/5/8/9 and no
exhibition 2, which is why the live `/events/count?ic[]=mc` answers 0.

Two exact families, no wildcard in the middle: a bare `mwnf3:hcr:%` would also
catch the separate Baroque Art chronology (`mwnf3:hcr:bar:country:*`), and the
underscores in the Sharing History key must be escaped (`\_`) or LIKE treats
them as single-character wildcards. Reference implementation:
`GLOBAL_TIMELINE_LIKE_PATTERNS` in
[`../carpets/src/exporters/timeline-exporter.ts`](../carpets/src/exporters/timeline-exporter.ts),
pinned by `tests/unit/timeline-scope.test.ts`. Each exported timeline carries a
`source` (`mwnf3` | `sharing_history`) so a viewer can present one merged list
per country the way legacy did.

Every gallery package carries the same set regardless of the gallery's
`has_timeline` / `has_country_timeline` flags, because legacy does: both amulets
and carpets report both flags false and still answer `/events/countries` with
the worldwide list. The flags ride along on `gallery.json` for the viewer to
interpret. `timeline_event_item` links are filtered to member items — an event
may name items from any project, but the site can only open the ones it ships.
The timeline-gallery page joins events to member items by country + year range
client-side.

## legacy_paths.json (pass 3)

The gallery sites' legacy addresses, resolved (V6), so that no website logic
reads `backward_compatibility`:

```jsonc
{
  "partners": { "<country>/<legacy id>": "<partner id>" },   // /partner/:country/:id
  "items": { "<dbUid path, lower case>": "<item id>" }       // /item/<db>/<…>
}
```

A partner key `mwnf3:museums:Mus21:ua` is `ua/Mus21`; a Sharing History one
`mwnf3_sharing_history:sh_partners:at_01_d` is `at/at_01_d`. An item's path
is its key's segments joined by `/`, lower case. Keys sorted; only the
partners and items this package ships (the exporter runs after them and reads
what they wrote). This is the frozen-at-cutover exception the explore and
galleries hub exporters also make: the legacy knowledge stays in the
exporter. The records still ship `backward_compatibility` for comparison.

## countries.json / dynasties.json

Scoped to what the gallery references — but that is **three** sets, not two
(corrected 2026-08-27 alongside the timeline rule above; the amulets package
ships only the first two and its viewer falls back to `Intl.DisplayNames` for
the rest):

1. the member items' own countries — the collection-search dropdown
   (`/items/countries`);
2. their holding museums' countries — the partners page groups by these, and
   they are not always the item's;
3. the countries of the global timeline — the timeline page's country picker
   (`/events/countries`), which is project-independent and therefore names
   countries no member item comes from.

On carpets the three sets are 26 / 26 / 26 and their union is 34: fr, lb, ma,
pa, sa, sy, tn and ua reach the package only through the timeline.

Each country carries, beside the legacy `code`, **`iso_code`** (pass 1): its
ISO 3166-1 alpha-2 code in lower case, derived from the inventory's ISO-3 id
(`shared/iso-codes.mjs`), or null where none exists. A site puts `iso_code`
in its URLs (`?country=gb`) and still accepts the legacy `code` (`uk`) a
shared link carries (viewer-core 2.25.0, `countryUrlCode`).

Dynasties only where members actually link them — unlike the islamicart package,
which ships the whole table because the Discover Islamic Art site has a dynasty
browser; a gallery has no such page.

## languages.json

Two sets meet here, and both are needed: the gallery's own UI languages
(`thg_gallery_lang` — amulets: ar/en/es/fr) and every language a member record
carries, since the item sheet's language switcher is built from the record, not
the site (amulets' borrowed items add de/el/tr, and its partners add it/pt).
Entries are flagged `site_language` to tell the two apart. Exporting the whole
`languages` table instead would ship 180 rows of names the site can never show.

## Sizing expectation

AMU ≈ 45 items → trivial. DCA ≈ 486 items → well under the islamicart package
(~1,800 items). No new size risks; media excluded as always.

## What is deliberately NOT in the package

- UI strings and editorial pages (About/Credits/How-to/labels) → site-i18n.
- Palette/theming → website scaffold (`src/sites/<key>/_variables.scss` is the
  legacy source to port).
- Search indexes → computed client-side.
- Other sites' data (sibling galleries appear as references only).

## Reference implementation

[`scripts/exporters/dxa-gallery`](../dxa-gallery/README.md) (epic
[#1734](https://github.com/museumwithnofrontiers/inventory-app/issues/1734), story
[#1911](https://github.com/museumwithnofrontiers/inventory-app/issues/1911)) implements this
specification, parameterised per site by an
[instance file](../instances/README.md) rather than a fork. It replaces the two
exporters that originally proved the specification against the live legacy
API, both verified and now retired ([#1913](https://github.com/museumwithnofrontiers/inventory-app/issues/1913)):

- **carpets** (`instances/carpets.json`, site note
  [`../instances/carpets.md`](../instances/carpets.md), validation
  [`../docs/validation/carpets-2026-08-27.md`](validation/carpets-2026-08-27.md))
  — [story #1544](https://github.com/museumwithnofrontiers/inventory-app/issues/1544). The hybrid
  gallery (native + borrowed members); it carries the corrected timeline and
  countries rules above.
- **amulets** (`instances/amulets.json`, site note
  [`../instances/amulets.md`](../instances/amulets.md), validation
  [`../docs/validation/amulets-2026-08-27.md`](validation/amulets-2026-08-27.md))
  — [story #1542](https://github.com/museumwithnofrontiers/inventory-app/issues/1542), the
  original and still the clearest example of the purely-curated case. It
  shipped without the two corrections marked above; both were backported in
  [#1586](https://github.com/museumwithnofrontiers/inventory-app/issues/1586), so its
  `timelines.json` now holds the full 37 and its `countries.json` covers the
  timeline countries.

A third rule was added on 2026-08-28 while building the first exhibition
exporter and applies to **galleries too**, since it lives in the same legacy
query: `Partners.blade.php` ends with a CTE that drops `uk/Mus51` and `us/Mus51`
by name from every DXA partner list. It changes nothing on amulets or carpets —
neither holds a member of theirs — which is why the first two exporters
recorded it and moved on. Reproduce it anyway; see
[`../dxa-exhibition/src/exporters/partner-exporter.ts`](../dxa-exhibition/src/exporters/partner-exporter.ts).

Add a new site as an instance file rather than re-deriving the scoping rules;
the tag, membership, timeline and country rules above are all counted against
the live API and every one of them has a wrong-looking alternative that still
produces plausible output.
