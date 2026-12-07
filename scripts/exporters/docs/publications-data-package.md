# Publications data package — specification

Date: 2026-11-12 · Story [#2536](https://github.com/museumwithnofrontiers/inventory-app/issues/2536),
epic [#2514](https://github.com/museumwithnofrontiers/inventory-app/issues/2514) (M14).

One package, `@museumwnf/publications-data`, for one website: the
Publications site that replaces <https://books.museumwnf.org>. It is produced
by its own exporter, `scripts/exporters/publications`, driven by the
`standalone` instance file `instances/publications.json`. The model behind
it is part 2 of the M14 proposal ("Publications and Travels in the
Inventory", 2026-11-12); the decisions are on #2517.

## Scope

Publications is no project and no collection tree. The scope
(`src/core/scope.ts`) is:

- **every publication** (legacy `bookbase`), in display order;
- **the exhibition trails they accompany** (`publication_collection`);
- **as references only**, the items a publication catalogues
  (`publication_item`) and its trails' entries (the trails' own members).
  A publication reaches a trail entry through its trail: nothing derivable
  is stored twice, and nothing of the item's sheet is copied.

The editions legacy hides (`visible` false, D-P2) ship nowhere, nor do their
covers, pages and PDFs. A shown edition ships its "Get It From" shop links
(`shop_links`, pass 10 S1, replacing D-P8); no availability ships.

A linked collection is a trail only when it is an exhibition trail in the
Travels site's tree (the collection with the purpose its instance file names,
`item_scope.root_purpose`): any other collection an editor links gets no
trail link, since Travels would not show it.

## Ready to display (pass 1)

The website holds no business rule: every choice it made from the data is
made here and shipped as its result (`src/core/site-view.ts`, written by the
last step of the export, `SiteViewExporter`). Those fields are marked
*display* below:

- a book's languages, the language it opens in and its versions per language;
- a version's texts, its own first and the book's otherwise, under display
  names;
- a tile per book and language, and the page of a book in a language where it
  has no version;
- the categories with their books in order;
- the search: the choices of its selects, and the values each book is matched
  on.

No legacy key or legacy code drives the package or the website. The records
still carry `backward_compatibility`, their legacy key, only to compare the
package with legacy: nothing reads it (dropped in 1.0.9, shipped again from
1.0.10). An edition's raw `texts` are replaced by its `display` (1.0.9). The
import's raw `extra` and `manifest.projectKeys` are not shipped (1.0.10).

## File layout

```
manifest.json
publications.json
editions.json
tags.json
references.json
trails.json
countries.json
languages.json
translations/
  publications.<lang>.json
  countries.<lang>.json
LICENSE.md
README.md
```

Translations keep the layout of every package, `translations/<entity>.<lang>.json`.

## manifest.json

- `kind: "publications"`, `rights`, `languages` (every language in the
  database), as every package.
- `site.key: "publications"`; `site.languages`: the languages of the
  publications' translations, with their native labels; `site.names`: the
  site's name from its instance file (`{ "en": "MWNF Books" }`); `site.origin`:
  the site's address, from its instance file (see *Links to other sites*).
- *display* `site.categories`: the site's lists in menu order,
  `{ slug, category, publication_ids }`: `virtual-museum-books`,
  `travel-books`, `educational-books`, `other-books`. Legacy's "NEW" list is
  not in the package: which books are new is the site's own rule, from the
  editions' `publish_year` (decision U2, 2026-12-05); `category` is the `publications.json` value the list holds, and
  `publication_ids` its books by their country's English name (none first),
  then in display order.
- *display* `site.search_options`: the choices of the search's selects,
  `language`, `country`, `subject`, `publisher` as `{ value, label }` sorted by
  English label, and `type` as `{ value, key }` (`key` names the website's own
  text for the format).
- *display* `site.language_names`: each language a book or version is in,
  by its own name; a language the database has no own name for is left out
  (the site shows its code).
- `projects`: the publications' projects, each with its `home_site` and its
  `name` per language, from the project's root collection (the collection
  with no parent in the project's context).

## publications.json

One record per work:

| Field | |
|---|---|
| `id`, `internal_name` | |
| `backward_compatibility` | its legacy key (`mwnf3:bookbase:<id>`), for comparison with legacy only: nothing reads it |
| `category` | `exhibition-trail`, `virtual-museum`, `educational`, `gallery`, `other` |
| `project_id`, `country_id`, `language` | `language` is the work's main language code |
| `status`, `display_order` | `status` is always `published`: a publication *In preparation* ships nowhere, nor do its trails and catalogue items through it, and no other package links to it (`shared/drafts.mjs` `publicationShipped`) |
| `cover` | the cover rendition `{ url, alt_text, photographer, display_order, edition_id }`: the cover of a shown edition in the main language, else of another shown edition, else one with no edition; null when it has none |
| `pages` | the sample pages, as renditions of the same shape |
| `documents` | the work's PDFs that belong to no edition: `{ id, kind, url, language }`, `kind` `sample` or `credits` |
| `edition_ids`, `tag_ids`, `trail_ids`, `catalogue_item_ids` | the ids of its records in `editions.json`, `tags.json`, `trails.json` and `references.json`, in order |
| `languages` | the codes it has a translation in |
| *display* `category_slug` | the address of its list in `site.categories`, or null |
| *display* `available_languages`, `default_language` | the languages it has a version in (those of its texts when it has no version), sorted; the one its page opens in: its main language where available, else the first, else its main language; null for a book with no language at all (the site opens it in its own default) |
| *display* `edition_ids_by_language` | per available language, its versions newest year first, then in their order |
| *display* `tiles` | per available language, `{ edition_id, cover, title, subtitle, author, formats }`: the first version's cover and texts, the book's texts where the version has none, the book's own cover only with no version in that language; `formats` the versions' bindings, once each |
| *display* `book_views` | per available language where it has no version, `{ cover, display }`: its own cover's URL (or null) and its own texts, in the shape of an edition's `display`; what its page shows there. Empty where every language has a version |
| *display* `search` | what the search matches: `titles` and `authors` (folded: lower case, no accents) of its texts in every language and of its versions' own texts, `isbns` (digits), `languages`, `formats`, `publishers`, `country`, `subjects` (tag ids) |

Renditions are `/pub/{path}` URLs on the image base URL, burned like every
attached image (D-P5). Documents are `/doc/{uuid}.pdf` URLs (ADR 004). A
document whose file never synced (it keeps the size placeholder 1: legacy
names some files that do not exist) is left out, as is one not yet stored
under its `/doc` name, with a warning. Images follow the other exporters,
which ship every attached image row.

## translations/publications.\<lang\>.json

Per publication: `title`, `subtitle`, `description`, `introduction`, the
three credit lines as printed, `author_credit`, `photography_credit`,
`coordination_credit`, and its `note` (pass 10, M6). The text is the publication's project's context, the
default context for a work without a project (D-P7).

*display*: every publication also carries `country` and `project`, its
country's and project's names in that language where the database has them
(no name is filled from another language: the site falls back to the English
entry's name at runtime), so a book with no text in a language can still
have an entry there; and a
book with texts there carries `display`, the texts its page prints when it has
no version, in the shape of an edition's `display`.

## editions.json

One record per shown version (one language × publisher × format × edition):
`id`, `publication_id`, `backward_compatibility` (its legacy key, for
comparison only), `language`, `format`
(`print`, `print-on-demand`, `ebook`), `edition`, `publish_year`, `isbn`,
`publisher` (text, D-P4), `page_count`, `image_count`, `plan_count`,
`dimensions`, `binding`, `display_order`, `cover` (its cover rendition, or
null), `documents` (its sample and credits PDFs) and `shop_links` (its `shop`
links, `{ title, url, order }` in Display order; pass 10, S1). The edition's own texts,
where its page prints texts that are not the publication's (its translation
in its language, pass 10, M6), are folded into its `display`: `''` where the
edition has none of a text the publication has. The counts are the edition's
numbers, in `display` too; what legacy wrote after a count's number ("868 +
a DVD with 55,000 supplementary digital images", 3 versions) is a paragraph of
the version's own `note` (pass 11): `display.images` is 868 and
`display.note` reads "A DVD with 55,000 supplementary digital images".

*display*: `display`, the texts the version's page prints: its own where it
has texts of its own, its book's in its language otherwise (the book's `note`
included, since pass 10): `{ title, subtitle, about, more_about,
note, authors, photographers, editors, pages, images, plans }`; `sample_url`
and `credits_url`, its sample and credits PDFs, or null.

