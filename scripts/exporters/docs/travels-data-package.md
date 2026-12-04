# Travels data package — specification

Date: 2026-11-12 · Story [#2537](https://github.com/museumwithnofrontiers/inventory-app/issues/2537),
epic [#2514](https://github.com/museumwithnofrontiers/inventory-app/issues/2514) (M14).

One package, `@museumwnf/travels-data`, for one website: the Travels site
that replaces the Exhibition Trails of <https://travels.museumwnf.org>
(D-T1). It is produced by its own exporter, `scripts/exporters/travels`, a
fork of `explore`, driven by the `standalone` instance file
`instances/travels.json`. The model behind it is part 3 of the M14 proposal;
the 2013 tour offers, guides and agencies are not in the inventory (D-T2).

## Scope

The scope (`src/core/scope.ts`) is Explore's tree walk, rooted at the
collection of purpose `travels-root`, with none of Explore's rules for hidden
collections: legacy shows the whole tree. The site's context is the root's own
`context_id`; no legacy key is read to find the root, the tree or the context
(pass 1 of the legacy-free work, 2026-12-04).

- **the collection tree**: the root, the exhibition trails, their
  itineraries and the itineraries' locations, parents first, siblings in
  display order;
- **the items**: the locations' members (the monuments, the site's own
  items) and their own details, with their pictures;
- **the trail entries**, as references only: a trail's own members are
  Islamic Art's objects and monuments, which stay that site's records.

## File layout

```
manifest.json
collections.json
items.json
references.json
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

The shapes are Explore's (`explore-data-package.md`), with the differences
below.

## manifest.json

- `kind: "travels"`, `rights`, `languages`, as every package.
- `site.key: "travels"`; `site.languages`: the languages of the tree's texts
  in the Travels context; `site.names`: the Travels root's title per
  language; `site.origin`: the site's address (see
  [`publications-data-package.md`](publications-data-package.md#links-to-other-sites)).
- `projects`: the projects of the site's monuments (IAM, GPA, D-T3), each with
  its `home_site`. No `trail_projects`: the records name their project. A
  project's `name` is its own name per language (`project_translations`).
- `travels` (display stage, below): `themes`, each `{ id, slug, style, names,
  trail_ids }` (a theme is the project of a listed trail's monuments; `style`
  is the instance file's name for its colours, or null; `trail_ids` its listed
  trails in tree order); `countries` and `menu_countries`, per site language
  the `{ id, name, trail_ids }` of the listed trails' countries sorted by their name in that
  language, the menu's without the instance file's hidden countries;
  `books_url`, the Publications site's address.

## collections.json

Explore's collection shape. An exhibition trail also carries:

| Field | |
|---|---|
| `entries` | its entries, `{ id, display_order, contextual_descriptions }`: the reference's id in `references.json`, and legacy's justification of the entry per language |
| `partners` | the partners it links, `{ id, level }`: its "Starting point" museum at level `partner` (D-T6), whose record is in `partners.json` |
| `publications` | the publications that accompany it, `{ id, backward_compatibility, titles, site, path, url }`: the publication's page on the Publications site |

Every collection also carries `days` (the column) and `child_ids` (its
children in tree order). The display stage adds:

| On | Field | |
|---|---|---|
| a trail | `theme_id` | the project of its monuments (the first one's) |
| a trail | `listed`, `in_menu` | whether the lists show it (its theme isn't one of the instance file's hidden projects), and the menu (its country isn't hidden there either) |
| a trail | `cover_url` | its first picture's address, or null |
| a trail | `languages`, `book_languages` | `{ code, label }` of the site languages it has texts in, and of its book's titles, sorted by label |
| an itinerary | `number` | its number, I, II…: its place by display order once every itinerary of its trail has one, until then the number of its imported record |
| an itinerary | `previous_id`, `next_id` | its neighbours among its trail's itineraries |
| an itinerary | `gallery`, `cover_url` | its pictures `{ url, captions }` in the order legacy listed them (location after location: its own, then each monument's and its details'; the itinerary's own last), each caption resolved per site language (the language's, else English's, else the alt text); the first one's address |

The texts' `extra` ships as the importer keeps it, less the keys the named
fields below replace (`subtitle`, `region_territory`, `curated_by` and
`photo_by` are no longer shipped from 1.0.9): a trail's `local_coordinator`; an
itinerary's `description_2`, `author`, `introduction`, `prepared_by`; an
itinerary's `days` on the collection's own `extra`. The display stage adds
to each text, under named fields: `subtitle`, `region` (from
`region_territory`, until the region has a column of its own, pass 2) and
`credits` `{ curators, photographers }` (every visible Contributor of the
category, one person a line, the site's context first); to a trail's,
`main_locations` (its locations' titles, once each, sorted) and `book_url` (its
book's page in that language); to an itinerary's, `location_names` in order.

### Display stage

`src/exporters/display-exporter.ts` runs last. It reads the files the others
wrote and adds the fields above, so that the website receives what it
displays and holds no business knowledge (`src/core/display.ts`). The site's
own settings are in `instances/travels.json`, `site_settings`, keyed on
inventory ids: `hidden_project_ids` (GPA), `theme_styles` (IAM: `yellow`),
`menu_hidden_country_ids` (`dza`). The fields are additive: what the website
reads today stays until it reads these.

## items.json and translations/items.\<lang\>.json

Explore's item shape, without Explore's `filters` and its apart `explore`
row. A monument's text is its Travels row, whatever its project.
`short_description` is that row's own Short description, else a second
context's description. An item's `thg_galleries` are the galleries of the
Galleries site (children of the roots sharing the `galleries-root`
collection's context) that hold it.

## references.json

The trail entries, in the shape of the Publications package's
`references.json`: `{ id, type, backward_compatibility, names, picture,
sites }`, the home site (Islamic Art) first, each link the page that opens
the item on that site (no mini-site).

## partners.json, glossary.json, countries.json, languages.json

Explore's. The partners are the holders of the shipped monuments and the
trails' starting points. A partner's texts carry the structured address
(`address_line_1`, `address_line_2`, `postal_code`) next to the free-text
`address`, each omitted when empty. A country's `code` is the ISO 3166-1 alpha-2 code of
its ISO-3 id (null for `xxx` and `zzz`), no longer its legacy code.
