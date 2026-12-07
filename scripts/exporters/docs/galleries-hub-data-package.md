# Galleries hub data package — specification

Date: 2026-09-28 · Story [#2113](https://github.com/museumwithnofrontiers/inventory-app/issues/2113),
epic [#1744](https://github.com/museumwithnofrontiers/inventory-app/issues/1744).

One package, `@museumwnf/galleries-data`, for one website: the galleries hub
that replaces <https://galleries.museumwnf.org>. It is produced by its own
exporter, `scripts/exporters/galleries`, driven by the `standalone` instance
file `instances/galleries.json`. It is not a `dxa-gallery` instance: the hub
lists galleries and a handful of partners and ships no items.

## Scope, decided on 2026-09-28

- **A new exporter.** Legacy runs the hub as one more `dxa-api` deployment,
  configured as gallery 45 ("Thematic Galleries", hidden). Pascal chose a
  dedicated exporter that ships the galleries list and a partner directory,
  and nothing else: **no items, no item sheets and no timeline.**
- **The partner directory is legacy's**: the museums of the `GALLERIES`
  project, 8 today. It is not the union of every gallery's partners, which
  each gallery site already lists.
- **`gallery-partners.museumwnf.org`** already redirects to
  `galleries.museumwnf.org` (checked on 2026-09-28), so nothing is rebuilt for
  it.

## Scope, revised on 2026-11-06 (#2425)

Pascal: the hub's objects are exported in the hub. The package also ships the
MWNF Galleries objects of the hub's partners (`items.json` and what an object
sheet needs), so the hub has legacy's "View objects", the partners' object
pages and the object sheets, as a gallery has them. No model change: the
objects are already in the inventory.

- **The objects**: the partner project's objects and monuments held by its
  museums (`Database.resolveHubMembers`), 199 today. Their pictures ship as
  `images` on them, as in a gallery package.
- **The item-side files are a gallery package's**: `items.json`, `tags.json`,
  `dynasties.json`, `glossary.json`, `timelines.json` and
  `timeline_events.json` with their translations, written by copies of the
  dxa-gallery exporters (the object sheet's "Timeline for this item" and
  "Glossary" read the last three).
- **`gallery.json`**: the hub's own record in a gallery package's shape
  (legacy's hub is DXA gallery 45): its names, its banner picture and the
  object the banner shows, whose sheet captions the banner. No siblings: the
  hub lists its galleries in `galleries.json`.
- **Partners** gain `item_count` (the objects each holds) and `own_project`
  (the partner project and the partner's tier in it: legacy's "MWNF Galleries
  Partner" / "Affiliate" badge).

## The legacy site

`galleries.museumwnf.org` is a compiled Vue client whose source is not in
`.legacy-code`: `dxa-client` only links to it. Everything below was read
from the live bundle and the live API (`/api/v2`) on 2026-09-28.

| Route | What it shows | API calls |
|---|---|---|
| `/` | Four featured galleries, then "Other Virtual Museums" (Discover Islamic Art, Discover Baroque Art, Sharing History), then a carousel of featured partners | `thg/galleries/featured`, `partners/featured`, then each partner's detail |
| `/list/:page?` | The count of galleries; a drop-down that jumps to any gallery's site; an A–Z / Z–A toggle; on page 1, a featured block; then a paged grid of every gallery with an icon and its name in capitals | `thg/galleries` |
| `/partners` | The partners grouped by country, with an A–Z / Z–A toggle on countries. Each partner shows its name and city, its project and "Partner" or "Affiliate", a logo, "Read more", and "View objects" when it holds objects | `partners` |
| `/partner/:database/:country/:id/:language` | One partner's profile | `mwnf3/partners/…` |
| `/about`, `/credits` | Text pages | `i18n` |
| `/partner-objects/…`, `/database-item/…` | A partner's objects, an object sheet | in scope since 2026-11-06 |
| `/timeline-results` | The timeline | — out of scope |

What the live API answers:

- `thg/galleries` lists **37 galleries**, in `sortOrder` order. Exhibitions
  are not listed.
- `thg/galleries/featured` answers **4 galleries picked at random** on each
  request: it ignores the `featured` flag (see `isFeatured` in
  `dxa-gallery/src/exporters/gallery-exporter.ts` for that flag's polarity
  defect).
- `partners` lists **8 partners**, all of project `GALLERIES`.
  `partners/featured` answers **3 of them picked at random**
  (`DXA_NUMBER_OF_FEATURED_PARTNERS`, `ApiV2Controller::partnersFeatured`):
  there is no featured flag behind it, and every one of the 8 has
  `portal_display = 'n'`.
- `i18n` carries the hub's texts. Only English has the hub's own keys
  (`about-title`, `about-text`, …); the other nine languages carry only the
  shared keys. The hub is an English site.

Assets that live in the legacy client, not in any database, and so belong to
the website (story H.4), not to this package:
- **The grid icon** of each gallery, `./<galleryKey>.png`. It is bundled in the
  client and served as `img/<galleryKey>.<hash>.png`.
- **The three "Other Virtual Museums" pictures.** Their addresses are
  viewer-core's `mwnfLinks` (`islamicArt`, `baroqueArt`, `sharingHistory`).

## File layout

```
manifest.json
gallery.json
galleries.json
partners.json
countries.json
languages.json
items.json
tags.json
dynasties.json
glossary.json
timelines.json
timeline_events.json
translations/
  partners.<lang>.json
  countries.<lang>.json
  items.<lang>.json
  tags.<lang>.json
  glossary.<lang>.json
  timeline_events.<lang>.json
LICENSE.md
README.md
```

## manifest.json

The same skeleton as a gallery package's (`dxa-gallery-data-package.md`):
- `generatedAt`, `version`, `rights`;
- `kind: "galleries-hub"`;
- `languages`;
- `site`:
  - `key: "galleries"`;
  - `languages`: the hub's own UI languages, today `[{ "code": "en", "label": "English" }]`;
  - `names`: the hub's name per language, from gallery 45's collection translations ("Thematic Galleries" in English, as legacy titles it).
- `projects`: one entry per project UUID that the partners belong to (`GALLERIES` today), in the standard shape viewer-core's `projectLabel` and `projectLinks` read, with `home_site` (from 1.0.21): the slug of the standalone site whose instance file lists the project in `project_ids`, else `null`, as the dxa-gallery packages ship it. viewer-layout's `projectChips()` turns it into the object sheet's source chip (`null` → the Galleries chip).

Source: the hub's collection (`gallery_galleries`, legacy's gallery 45,
named by its UUID in `src/cli/export.ts`) and its `collection_translations`, the same reads
`dxa-gallery`'s `ManifestExporter` makes for a gallery.

Links to the old MWNF sites ship already on the new sites (pass 12): every
legacy address of a site that has a new one, in any file (the manifest's
project `site_url`, `related_database_url` and `artistic_introduction_url`,
links inside texts and fields), is written as that site's new address,
`<origin>/#<route>`, through `shared/new-site-links.mjs` and viewer-core's
`legacy-addresses` table, as the dxa and Explore packages do. Any other link
(an address the table has no route for, `www.museumwnf.org`) ships as it is.

## galleries.json

Every gallery under the galleries root that legacy shows, as an array:

```jsonc
[
  {
    "id": "<collection uuid>",
    "backward_compatibility": "mwnf3_thematic_gallery:thg_gallery:4",
    "url": "https://museumwithnofrontiers.github.io/amulets/#/",
    "names": { "en": "Amulets and Talismans", "ar": "…" },
    "languages": ["ar", "en", "es", "fr"]      // the gallery's UI languages
  }
]
```

**Which galleries:** the children of the collection whose `purpose` is
`galleries-root`, of type `gallery`, that have a website: an instance file in
`scripts/exporters/instances/` names the collection. Legacy's
`thg_gallery.status` is not imported: it is runtime state, not curatorial data
(Pascal, 2026-10-20, #2233).
- On staging that's 37 of 42.
- The 5 left out have no site: legacy's `excluded`, `galleries` (the hub
  itself), `curiosities`, `unclear` and `doubts`.
- Exhibitions sit under their own root and are not listed, as on legacy.

**Fields:**
- `url`, the gallery's website, from the instance files (see "Links");
- names from `collection_translations.title`.

From 1.0.25 (pass 8) `slug` and `legacy_host` are gone: they were copies of
legacy's `thg_gallery` row, and the website links a gallery by `url`.

From 1.0.23 (pass 6) the package no longer ships `image_path`, `featured`
or `live_date`. They were copies of legacy's `thg_gallery` chrome, which is
the hub website's business, not the inventory's: the website keeps each
gallery's tile picture under the gallery's UUID and draws its featured
galleries at random.

`languages` is the key set of `names`, the same derivation as a gallery
package's `gallery.json`.

**Order: English name, A to Z.**
- Legacy orders by `thg_gallery.sort_order`, which the importer does not
  carry: it is NULL for every gallery on staging.
- Legacy's `sort_order` is itself English-name A–Z order. That's verified against
  the live list on 2026-09-28, even though it is not gallery-id order
  (Historical Cars, 49, sits between Gold and Silver, 19, and Ivory, 20).
- So the exporter sorts by English name and reproduces legacy's order
  without an importer change. If a curated order ever diverges from
  alphabetical, importing `sort_order` becomes a story of its own.

**Links:** `url` is the gallery's website home page, ready to link: its
instance file's `origin`, else its GitHub Pages address, in the hash-route
form `<origin>/#/` (`shared/sites.mjs`), the same `url` the dxa-gallery
packages ship. The website links it as it comes, with no knowledge
of hosts.

Each item's `gallery_references[]` carries the same `url` beside `site`,
and `item_url`, the item's own page on that website (the instance file's
`item_path`, `siteLink`), which the shared item sheet links. Each item also
carries `details`, its details with their names per language
(`[{ id, internal_name, display_order, names }]`, `[]` when none), in the
dxa-gallery packages' shape; no viewer reads them yet.

**Featured:** the hub's featured block reproduces legacy's actual behaviour,
galleries picked at random. The website picks them; the package ships no flag.

## partners.json

The museums of the `GALLERIES` project:

```sql
SELECT p.* FROM partners p
WHERE p.project_id = ?   -- the MWNF Galleries project's UUID
  AND p.type = 'museum'
```

That's 8 on staging, exactly legacy's 8. The exporter takes the project's
UUID from its own configuration, never from the website, and never a legacy
key.

`contact_persons` every contact person of the partner (`partner_contacts`,
in its order), each with only the fields it has. The project's name in
`manifest.projects` comes from the project's root collection: the
collection of the project's context that has no parent.

**Record shape:** the same as `dxa-gallery`'s `partners.json`, and so is
`translations/partners.<lang>.json`, which carries every language the
partner has.

The fields the hub needs:
- **`level`**, from the `collection` rows of `collection_partner` on the root collection
  in the `GALLERIES` project's context:
  - `partner` is legacy's "Partner";
  - NULL is legacy's "Affiliate".

  Staging reproduces legacy exactly: Museu do Caramulo (`pt`/`Mus08`) is
  the one affiliate.
- **`project_uuids`:** the `GALLERIES` project, which `manifest.projects`
  names ("MWNF Galleries").
- **`logos`, `images`**, the translated profile fields, and the contact fields.
  A translation carries `address` (the Address notes) and, where the
  partner has them, `address_line_1`, `address_line_2` and
  `postal_code`. `contact_persons` is every contact person, in the
  partner's order.
- **No `featured`** (from 1.0.23, pass 6): the hub's carousel picks 3 of
  the 8 at random, as legacy does, so the package ships no flag.

**`item_count`** counts the hub's objects a partner holds (since 2026-11-06,
#2425): every one of the 8 holds some, and the site gives each its "View
objects". **`own_project`** is the partner project, its name and the
partner's `level` in it, the shape dxa-gallery's partners carry
(inventory-app#2476): the badge legacy drew under each partner.

A count of 0 is also what makes viewer-core's partner record
(`record/partners.js`) omit both the object count and the objects link. So
legacy's "View objects" disappears without any hub-specific rule.

## Old addresses (no longer in the package)

Up to 1.0.22 the package shipped `legacy_paths.json`, galleries.museumwnf.org's
partner and object addresses cut from the records' imported keys. From 1.0.23
(pass 6, E6b) the hub website keeps that list itself, frozen from 1.0.22, and
the exporter no longer reads the keys for it (principle: old legacy addresses
are redirected from a fixed list kept in the site).

## countries.json

Every country the package names, with its translations: the partners'
(the partners page groups by country name), the objects', and the country
timelines' that `timelines.json` ships (from 1.0.21; 29 today, 8 before).
The shared viewer names a timeline's country, and puts its code in the
timeline's address, from this file, instead of reading it out of the
timeline's legacy key. The shape is `dxa-gallery`'s `countries.json`. Each country carries
`iso_code`, its lower-case ISO 3166-1 alpha-2 code derived from the ISO-3
`id` (`shared/iso-codes.mjs`), and `backward_compatibility`, the imported key, for comparison only (until
1.0.24 it shipped as `code`, the shared viewer's fallback when a country had
no `iso_code`; every country the hub ships has one).

## Pass 3 (2026-12-05): no legacy key in the exporter's logic

From 1.0.21 the exporter finds nothing by a legacy key, except the country
timelines (`timelines.json`, picked by key pattern until the model can mark a
worldwide timeline) and the facet tags (`thg:tags:`, waiting on a decision,
I10); both go in 1.0.24 (Pass 6). `backward_compatibility` still ships
everywhere, for comparison; no logic reads it.

- **`items.json` `exhibition_references`**: each entry gains `url`, the
  page's address (`<site origin>/#<path>`, from the instance files), and
  `order`, its place from 1 among the item's references: the lists in the
  order `virtual`, `sharing_history`, `exhibition`, then the exhibition's
  Display order and its themes', subthemes' and pictures'. `legacy_order` is
  no longer shipped. The lists are told apart by the instance files: a
  mini-site built by the `sharinghistory` exporter is `sharing_history`, any
  other mini-site whose root collection is of type `exhibition` is
  `virtual` (an art introduction is not an exhibition). A virtual
  exhibition's line goes to its first page by theme and page Display order,
  and an online exhibition's About theme is its first theme by Display order.
  Staging: the same 9 references in the same order as 1.0.20.
- **`gallery.json` `banner_item_id`**: the banner object is named by its
  UUID, no longer by the legacy reference `thg_gallery.banner_item`. From
  1.0.25 (pass 8) it is the hub collection's Cover item
  (`collections.cover_item_id`, the Document chest), as dxa-gallery reads it. A draft or
  missing object gives `null`. `homepage_item_id` is `null`: the hub has
  none.
- **Short descriptions**: the own text's `short_description` (legacy
  `description2`, decision A1, 2026-12-05). From 1.0.24 no other context's
  text is read (see Pass 6).
- **`countries.json`** and **`manifest.projects[].home_site`**: see above.
- **The dxa-gallery packages' pass 3 fields** (from 1.0.22, inventory-app#2883's rules, `src/core/project-homes.ts`): `manifest.projects[].tone` and `partners.json` `own_project.tone` (the project's colour token: `galleries` for MWNF Galleries, which has no home site); on `items.json`, `sort_key` (the default order's rank from 0: English country name, English partner name, then a tiebreak that 1.0.23 changes, see Pass 6), `notice` (the item's project is in the hub instance file's `notice_project_ids`; none today), `source_url` (the item's page on its project's home site; null for the hub's objects) and `related_items[].url` (an outside related item's page on its home site). `legacy_paths.json` keeps the hub's own shape.