## tags.json

The subjects, themes and target readers the publications carry:
`{ id, internal_name, category, language, description }`, `category` one of
`subject`, `theme`, `audience`.

## countries.json

Every country: `{ id, code, internal_name }`, `id` its ISO 3166-1 alpha-3 id
and `code` its alpha-2 code derived from it (`shared/iso-codes.mjs`), null for
an id that is no ISO country (`xxx`, `zzz`). Never the legacy code: until
pass 1 `code` was legacy's (`gbr` was `uk`, `pse` was `pa`).

## references.json

The catalogue items and the trail entries, as references only:

```json
{
  "id": "…",
  "backward_compatibility": "mwnf3:objects:ISL:jo:Mus01:12",
  "type": "object",
  "names": { "en": "…", "fr": "…" },
  "picture": "https://inventory.metanull.eu/pub/….jpg",
  "sites": [
    { "site": "islamicart", "path": "/item/…", "url": "https://museumwithnofrontiers.github.io/islamicart/#/item/…" },
    { "site": "ceramics", "path": "/item/…", "url": "https://museumwithnofrontiers.github.io/ceramics/#/item/…" }
  ]
}
```

`names` is the item's own project's text per language; `picture` its first
picture; `sites` the sites that show it, its home site first, from the
shared rule (`shared/sites.mjs`, D1). The item's sheet stays on its own site.

