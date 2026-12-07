# Explore data package — specification

Date: 2026-09-28 · Story [#2119](https://github.com/museumwithnofrontiers/inventory-app/issues/2119),
epic [#1745](https://github.com/museumwithnofrontiers/inventory-app/issues/1745).

One package, `@museumwnf/explore-data`, for one website: the Explore site
that replaces <https://explore.museumwnf.org>. It is produced by its own
exporter, `scripts/exporters/explore`, driven by the `standalone` instance
file `instances/explore.json`. The legacy behaviour it reproduces is
documented in `explore-legacy-analysis.md` (local research file, not in git): read
it for the why of every rule below.

## Scope

Explore is no project. Its collections live under the site root (purpose
`explore-root`), in the root's context (the Explore context), and most of its monuments are other
databases' records that Explore's locations, themes and itineraries point at
(decision D3). So the scope (`src/core/scope.ts`) is:

- **the collection tree** under the site root, as legacy shows it:
  - a theme unless it is a draft (the model's Draft; legacy's live thematic
    cycles are the 6 of 11 not in Draft);
  - an itinerary only when it is Explore's own (`extra.explore_itinerary`),
    never the old site's (`mwnf3_explore:old_itinerary:*`);
  - under the itineraries root, a thematic itinerary (legacy type 4), and a
    location route (types 1–3) only when it links to a location
    (`collection_collection` kind `location`): legacy reaches a route from
    its location's page;
  - a hidden collection hides its whole subtree;
- **the Travels locations the historical backgrounds show** (G10, #2156): a
  location's background is their introduction, and they are no part of the
  Explore tree, so they ship after it, reached by their
  `historical_background` link (`collection_collection`);
- **the items**: the members of those collections, their own details
  (legacy's "Special Features") and the records they link to (their
  "Virtual Museum", Travels and Sharing History related content), one hop out.

It carries no dynasty and no timeline. The site's own texts (its six pages)
are not in the package: `scripts/site-i18n` extracts them for the site's
locales (G6a).

## File layout

```
manifest.json
collections.json
items.json
partners.json
countries.json
glossary.json
languages.json
translations/
  collections.<lang>.json
  items.<lang>.json
  partners.<lang>.json
  countries.<lang>.json
  glossary.<lang>.json
LICENSE.md
README.md
```

The shapes are the standalone packages' (`sharinghistory`, `islamicart`),
with the differences below.

## manifest.json

- `kind: "explore"`, `rights`, `languages` (every language in the database),
  as every package.
- `site.key: "explore"`.
- `site.languages`: the languages of Explore's own texts, those of the shipped
  collections' translations in the Explore context, with their native labels.
  A monument's source record may carry more.
- `site.names`: the Explore root's title per language: legacy's dictionary
  word `explore_mwnf` ("EXPLORE with MWNF"), in English, Spanish and Italian
  (G14, #2163).
- `projects`: the projects the shipped items belong to, by id (Discover
  Islamic Art, Discover Baroque Art, Sharing History, and the Exhibition
  Trails projects of the Travels records, such as Islamic Art in the
  Mediterranean). Native Explore monuments belong to none. Each names its `home_site`, the slug of the
  instance file that lists the project in its `project_ids`, or null: the
  "MWNF Database Search" opens such a record on that site's item page, as
  legacy opened it on its own site (#2424).
- No `legacy_paths` (removed in pass 6, E1): the site keeps its own fixed
  list of the old addresses' ids (explore `src/config/legacy-paths.json`,
  frozen from 1.0.36; collection ids are deterministic, so they survive
  re-imports).

## collections.json

The tree, parents first, siblings in display order: the root, its three
sections, then themes (in legacy's order, G9, #2155), countries,
territories, locations, itineraries and sub-itineraries. Itineraries have no
display order of their own yet: siblings among them follow legacy's
`explore_itinerary.order` (pass 1, S6), so a sub-itinerary's place in the
package is its number. After the tree, the
Travels locations the historical backgrounds name, in the order they are
first named: their parents are not shipped, so no walk of the tree reaches
them. Each record adds `map_zoom` and `extra` to the standalone shape, and
each membership in `items` keeps its `extra`: Explore keeps its structure
there.

Every collection record carries its relations as the model holds them, by id
(pass 1). No legacy id list goes into `extra`:

- `related`: the collections it links to, by kind (`location`, `territory`,
  `theme`, `additional_region`, `historical_background`), each list in its
  display order and holding only shipped collections; `{}` for none. It
  replaced legacy's `location_ids`, `territory_ids`, `theme_ids`,
  `additional_regions` and `historical_background` lists.
- `countries`: its countries (`collection_country`) by ISO-3 id, in display
  order. It replaced `country_ids` (legacy two-letter codes).

| Where | `extra` key | What it is |
|---|---|---|
| the root | `explore_home` | the home banners and the featured partnerships ("Site records" in `explore-legacy-analysis.md`, local research file) |
| the root | `explore_travel` | the travel layer: books, tours, accommodations and their categories, guided visits, useful websites. A Travel Book (`books[]`) that names its publication (`publication_id`) also carries `publication: { site, path, url }`, the publication's page on the Publications site (M14 D5, #2539; `shared/sites.mjs`). A `texts.<lang>.read_more` that no new site has a page for (the Italian and Spanish `books_detail.php` links) is that publication's page (pass 10, N2). The tour teasers (`tours[]`) stay as legacy has them while travels.museumwnf.org serves the tours (D-T4). Each picture ships as its path only (a book's `texts.<lang>.cover`, a tour's and an accommodation's `image`): the site keeps its own copy of each, so no address on the legacy media host ships (pass 8, D4; pass 3's `cover_url` and `image_url` are gone). An accommodation also carries `category_names`, its category's name by language (pass 3, S12) |
| an itinerary | `explore_itinerary` | legacy's `type` (4 thematic, 1–3 location route), `order`, `location_home_link`, and `countries`: its own `country` list, by which legacy names a thematic itinerary's country (G17, #2171); `country_ids` is that list by country collection id, countries with no shipped country collection left out (pass 3, A4). The instance file writes `countries` as ISO-3 country ids (pass 6, G3) |

A country, a territory and a location carry their position in `latitude`,
`longitude` and `map_zoom`: where legacy centres their map (a country's since
G16, #2168).

**Monuments** (pass 10 M2, A10). A membership carries no Explore key any
more (`explore_monument_ids`, `explore_geo`, `explore_museum_ids` on a
location's, `explore_monument_id` on an itinerary's are gone, G2). A
location ships its monuments, from the model (`shared/explore-monuments.mjs`):

| Key of `monuments[]` | What it is |
|---|---|
| `main` | the monument's main record, an item id: a complex's own item, else the first by source (Exhibition Trails, Virtual Museum, Sharing History, Explore's own) and membership order |
| `related` | the location's records linked to the main record in the Explore context (one monument recorded several times; a museum building when the link is direct) |
| `parts` | the main record's parts, its monument or object children in order (a complex's parts, a whole's stops) |
| `museum_ids` | the museums whose building is the main or a related record (`partners.monument_item_id`), by partner id |
| `position` | `{ latitude, longitude, map_zoom }` of the first of the main and related records with coordinates, or `null` |

A part placed in the location (a stop of a whole) is a monument of its own
too. An itinerary's membership carries `location_collection_id`: the first
of the itinerary's locations (`related.location`) whose monuments hold the
record. Its place is the membership's `display_order`.

A top-level itinerary has one image, legacy's picture of it (G13, #2162). A
sub-itinerary has none: legacy's API shows the first picture of its first
location's first monument instead.

The translations (`translations/collections.<lang>.json`) carry the title and
description; the text columns under their own names (`subtitle`,
`introduction`, `duration`, `cover_caption`) and the visit information under
the model's names (`how_to_reach`, `practical_information`, `contact`,
`opening_hours`, `address`, …; pass 8, no longer inside `extra`); and their `extra`: a location's
`prepared_by`; a Travels location's `author`, `about` and `prepared_by`; a
theme's `country_texts`, each naming its country by `countryCollectionId`
too (pass 3, A3), and by its ISO-3 `country_id` (pass 8, D5; legacy's code `countryId` is gone); an itinerary's `local_team`, `author`,
`introd_type`, `et_title`, `et_introduction` (G11, #2160).

Each translation also carries `glossary_ids`: the glossary entries the
model links its text to (`collection_translation_spelling`, pass 3, B4),
in that text's language and context. The site marks those terms in an
itinerary's and a sub-itinerary's description, as legacy did.

A translation is shipped as the model holds it, its empty fields included.
A reader takes a record's row whole, in its language or else in English,
and never mixes the two inside one record (viewer-core `tr`, pass 6;
the site no longer uses `trFields`).

Only legacy's texts are shipped (G14, #2163): the root's title is its
dictionary word, it has no description, and the three sections have no
translation at all. Their texts, "Explore by Theme" and the home page's
section introductions, are the site's own labels, carried by its i18n.

**Which page shows a site record** (banners, partnerships, travel layer) is
the rule of the analysis doc's "Site records" section, applied by the site
from each record's `scope_ids` (pass 1, S8): its lists (`themes`,
`countries`, `territories`, `locations`, `itineraries`) by collection id,
ids that ship nowhere left out, and `monuments`, the items standing for its
monuments (pass 10 M2, G5): the site shows the record on the monument whose
records include one. No `scope` is left. A banner names its place by
`targets` (`country`, `location`, collection ids, S19; `monument`, an item id,
G4). Since pass 6 (G4/G5) the instance file itself names
these pages by collection id, so the exporter reads no legacy key for them.

## items.json

The standalone item shape, without Sharing History's `display_status`. Each
item keeps its own `project_id` and `parent_id`: a detail points at its
monument, a complex's part at its complex (pass 10 M2; `null` when the complex
is a draft), a linked object belongs to its own project.

`related_items` lists the outgoing links whose target ships: after the scope
above, that is every one.

`source` names where the record comes from, as legacy's Explore did
(pass 3): `explore` for a record of no project (Explore's own), `trails`
for a record the Travels site shows, `sharingHistory` for one whose project's
home site is Sharing History, else `virtualMuseum`. It is derived from the
sites that show the item (`shared/sites.mjs`), not from its legacy key.

`filters` lists the item's Explore filters (the tags of category `filter`,
such as `Mudejar` or `Religious`), which also stay in `tags`: the by-country
page narrows a country's monuments by them.

## translations/items.<lang>.json

A monument's content is its own record's:
- its project's context (an ISL, BAR or Sharing History record);
- the Travels context for a Travels record, which belongs to no project;
- the Explore context for a monument native to Explore.

`short_description` is the own text's `short_description` column (decision
A1). No other context's text stands in for it (pass 6, after the re-import).

Every column that left `extra` (M16) ships under the column's name, never its
legacy key (pass 8): `short_description`, `region`, `history`, `materials`,
`catalogue_references`, `original_name`, `alternate_name`, `image_rights`, …,
and the visit information as `how_to_reach`, `practical_information`,
`contact`, `opening_hours`, `address`, `institution`, `phone`, `fax`, `email`,
`website`. The keys left in a text's `extra` ship as they are. The site shows it only as a
Sharing History record's description where that is empty, as legacy's
explore-api did.

The credits are the text's own lines as written (inventory-app#2936):
`author`, `copy_editor`, `translator` and `translation_copy_editor`, from
the four `*_credit` columns, with no Author names and no fallback to them.
`credit_cvs` lists the CVs of the Authors in the text's credits list
(`[{ name, curriculum }]`, in the text's language, in credit order). The
site reads it on Sharing History records only, as legacy did: hovering a
credit line that is exactly one of those names shows that CV.

Explore's own row for a monument that is another database's record ships
apart, as `explore`: Explore's `name` for it (legacy lists monuments by that
name) and, now and then, Explore's own texts (`description`, `how_to_reach`,
`practical_information`, `further_readings`). It is never mixed into the
record's own fields.

## partners.json

Explore has no partner directory: its partners are the holders of the
shipped items, which a sheet names, and the museums the monuments are
(a location's `monuments[].museum_ids`, G19, #2177; pass 10 M2), whose texts and pictures a sheet shows. The shape
is the shared one (decision D4); `level`, `parent_id` and `project_uuids`
come from the curated hierarchy of the items' projects, where it has them.
A partner's translation also carries a museum's `also_known_as`,
`how_to_reach` and `opening_hours` (legacy `museumnames`), which legacy
shows when a monument is the museum.

## Links to the new sites

Every text and field of the package (all files but `manifest.json`) has its
legacy site addresses rewritten to the new sites' pages (pass 3, B1): an
address viewer-core's legacy address table knows (`legacyAddressRoute`, the
same table the viewers rewrite links with at render time) becomes
`<site origin>/#<route>`, the origins from `shared/sites.mjs`. Other
addresses stay as they are.

## glossary.json, countries.json, languages.json

As in every package. The glossary is the entries a spelling of the shipped
items or collections references. A country is keyed by its ISO-3 `id`;
`iso2` is its ISO 3166-1 alpha-2 code, derived from that id (pass 1).
`backward_compatibility` is legacy's two-letter code, which differs from ISO
for 37 countries (`gbr`: `uk`, not `gb`); like every record's, no logic
reads it (it was `code` until pass 6, A11).

## Numbers (staging, 2026-09-29)

Against the live API, per the analysis doc's parity map:

| | Package | Live |
|---|---|---|
| Themes | 6 | 6 |
| Countries | 23 | 23 |
| Territories | 18 | 18 |
| Locations | 649 | 649 |
| Itineraries | 12 | 12 |
| Sub-itineraries | 114 (109 exhibition trails, 5 location routes) | 114 |
| Monument ids on location memberships | 1,693 | 1,693 |
| Monument positions on location memberships | 1,681 | 1,681 |
| Itinerary pictures | 12 | 12 |

Twelve monuments have no position in legacy either. The comparison story
(E.6) checked every record legacy serves by its key, and each location's
monument list (G18 brought the last two monuments).

In all, 962 collections (the tree's 826, and 136 Travels locations for the
historical backgrounds) and 3,192 items: 1,983 monuments, their 878 details
and 331 linked objects. Also 104 partners (48 of them the museums 47
monuments are) and 404 glossary entries.

## Verification

- Two exports of one database are byte-identical, apart from `generatedAt`.
- The counts above are re-read from a staging export.
