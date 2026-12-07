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
  language (`name` left out where the country has none in that language), the menu's without the instance file's hidden countries;
  a theme's `names` only in the languages its project has a name in;
  `books_url`, the Publications site's address; `root_id`, the Travels root,
  whose texts' `introduction` is the home page's text (pass 3).

Links to the old MWNF sites ship already on the new sites (pass 12): every
legacy address of a site that has a new one, in any file (the manifest's
project `site_url`, `related_database_url` and `artistic_introduction_url`,
links inside texts and fields), is written as that site's new address,
`<origin>/#<route>`, through `shared/new-site-links.mjs` and viewer-core's
`legacy-addresses` table, as the dxa and Explore packages do. Any other link
(an address the table has no route for, `www.museumwnf.org`) ships as it is. Legacy Travels pages with no new one (the tours' `tourdetails.php`, the booking form) stay on travels.museumwnf.org.

## collections.json

Explore's collection shape. An exhibition trail also carries:

| Field | |
|---|---|
| `entries` | its entries, `{ id, display_order, texts }`: the reference's id in `references.json`, and the placement's texts per language under the model's names (`description`, legacy's justification of the entry; `title`, `caption`…). `contextual_descriptions` before 1.0.11 |
| `partners` | the partners it links, `{ id, level }`: its "Starting point" museum at level `partner` (D-T6), whose record is in `partners.json` |
| `publications` | the publications that accompany it, `{ id, backward_compatibility, titles, site, path, url }`: the publication's page on the Publications site |

A collection with a cover item (`collections.cover_item_id`; an itinerary's main picture, pass 8) carries `cover_item_id` and `cover_image`, `{ url, alt_text }`, that item's first image (from 1.0.14, the first package after the re-import that set them; left out otherwise).

Every collection image carries `language` (M4, pass 10): the two-letter code of the language it is made for, or null when it serves every language. Legacy keeps a trail's cover and map and an itinerary's sketches as one file per language and shows the page language's: they ship as one image per language, in display order. A site shows a record's images in the page language (and those with no language); a record with no image in the page language falls back by whole record. An image in a language the package does not publish is left out. A picture item's image carries `language` only when it has one. A collection whose cover is a collection image (`collections.cover_image_id`; an itinerary whose main picture is one of its locations' pictures) carries `cover_image_id` and `cover_image`, `{ url, alt_text }`, when that image's collection ships and the collection has no cover item; the itinerary no longer carries a copy of that picture among its own images. Both from the first package after the re-import that sets them.

Every collection also carries `days` (the column) and `child_ids` (its
children in tree order). Its `items` are in display order (then by id; from 1.0.12 no legacy key orders them). Each is `{ id, display_order, extra, texts }`:
`extra` the placement's own (from 1.0.11 no legacy key is put back into it), `texts` the
placement's texts per language under the model's names, where it has some. The display stage adds:

| On | Field | |
|---|---|---|
| a trail | `theme_id` | the project of its monuments (the first one's) |
| a trail | `listed`, `in_menu` | whether the lists show it (its theme isn't one of the instance file's hidden projects), and the menu (its country isn't hidden there either) |
| a trail | `cover_url` | its first picture's address, or null (whatever its language; each trail text also carries its own `cover_url`, below) |
| a trail | `languages`, `book_languages` | `{ code, label }` of the site languages it has texts in, and of its book's titles, sorted by label |
| an itinerary | `number` | its number, I, II…: its place among its trail's itineraries by display order; null when one of them has none (from 1.0.12 no legacy key is read for it) |
| an itinerary | `previous_id`, `next_id` | its neighbours among its trail's itineraries |
| an itinerary | `gallery`, `cover_url` | its pictures `{ url, captions, alt_text }` in the order legacy listed them (location after location: its own, then each monument's and its details'; the itinerary's own last), `captions` only in the languages the picture has one in (from 1.0.11 no other language's caption stands in), `alt_text` the image's language-less text where it has one; `cover_url` the main picture legacy's itinerary list shows: from 1.0.14 the collection's `cover_image` (its cover item's picture; the itinerary no longer carries a copy of it among its own images), else the itinerary's own first image (1.0.13), else null: an itinerary legacy shows no main picture for has none (pass 10, N9; before, the gallery's first picture stood in) |