Each link is the page that opens the item on that site (`shared/pages.mjs`):
on Explore, the monument's main record in its location
(`/monument/<main>?location=<location>`); on Travels, the gallery of the
itinerary that holds it (`/itinerary/<itinerary>?tab=vl`); a detail opens on
its monument's page. A mini-site has no item page, so it is never listed, and
a site with no page for the item is left out: no link leads to "This page
does not exist".

## trails.json

The trails the publications accompany: `{ id, backward_compatibility,
titles, subtitles, site, path, url, entry_ids }`, its page on the Travels
site and its entries (their ids in `references.json`).

## Links to other sites

Every link to another site's page carries `site` (its slug), `path` (the
route) and `url` (`<origin>/#<path>`): a website can use the address as it is,
or rebuild it from the slug and path as viewer-core's `siblingSiteUrl` does.
A site's origin is its instance file's `origin`, or its GitHub Pages address
(`https://museumwithnofrontiers.github.io/<slug>`). The routes are `/item/:id` (Explore: `/monument/:id`),
`/publication/:id` on Publications and `/trail/:id` on Travels.

Links to the old MWNF sites ship already on the new sites (pass 12): every
legacy address of a site that has a new one, in any file (the manifest's
project `site_url`, `related_database_url` and `artistic_introduction_url`,
links inside texts and fields), is written as that site's new address,
`<origin>/#<route>`, through `shared/new-site-links.mjs` and viewer-core's
`legacy-addresses` table, as the dxa and Explore packages do. Any other link
(an address the table has no route for, `www.museumwnf.org`) ships as it is. The editions' and publications' texts (`display.about`, a description) are written so too.