## Pass 6 (2026-12-05): the hub's own settings leave the package

From 1.0.23:
- `galleries.json` drops `image_path`, `featured` and `live_date`; `gallery.json` drops `image_path`, `banner_image_path`, `homepage_image_path`, `featured` and `live_date`; `partners.json` drops `featured`. The website keeps the pictures under the galleries' UUIDs and draws its featured galleries and partners at random.
- `legacy_paths.json` is no longer exported: the website keeps a fixed list (see "Old addresses").
- `items.json` `sort_key` breaks ties between two objects of the same country and partner by Display order, internal name and UUID, no longer by the legacy key.
From 1.0.24 (after the pass-6 re-import, 2026-12-06), the exporter's logic reads no legacy key at all; `backward_compatibility` still ships, for comparison:
- **Timelines by collection (M5):** the hub's instance file names `timeline_collections` (`[{ "collection_id": "<uuid>", "source": "mwnf3" | "sharing_history" }]`): Discover Islamic Art's root collection (`0227731c-…`, its 18 country chronologies, attached by the re-import, D6) and Sharing History exhibition 2 (`800eafca-…`, 19). `timelines.json` and the timeline countries in `countries.json` come from the timelines attached to those collections, and each timeline's `source` is its collection's, as the file names it. The key-pattern selection is gone; a file that names no collection ships no timeline. Timelines are ordered by country, collection and UUID. Staging: the same 37 timelines and 1,390 events; within the 11 countries that have both, Discover Islamic Art's timeline now comes first (`timeline_events.json` is unchanged, and the viewer orders events by year).
- **Short descriptions (decision A1):** `items.json` `description` and `short_description` are the own text's columns; the EPM-context lookup (`SHORT_DESCRIPTION_CONTEXT_ID`) is gone, since the re-import made no EPM-context copies. Staging: `items.json` identical.
- **Facets by category (A7):** `tags.json` and each item's `tag_ids` hold the members' tags of the five facet categories (`artist`, `dynasty`, `material`, `subject`, `type`), chosen by category alone, no longer by the `thg:tags:` key. Since the re-import of M4d the objects carry no mwnf3 material tag, and the mwnf3 subject tags tag no object, so these are the THG tags. Staging: the same 211 tags.
- **`tags.json` drops `legacy_tag_id` (N6):** the shared viewer keys a facet by the tag's `id` from viewer-core 2.32.0, which the hub runs from galleries#125. Legacy's hub addresses carry no tag value, so the hub needs no tag redirect list.