An itinerary's `description` is its full text and its `introduction` the
shorter text legacy's itinerary page showed, once the importer's pass 6
mapping is imported (legacy `description2` and `description`; before, the
full text was `extra.description_2`).
A text's columns ship under their own names: `subtitle`, `introduction`,
`duration` and `cover_caption` (each when it holds a text). From 1.0.10
(pass 3) nothing goes back into `extra` under legacy's keys: the columns, the
credits (Contributors) and the relations are no longer restored there, so
`extra` is the model's own: a location's `about` (columns only if the site is to show them). A collection's own
`extra` ships as stored; its `days` is the column. The display stage adds to
each text, under named fields: `region` (from `region_territory`, until the
region has a column of its own) and `credits` (every visible Contributor of
each category, one person a line, the site's context first: always
`curators` and `photographers`, and `authors`, `source_text_authors`,
`preparers`, `exhibition_credits`, `local_coordinators`, `local_team` where
the text has some); to a trail's, `country_name` (its country in that
language), `main_locations` (its locations' titles, once each, sorted) and
`book_url` (its book's page in that language), and `cover_url` (M4: its first image in that language or of every language, left out when the trail has images in other languages and none in this one, so the site falls back by whole record); to an itinerary's, `cover_url` (M4, only when it has pictures made for one language, its sketches, and no cover item: its first image in that language or of every language, left out when it has none in this one) and
`location_names` in order. A gallery picture made for one language carries `language` (M4): the site shows it on that language's page only, and falls back by whole record when the itinerary has none in the page language.

### Display stage

`src/exporters/display-exporter.ts` runs last. It reads the files the others
wrote and adds the fields above, so that the website receives what it
displays and holds no business knowledge (`src/core/display.ts`). The site's
own settings are in `instances/travels.json`, `site_settings`, keyed on
inventory ids: `hidden_project_ids` (GPA), `theme_styles` (IAM: `yellow`),
`menu_hidden_country_ids` (`dza`). The fields are additive: what the website
reads today stays until it reads these.

No text is filled in from another language (pass 6): a name, a caption or a
text a record lacks in a language is left out, and the website falls back by
whole record at runtime (the record in English).

## items.json and translations/items.\<lang\>.json

Explore's item shape, without Explore's `filters` and its apart `explore`
row. A monument's text is its Travels row, whatever its project.
`short_description` is that row's own Short description, else a second
context's description. A text carries named fields only (from 1.0.10): its
columns, the four credits as written, `author_credit` (`prepared_by` before),
`copy_editor_credit`, `translator_credit` and `translation_copy_editor_credit`
(from 1.0.12; the linked Author records `author`, `copy_editor`, `translator`,
`translation_copy_editor` are no longer shipped, and nothing falls back from one
to the other),
and its visit information under the model's names, `how_to_reach`,
`practical_information` (`info` before), `contact`, `opening_hours`. The
translation's `extra` is not spread into it. An item's `thg_galleries` are the galleries of the
Galleries site (children of the roots sharing the `galleries-root`
collection's context) that hold it. A picture's `photographer` and `copyright`
are its image's (or its text in that language); no legacy key is read for them.
An item's `related_items` are the site's own links only (from 1.0.14, shared
`link-context.mjs`): links made in the Travels context, its items' project
contexts, the default context, or none. A link another family made (Explore's
related monuments) is not shipped; 1.0.13 shipped 104 of them.

## references.json

The trail entries, in the shape of the Publications package's
`references.json`: `{ id, type, backward_compatibility, names, picture,
sites }`, the home site (Islamic Art) first, each link the page that opens
the item on that site (no mini-site).

## partners.json, glossary.json, countries.json, languages.json

Explore's. The partners are the holders of the shipped monuments and the
trails' starting points. From 1.0.11 a partner's `featured` is the partner's
flag, its `contact_persons` every contact in display order (`partner_contacts`),
its `additional_urls` its links, its texts' `also_known_as`, `how_to_reach` and
`opening_hours` the translation's column and its visit information: no legacy
`extra` key is read. A partner's texts carry the structured address
(`address_line_1`, `address_line_2`, `postal_code`) next to the free-text
`address`, each omitted when empty. A country's `code` is the ISO 3166-1 alpha-2 code of
its ISO-3 id (null for `xxx` and `zzz`), no longer its legacy code.