## Pass 8 (2026-12-06): no legacy setting either

From 1.0.25 (inventory-app pass 8, galleries hub):
- **Old fields gone (E4, A4):** `galleries.json` and `items.json` `gallery_references[]` drop `slug` and `legacy_host`; `gallery.json` drops `slug`, `legacy_host` and `mwnf3_project_id` (always null). They came from legacy's `thg_gallery` row, kept in instance files. The website links by `url`, `site` and `item_url`, which every entry carries (244 of 244 references on staging). The shared viewer reads `legacy_host` only when these are missing.
- **`countries.json` `code` becomes `backward_compatibility` (W1r):** the same value, under the name every other record uses, for comparison only. The shared viewer's `code` fallback never fires on the hub: all 29 countries have `iso_code`.
- **Banner object (N9):** the hub collection's Cover item, no longer a constant in the exporter.
- **Texts read by the model's column names (W10, H1):** the exporter selects the text columns with the shared `itemColumnFieldsSelect` / `itemColumnFields` and the picture credits with `pictureCreditsSelect` / `pictureCredits`, no longer `restoreItemColumns`, which selected the text's legacy key. The package keeps the field names the shared gallery sheet reads (`province` = Region, `scriber` = Scribe, `linkcatalogs` = Catalogue references, `catalogue_holding_link` = the catalogue link, `copyright` = Image rights, `artist_birthdate` …). Staging: every object text and picture credit identical.
- **Related items by link context (from inventory-app pass 8, shared `link-context.mjs`):** `related_items` keeps only links made in the hub's own project context, the default context or none. Staging: no change (no hub object has a related item today; the 2 links in another context start from an object outside the package).
- **Dead reads gone (N8):** the "Also on display in" query no longer filters on `collection_item.extra.membership`, which no row holds.
- **Sharing History exhibition 2's timelines (S1):** still shipped. The collection is a draft, but legacy's `/v2/events` showed its chronologies whatever its `show` flag (rule of 2026-12-05: a draft whose content legacy shows ships). The hub ships the timelines, never the exhibition.
- The exporter no longer reads the instance files' `collections` block (`thg_gallery` copies). The block in `instances/galleries.json` stays for now: the dxa-gallery and dxa-exhibition exporters still read it for their siblings' `slug` and `legacy_host`.

Staging, 1.0.24 → 1.0.25: only these fields change; every other file is identical apart from `generatedAt`.

## languages.json

As in every package: the languages any shipped translation uses.

## What the website adds (story H.4)

- The grid icons and the three museum pictures, as site assets (see above).
- The English UI texts, from `scripts/site-i18n` for gallery 45's i18n
  groups: `i18n_group_id` 58 and `i18n_common_group_id` 59, read from gallery
  45's anchor.
- The random picks: 4 galleries and 3 partners.
- Each gallery's tile picture (by the gallery's UUID), the hub's banner picture, and the fixed list of old addresses (pass 6).

## Verification (story H.2)

- A staging export lists 37 galleries and 8 partners, 7 of them at level
  `partner` and 1 affiliate. Those are legacy's numbers.
- Two exports are byte-identical, apart from `generatedAt`.
