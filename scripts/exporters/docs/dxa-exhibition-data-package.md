# DXA Exhibition data package — specification

Date: 2026-08-27 · Applies to every DXA Exhibition site (pilots:
**the-use-of-colours-in-art** gallery 47/EXHCOLOUR de+en, **water-in-islam**
gallery 56/GalEx6 en; generalizes to all 6 exhibitions). Package/folder names
are the kebab-cased legacy slugs (decision Q4); data values keep the
underscore slugs. Requirements source: `dxa-legacy-analysis.md`.

> **Two producers (decided 2026-11-30, #2727).** `dxa-exhibition` writes this
> contract from imported, legacy-keyed data. `collection-site` will write the
> same contract for a new exhibition made in the panel, from model data only.
> What changes for that producer is in
> [Legacy-free producer](#legacy-free-producer-collection-site) at the end.

An Exhibition package is a **superset of the Gallery package**: everything in
`dxa-gallery-data-package.md` applies unchanged (items = membership union,
tags, partners, glossary, countries, languages, translations layout,
manifest), plus the curated theme layer and exhibition-specific chrome
described here, and one substitution:

1. `gallery.json` → **`exhibition.json`** (richer identity).

> **Corrected 2026-08-28 while building the Colours exporter.** This section
> originally said the global country timeline is *replaced* by the exhibition's
> THG-local timeline. It is not: the live instance serves **both**, from two
> endpoints — `/thg/timeline` returns the exhibition's own 45 events while
> `/events` returns the same 1,390-event, 26-country worldwide merge every
> gallery gets. `has_timeline` / `has_country_timeline` gate nav entries, not
> data (carpets reports both false and still answers `/events` with the
> worldwide list). See "timelines.json / timeline_events.json" below.

## Additional / changed files

```
exhibition.json            ← replaces gallery.json
themes.json                ← the curated tree (the heart of the product)
related_content.json       ← categorized external links
translations/
  themes.<lang>.json       ← theme titles/quotes/presentations + curated texts
```

## exhibition.json

```jsonc
{
  "id": "<collection uuid>",
  "backward_compatibility": "mwnf3_thematic_gallery:thg_gallery:47", // shipped for comparison, read by no logic
  "kind": "exhibition",
  "project_id": "<uuid>",                 // the instance's project_id
  "site": "the-use-of-colours-in-art",    // the site's slug and home page
  "url": "https://…",
  "languages": ["de", "en"],              // every language the collection has a title in
  "languages_enabled": ["en"],            // the instance's languages_enabled
  "titles":    { "de": "…", "en": "…" },  // the collection's title
  "subtitles": { "de": "…", "en": "…" },  // its subtitle
  "headlines": { "de": "…", "en": "…" },  // its quote: the home page headline
  "abouts":    { "de": "…", "en": "…" },  // its introduction (legacy about: empty everywhere)
  "banner_captions": { "en": "…" },       // its cover caption
  "banner_item_id": "<uuid>",             // its cover item
  "homepage_item_id": "<uuid>",           // its cover item, as banner_item_id
  "has_timeline": true,                   // the instance's has_timeline
  "has_country_timeline": false,          // the instance's has_country_timeline
  "partners": [                            // exhibition_partner: bottom-banner strip
    { "partner_id": "<uuid>", "category": "…", "display_order": 1 }
  ],
  "hidden_partner_ids": ["<uuid>", …],     // the instance's hidden_partner_ids: exclude everywhere
  "sibling_sites": [ { "id": "<uuid>", "kind": "gallery", "site": "…", "url": "…", "names": { "en": "…" }, "hidden": false } ],
  "media": [ … ]                           // the exhibition's own audio and video
}
```

**Site settings (pass 8, E2a).** The site's own settings are named fields of
its instance file (`scripts/exporters/instances/<slug>.json`), written once
on 2026-12-06 from legacy's `thg_gallery` and `exhibition_i18n` rows and kept
there by hand: `languages_enabled` (required), `hidden_partner_ids`,
`has_timeline` and `has_country_timeline`. The
exporter reads these names only; the importer-written `collections` blocks
(`thg_gallery`, `exhibition_i18n`) are no longer read for the exhibition
itself. The legacy settings no page reads no longer ship: the legacy `slug`,
`legacy_host` and `mwnf3_project_id` (in `exhibition.json` and
`manifest.exhibition`), `featured`, `live_date` and `image_path`, and in
each sibling and each `gallery_references` entry the legacy `slug` and
`legacy_host` (and a sibling's `image_path`, `featured`, `live_date`): a
page links by `url` / `item_url`.

**The site's pictures and notice are its own (pass 12, E2b/E3).** The banner
and home pictures, the item that captions one when it is not the cover item,
and the welcome notice live in the site's `dataset.config.js`
(viewer-layout's `exhibitionConfig({ banner, home, popup })`) and its locale,
not in the instance file: `exhibition.json` ships no `banner_image_path`,
`homepage_image_path`, `popup_logos` or `popup_logo_show`, and the instance
file has no `banner_image_path`, `homepage_image_path`, `popup` or
`homepage_item_id` (the loader rejects them).

Since the pass 6 re-import (2026-12-06) the texts are the exhibition
collection's own columns, written by the importer (#2917): `subtitle`,
`quote` (legacy exhibition_i18n heading), `introduction` (legacy `about`)
and `cover_caption` (legacy exh_img_caption). The banner's item is the collection's cover item
(`cover_item_id`, dxa-gallery D1 importer), and the home page's the same: a
site whose home picture another item captions names it in its own config
(water-in-islam). The legacy item references (`banner_item`, `homepage_item`) are not read.

Two things about the language fields, both learned from Colours:

- **`languages` and `languages_enabled` are different sets and the difference is
  load bearing.** Colours' UI roster is de+en and every one of its 15 themes has
  German translations, but legacy's `exhibition_i18n.enabled` was `'N'` for German (the instance's `languages_enabled` is `["en"]`) — and
  the live German instance is a shell: `exhibitionTitle: null`,
  `items/count: 5`, `events/count: 0`. Per decision Q2 `languages_enabled`
  decides which per-language builds ship; `languages` only says what text the
  package carries. Do not derive one from the other.

The sponsors' logos (`exhibition_logo`) are not in the package. Each website
keeps the logos it shows in its own assets: the files, and each one's caption,
link, banner slot and order in its configuration (`sponsorLogos`). The
inventory keeps legacy's values as data, in the exhibition collection's
`extra.logos` (#2463).

## themes.json

The ordered tree, one level of nesting (theme → sub-theme), with the curated
pictures inline:

```jsonc
[{
  "id": "<collection uuid>",              // BC mwnf3_thematic_gallery:theme:47:3
  "display_order": 3,
  "cover_picture_item_id": "<uuid|null>", // E4: theme_cover_image
  "sub_themes": [ /* same shape, no further nesting */ ],
  "pictures": [{
    "picture_item_id": "<uuid>",          // the `picture` child item (type='picture')
    "parent_item_id": "<uuid>",           // the object/monument the picture belongs to
    "display_order": 1,
    "image_url": "https://inventory.metanull.eu/pub/….jpg",
    "related": [{                          // theme_item_related (directional)
      "picture_item_id": "<uuid>",
      "theme_id": "<uuid|null>",          // pass 6: the theme of THIS exhibition placing the target —
                                          // the theme showing the source first, then one placing the
                                          // source too, then tree order; null when none places it
      "descriptions": { "en": "…" }        // directional text, per language
    }]
  }]
}]
```

Per-language curated texts go to `translations/themes.<lang>.json`, keyed by
collection/picture ids:

```jsonc
{
  "<theme collection id>": { "title": "…", "quote": "…", "presentation": "…" },
  "<theme id>/<picture item id>": {
    "contextual_description": "…",         // the placement text's description (collection_item_translations)
    "image_caption": "…"                   // the placement text's caption
  }
}
```

Since pass 6 both are read with the shared `placementTextsSelect` /
`placementTexts` (the placement's texts under the model's names); no legacy
key, the collection's or the text's, is selected.

Why pictures reference **both** the picture item and its parent: the theme
page renders the selected picture + curated text, and links "see the full
record" to the parent's item sheet (`/database-item/<parent BC>`). Parent
items are guaranteed present in `items.json` (they are members of the
exhibition collection universe; verify during implementation for the 26
E2-recovered Explore/Travel pictures — their parents come from the Explore/
Travels item families).

## manifest.json note

Identical spec to the Gallery package, `manifest.projects` included (epic
#1727 phase 2): one entry per project UUID referenced by anything this
package ships, keyed by that UUID, with a per-language `name` (from the
sibling Collection's translations) and the three nullable URL columns
(`site_url`, `related_database_url`, `artistic_introduction_url`). Collected
from the member items' `project_id` (`items.json`) plus the exhibition's own
native project (`exhibition.projectId`), the same way as the Gallery package.
An exhibition's entry also carries the project's `backward_compatibility`:
legacy's item sheet names a monument's architects "Architect(s) /
Masterbuilder(s)" for a Discover Islamic Art or Explore record and "Artists"
otherwise, by the project's code. Each entry also carries `home_site`, the
slug of the site that is home to the project's records, by the Gallery
package's rule: a website derives each project's source chip from it (an
exhibition's own project is the exhibition's site, the galleries' common
project has `null`).

## items.json note

Identical spec to the Gallery package, `related_items` included: an entry
outside the exhibition carries `names`, `country_id` and `image` too, and
every entry its `type`. The exhibition's own pseudo-project
items (EXHCOLOUR/GalEx6) are ordinary members; `project_id` distinguishes
them from borrowed items so the sheet can suppress the "source database" link
for purpose-authored records exactly as legacy does
(`projectSourceIsExhibition` in the API response).

Each language's text also carries `period_activity`, the artist's period of
activity that the sheet prints on a line of its own under the artist, and,
for an mwnf3 monument, `institution`: the responsible institution as that
language's row writes it, which legacy's sheet prints instead of a holding
museum. A Sharing History monument's institution is its `holder`.

`exhibition_references` is the Gallery package's field too: the exhibition
pages that show the item, as legacy's exhibitions-client item sheet listed
them under "On display in → Exhibition(s)", this exhibition's own pages
among them (inventory-app#2379).

## partners.json note

Gallery spec plus (including `project_uuids`, epic #1727 phase 2 — see the
Gallery package's partners.json section):

- Institutions (monument owners) and museums both appear; the viewer routes
  museums to partner pages and institutions to institution pages by partner
  `type` (already in the shape). **The count therefore matches neither legacy
  endpoint alone.** Legacy splits them because it has two page templates and one
  query each — Colours answers `/partners` with 75 and `/institutions` with 11,
  two of which appear on both — and the package ships their union, 85. Check a
  fork against the union, never against `/partners`.
- **Legacy's two hardcoded exclusions must be reproduced.** The final CTE of
  `app/MWNF/SQL/mwnf3/Partners.blade.php` drops `uk/Mus51` and `us/Mus51` by
  name from every DXA partner list, with no explanation in the source. The
  amulets and carpets forks recorded the rule and skipped it because it matched
  nobody there; on Colours both rows hold member items (6 and 17) and skipping
  it ships 77 museums instead of 75. Since pass 6 the two are named by their
  partner ids, `EXCLUDED_PARTNER_IDS` in
  [`../dxa-exhibition/src/exporters/partner-exporter.ts`](../dxa-exhibition/src/exporters/partner-exporter.ts),
  not by legacy key.
- Entries listed in `exhibition.json.hidden_partner_ids` are exported but
  flagged — the viewer must exclude them from every list/profile page while
  their items still render (legacy behaviour: the museum is hidden, the item
  is not). The list holds museums (`exhibition_hidden_mwnf3_museums`) and,
  since MWNF-655 (2026-11-16), monument institutions
  (`exhibition_hidden_mwnf3_institutions`), both ticked in the Virtual Office.
- **A partner's map** is its `latitude` / `longitude` / `map_zoom`. A museum
  carries them itself; an institution has none of its own, and the importer
  takes them from its Virtual Office "All Partners" record, as dxa-api does
  since MWNF-656 (2026-11-16).
- **A partner is named only in the languages it has a row for** (pass 6).
  dxa-api fell back to `museums.name` (the partner's `internal_name`) for a
  museum with no name row in a language; the package no longer does: an
  internal name is no display name, so a partner with no row in a language is
  absent from that language's `translations/partners.<lang>.json`, and a
  viewer falls back as it sees fit. Each translation also carries
  `address_line_1`, `address_line_2` and `postal_code`.
- `own_project` is the Gallery package's field too: the project the partner
  record belongs to, with its tier there and whether it is an exhibition's,
  which legacy's partner list badged each partner with (inventory-app#2379).
  Since pass 6 it also carries `tone`: `exh` for an exhibition's project,
  else the tone of the project's home site (as the Gallery package), null when
  none.

## related_content.json

The exhibition collection's links that carry a reading-list `category`,
read as they are (pass 6, decision D3): one entry per link, never paired or
deduplicated on a legacy id — the importer writes each legacy entry once
(inventory-app#2924). Plus the bibliography-only blocks (`kind: "text"`): the
exhibition's bibliography, its texts' `bibliography` column split into its
entries (M3, pass 10), block n with Display order n, category 1 and
`texts` by language, and no `legacy_id`; an entry the importer could not
file there still comes from the collection's `extra.further_readings`.

```jsonc
[{
  "id": "<link uuid>",                   // pass 6
  "language": "en",                      // pass 6; null = for every language (texts keyed "und")
  "category_id": 3,                      // the site names it (site-i18n)
  "kind": "link",                        // link | document | text — by the url: absolute = link, a path = document
  "display_order": 1,
  "url": "https://…",                    // kind link
  "document_path": "thematic_gallery/…", // kind document: a path on the legacy media server
  "titles": { "en": "…" }, "descriptions": { "en": "…" },
  "authors": "…", "type_resource": "…", "further_reading": "…",
  "entity_country": "…", "entity_location": "…"
}]
```

Order: category, Display order, title, then id. A database imported before
inventory-app#2924 still holds an untranslated base link beside each
translated one, and ships both.

## media

Exhibition/theme audio+video (`exhibition_audio/video` assigned by
`theme_audio/video` → `collection_media`, keyed
`mwnf3_thematic_gallery:theme_<audio|video>:<media>:<gallery>:<theme>`) ride on
a `media` array: `exhibition.json`'s for theme 0 (legacy's About page), each
`themes.json` theme's and sub-theme's for its own. The shape is item media's,
`{ type, title, description, url, language }`: the collection's links of type
`audio` or `video` with no reading-list category, in their Display order, then
id (pass 6: no longer each kind in legacy's order by the media's legacy id). Legacy listed the rows of
the page's language under "Related Audio/Videos" (exhibitions-client
ThemeComponent). The related content's links (those with a category, a video
among them) are not media; they go to `related_content.json`.

## timelines.json / timeline_events.json

**Both chronologies, in one pair of files** (corrected 2026-08-28 — see the
note at the top):

| `source` | Keyspace | Scope |
|---|---|---|
| `mwnf3` + `sharing_history` | as in the Gallery spec | the worldwide country timeline, 37 timelines / 26 countries / 1,390 events — identical on every DXA site |
| `thg_local` | `mwnf3_thematic_gallery:timeline:{gallery}` | the exhibition's own narrative chronology — Colours: 1 timeline, 45 events (English only in the data, despite the de+en expectation); Water in Islam: none |

The local timeline has **no `country_id`** — it is a chronology of a subject,
not of a place — so it contributes nothing to `countries.json` and a viewer must
not fold it into the per-country merge. That is what the `source` field is for.
Reference implementation: `selectTimelines` and `orderTimelines` in
[`../dxa-exhibition/src/exporters/timeline-exporter.ts`](../dxa-exhibition/src/exporters/timeline-exporter.ts),
pinned by `tests/unit/pass6-legacy-free.test.ts`. Since pass 6 the local
timeline is the one whose `collection_id` is the exhibition (no key pattern);
the worldwide ones are the timelines of the collections the instance names in
`timeline_collection_ids`: Discover Islamic Art (`0227731c-…`, the 18 HCR
country chronologies, #2923) and Sharing History exhibition 2 (`800eafca-…`,
19), legacy dxa-api's two sources. An instance that names none ships no
worldwide timeline. `source` is
`sharing_history` when the timeline's collection belongs to a project homed at
Sharing History, else `mwnf3`. Order: no country first, then country, then
source (`thg_local`, `mwnf3`, `sharing_history`), internal name, id.

## Pass 6: the Inventory model only (2026-12-05)

The exporter reads the model — instance files, contexts, projects, Display
orders, ids — and no logic reads `backward_compatibility` to choose, order,
filter, name or link anything (it still ships as a passthrough). It invents no
text: nothing is filled from another language, context or record, and no
`internal_name` stands in for a display name. Every change is additive; the
old fields keep shipping. New and changed fields, by file:

| File | Field | Meaning |
|---|---|---|
| `exhibition.json` | `site`, `url` | The instance's site slug and its home address (shared `sites.mjs`) |
| `exhibition.json` | `sibling_sites[].site`, `.url` | Each sibling's site slug and home address. Siblings: the galleries under the galleries root, then the exhibitions under the exhibitions root sharing its context, each by Display order then id |
| `exhibition.json` | `hidden_partner_ids` | Read in the collection's order, each once, checked against `partners` |
| `manifest.json` | `projects.<id>.tone` | The project's tone (`exh` for an exhibition's, else its home site's: `isl`, `awe`, …; null when the site has no tone); names now from `project_translations` |
| `items.json` | `sort_key` | The exhibition's default order as a rank from 0: by English country name, English partner name, the item's placement Display order in the exhibition, internal name, id |
| `items.json` | `notice` | Legacy's notice under the sheet: whether the item's project is one of the instance's `notice_project_ids` (false when the file names none). The six online exhibitions name Explore Islamic Art Collections (`928f5e0d-53e3-5f53-b9c2-5af389c30dd4`), the project the sites listed as `noticeProjects` |
| `items.json` | `source_url` | The item's page on its project's home site; null when this site is that home or the project has none |
| `items.json` | `details` | A monument's details, each with its name per language and Display order, as the Gallery package |
| `items.json` | `artist_names_by_language` | The artist line per language: a Sharing History record's own spelling in each language that has one, else the record's artist entities in every language its text has (dxa-exhibition only; `artist_names` stays, a Sharing History record's in English only) |
| `items.json` | `gallery_references[].site`, `.url`, `.item_url` | The gallery's site slug, home address and the item's address there; `name` is the gallery's title, never its internal name. Every placement on display counts (as dxa-gallery's inventory-app#2908): no placement is left out by an `extra.membership` key |
| `items.json` | `exhibition_references[].order` | The Gallery package's field: 1-based order; the viewers rank by it. `legacy_order` no longer ships (pass 10 E7) |
| `items.json` | `related_items[].url` | The related item's page on its home site, null when none; related items by English name, then id |
| `items.json` | `images[].photographer`, `.copyright` | The flat values are the English ones only (the per-language maps are unchanged) |
| `themes.json` | `pictures[].related[].theme_id` | See themes.json above; related pictures are the links in the exhibition's own context, by the target's English name, then id |
| `countries.json` | `iso_code` | The two-letter code derived from the three-letter id; `code` still ships |
| `partners.json` | `own_project.tone` | See partners.json above |
| `partners.json` | `contact_persons`, `featured` | Same fields: the contacts are the partner's `partner_contacts`, every one in display order (shared `partnerContacts`; legacy kept at most two), each with the fields it has; `featured` is the partner's `featured` column |
| `related_content.json` | `id`, `language` | See related_content.json above |

Text, the whole record per item (decision C): every one of an item's texts
comes from one context, the first of the exhibition's context, the item's
project's context (an item with no project: the one context it has text in,
none when several), then the instance's `text_context_ids` in order, that holds
any text of the item; never fields or languages of two contexts. The export logs
each item whose text came from a `text_context_ids` context. A language with no
row in that context is not the item's. `short_description` is the text's own
`short_description` column (legacy `description2`, decision A1): one text per
legacy row, in the item's own context; a record with no long text shows it in
its place. No EPM context is read.

The text's fields are read from the model's columns (shared
`itemColumnFieldsSelect` / `itemColumnFields`, `visitInformationFields`,
`pictureCredits`), never rebuilt into legacy `extra` keys; the package keeps
its field names (`province` from `region`, `period_activity` from
`artist_period_of_activity`, `scriber` from `scribe`, `linkcatalogs` from
`catalogue_references`, `catalogue_holding_link` from the catalogue link,
`copyright` from `image_rights`, `institution` from the visit information).
The credits are the text's linked Author records only, as legacy's
exhibitions-client printed them from dxa-api's authors table (#2932, N6): no
as-written `*_credit` column fills in, so an Explore or Travels text shows no
author line, as in legacy. A Sharing History text's
`alternate_name` is its "Also known as", kept in its `extra` (`name2`); the
column holds its second name.

### After the re-import (2026-12-06)

The items pass 6 left for the re-import, done: no logic reads a legacy key.

| File | Field | Change |
|---|---|---|
| `exhibition.json` | `subtitles`, `headlines`, `abouts`, `banner_captions` | The collection's own `subtitle`, `quote`, `introduction` and `cover_caption` (X17); the site settings are the instance's named fields (pass 8, E2a) |
| `exhibition.json` | `banner_item_id`, `homepage_item_id` | The collection's `cover_item_id`, both. A site names another item in its own config. No legacy item reference |
| `items.json` (translations) | `short_description` | The own text's column only (X18, decision A1); no EPM context |
| `items.json` | `tag_ids` | The tags of the five facet categories, by category |
| `tags.json` | `legacy_tag_id` | **Removed.** The tags are chosen by category (artist, dynasty, material, subject, type), not by a `thg:tags:` key. A facet value is the tag id; an old link's legacy facet value is the site's to map, in its own `legacyPaths.tags` (viewer-core 2.33.0 or later), as the galleries' (N6) |
| `timelines.json` | — | The worldwide timelines are the instance's `timeline_collection_ids` (X7), no key pattern |

### Pass 10 (E7): dead legacy fields removed

| File | Field | Change |
|---|---|---|
| `items.json` | `exhibition_references[].legacy_order` | **Removed** (read off legacy keys; the viewers rank by `order`, as in the Gallery package since pass 8) |
| `related_content.json` | `legacy_id` | **Removed**, on links and further-reading blocks (no viewer keys or pairs on it) |
| `themes.json` | `pictures[].related[].theme_backward_compatibility` | **Removed** (`theme_id` names the theme) |
| `countries.json` | `code` | **Kept**: the exhibition viewer still reads it to name a related-content entry's `entity_country` (`uk`, `ma`) and the timeline gallery's country filter |

`backward_compatibility` itself still ships where it did.

### Pass 10 (V5x): links on the new sites

Every legacy MWNF address of a site that has a new one, in any file (the
manifest's project addresses, the partners' `additional_urls`, links inside
texts), ships as that site's new address, `<origin>/#<route>`, through
`shared/new-site-links.mjs` and viewer-core's `legacy-addresses` table, as the
Gallery and Explore packages do. Any other link ships as it is.

## Sizing expectation

Both pilots **as measured** (the estimates this section first carried — 117+24
items, 26 themes, ~150 pictures for Colours; ~424 items and 18 themes for Water
in Islam — were wrong everywhere except Water in Islam's picture count):

| | Colours (2026-08-28) | Water in Islam (2026-08-29) |
|---|---|---|
| Members | 171 (24 native EXHCOLOUR + 147 borrowed from seven projects) | 495 (314 native GalEx6; legacy publishes 492) |
| Theme tree | 5 + 10 | 6 + 22 |
| Curated pictures | 194 | 432 |
| Partners shipped | 85 | 128 (117 after the E6 hidden eleven) |
| Facet tags | 293 | 245 |
| Glossary terms | 147 | 249 |
| Related content | 10 | 5 in legacy, **0 imported** — see the Water in Islam README |

Both are far below the existing gallery packages.

Two counting traps worth knowing before comparing a fork against these numbers:

- **Themes and sub-themes are both `collections.type = 'theme'`**; the nesting is
  `parent_id`. Counting the type gives 15, counting the tree gives 5.
- **The theme id in the keyspace is not the display order.** Colours' five
  top-level themes are 0, 1, 2, 3 and **11**, displayed 1–5, and theme 6 does not
  exist at all.

## Reference implementation

[`scripts/exporters/dxa-exhibition`](../dxa-exhibition/README.md) (epic
[#1734](https://github.com/museumwithnofrontiers/inventory-app/issues/1734), story
[#1912](https://github.com/museumwithnofrontiers/inventory-app/issues/1912)) implements this
specification, parameterised per site by an
[instance file](../instances/README.md) rather than a fork. It replaces the two
exporters that originally proved the specification against the live legacy
API, both verified and now retired ([#1913](https://github.com/museumwithnofrontiers/inventory-app/issues/1913)):

**the-use-of-colours-in-art** (`instances/the-use-of-colours-in-art.json`, site
note [`../instances/the-use-of-colours-in-art.md`](../instances/the-use-of-colours-in-art.md),
validation [`../docs/validation/the-use-of-colours-in-art-2026-08-28.md`](validation/the-use-of-colours-in-art-2026-08-28.md))
— [story #1546](https://github.com/museumwithnofrontiers/inventory-app/issues/1546) — matches
the live legacy API exactly: items, themes (per theme, all fifteen), pictures,
tags, both timelines, related content and partners all exact. Every
correction marked above was found by counting against the running site, and
each had a wrong-looking alternative that still produced plausible output.

**water-in-islam** (`instances/water-in-islam.json`, site note
[`../instances/water-in-islam.md`](../instances/water-in-islam.md), validation
[`../docs/validation/water-in-islam-2026-08-29.md`](validation/water-in-islam-2026-08-29.md))
— [story #1548](https://github.com/museumwithnofrontiers/inventory-app/issues/1548), forked from
Colours at the time and now sharing the same exporter — its value to this
specification is the three claims it **tested** which Colours alone could only
assert:

- `has_timeline` / `has_country_timeline` gate navigation, not data. Colours has
  a local chronology and reports `true / false`; Water in Islam has none and
  reports `false / false` — and both answer `/events` with the identical
  1,390-event worldwide merge.
- `languages` and `languages_enabled` are separate fields: they differ on
  Colours (de+en carried, en published) and agree on Water in Islam (en only).
  Deriving either from the other breaks one of the two.
- The theme id in the keyspace is not the display order. Colours' top-level
  themes are 0, 1, 2, 3, **11** in display order 1–5; Water in Islam's are 0–5
  in order. A rule re-derived from either site alone is wrong for the other.

It is also the first package where `hidden_partner_ids` is non-empty (eleven
museums), which is what makes the partner count check meaningful: the shipped
128 minus the hidden eleven is legacy's union of 117, exactly.

## Per-language deployment (decision Q2)

The package always carries **all** enabled languages (`languages_enabled` +
per-language translation files). Per decision Q2 the websites ship as
**per-language builds** (strict legacy parity): Colours deploys separately for
de and en, Water in Islam for en. The split happens at viewer build/deploy
time — one package feeds all language builds of its exhibition.

## Legacy-free producer (collection-site)

Decision 2026-11-30 (#2727, guide
[`docs/deployment/new-collection-site.md`](../../../docs/deployment/new-collection-site.md)
§B): an exporter packages the data in the shape its viewer reads, and the
viewer knows nothing of how the inventory stores it. So a new exhibition made
in the panel ships **this** contract, not a model-shaped package. The
`collection-site` exporter keeps its selection rules R1–R8 (its README) and
adds a writer stage that turns their result into the files below. Nothing it
writes is read from `backward_compatibility` or `extra`, and no legacy key
appears in the package.

### Codes: three-letter ISO ids are the basis

The inventory identifies a language by its three-letter ISO 639 code
(`eng`, `fra`, `deu`) and a country by its ISO 3166-1 alpha-3 code (`jor`,
`sau`). Every selection, join and fallback in the exporter works on those ids.

Where the viewer needs a two-letter code, the writer converts the id **at
output**, through a fixed ISO table: ISO 639 three-letter → ISO 639-1
(`eng` → `en`), ISO 3166-1 alpha-3 → alpha-2 (`jor` → `JO`, written lower
case, `jo`). The conversion is a property of the standard, one to one, and
needs no database. It **never** reads the legacy two-letter codes kept in
`languages.backward_compatibility` and `countries.backward_compatibility`:
they are not ISO, and some are another country's or language's ISO code.

| Inventory id | Legacy code | ISO two-letter |
|---|---|---|
| `swe` | `se` (ISO: Northern Sami) | `sv` |
| `slv` | `si` (ISO: Sinhala) | `sl` |
| `zho` | `ch` (ISO: Chamorro) | `zh` |
| `aus` | `al` (ISO: Albania) | `au` |
| `gbr` | `uk` (not ISO) | `gb` |

The tables live with the exporters (`scripts/exporters/shared/`), next to
`country-codes.mjs`, which stays the legacy ↔ ISO3 map for the legacy
producers. Where a code is written:

- **Languages**: the `<lang>` of `translations/<entity>.<lang>.json`, the
  keys of every per-language map, `site.languages`, an item's `languages`.
  The viewer needs two-letter codes there: English as `en` is its base
  language (`useExhibitionData.js` l.38), and it hides an item whose texts
  don't include `en` (l.78).
- **Countries**: `countries.json` `code`, the value of the country facet and
  of `?country=`. Every reference to a country (`country_id` on items,
  partners, timelines) stays the ISO3 id.

Two consequences:

- **English is required.** A member or collection with no English text is a
  readiness `error`, not a `warning`.
- **viewer-i18n's exhibition catalogue is keyed on legacy codes** (`se` for
  Swedish). A legacy-free site in Swedish, Slovenian or Chinese needs that
  catalogue keyed `sv`, `sl`, `zh` first. English, French, German, Arabic,
  Spanish, Italian, Portuguese, Greek, Czech and Turkish are the same in
  both.

### What the writer produces

| File | Built from (model only) | Left out (legacy or site) |
|---|---|---|
| `manifest.json` | The Gallery manifest. `site.languages`: the languages in which the root has a title. `site.names`: the root's titles. `projects[uuid]`: name, the three URLs and `home_site` for each Project a member or the root refers to. | the project's `backward_compatibility` |
| `exhibition.json` | `id`, `slug` (the instance's), `kind`, `languages` and `languages_enabled` (both the site languages), `titles`, `subtitles`, `headlines` (the root's quote), `abouts` (its introduction), `banner_captions` (its cover caption) | `backward_compatibility`, `legacy_host`, `mwnf3_project_id`; and the site's runtime (below) |
| `themes.json` + `translations/themes.<lang>.json` | See *The tree* below | |
| `items.json` + `translations/items.<lang>.json` | The members (R2), under this contract's field names (`scriber`, `linkcatalogs`, `copyright`, `author`…, not the M16 column names). `images[]` with `captions`, `photographers`, `copyrights`. `related_items[]` from the item links R8 ships, in link order (#2791), with the link texts as `justifications`. | `backward_compatibility`; `gallery_references` (legacy hosts) |
| `partners.json` | The holders and the root's partners (R5), `type` as stored (`museum`, `institution`…), `item_count` counted from the members | |
| `countries.json` | The countries referred to, with `code` the ISO 3166-1 alpha-2 | the legacy code |
| `tags.json` | `id`, `category`, `label` | `legacy_tag_id` |
| `dynasties.json`, `glossary.json`, `languages.json` | As in the Gallery spec | |
| `timelines.json` + `timeline_events.json` | The timeline tied to the root (R6), `source: 'site'`. The worldwide country timeline: open, see below | the legacy keyspace patterns |
| `related_content.json` | The root's links (R7): `category` from the link's type, `url`, `titles`, `display_order`. Later, further reading (#2792). | `category_id`, `document_path` |

**The tree.** The viewer finds the About page as the node with
`display_order` 1, routes `/theme/:id` on `display_order - 1`, and
`/:image` on a picture's `display_order` (`useExhibitionThemes.js`
l.133–146). The writer builds:

- **The About node** from the root collection: its id, its title, quote and
  introduction (as `presentation`), and the items placed directly on the root
  as its pictures. `display_order` 1.
- **Each theme**, the root's children in their order, `display_order` 2, 3…
  Sub-themes nest under their theme, numbered 1, 2… among themselves.
- **Each picture**, a placement in its order, numbered 1, 2… A placed
  `picture` item gives `picture_item_id` and its parent as `parent_item_id`;
  a placed object or monument stands for itself (both ids its own) and shows
  its first image. Placement texts give `image_caption` and
  `contextual_description`; related pictures come from item links.
- **Each cover** (`cover_picture_item_id`), the collection's cover item.
  When the panel sets none, the node's first picture that has an image,
  else its sub-themes' first such picture: the themes page shows a theme by
  its cover, and every legacy theme has one.

The numbers are positions, recomputed on each export, so a reorder in the
panel changes the URLs of what moved. Like legacy, a picture URL is not a
permanent link.

**The site's runtime is not in the package.** These are the site's choices,
set in its `exhibitionConfig`. The viewer reads the config first, and
`exhibition.json` only for the legacy packages that carry them:

- the banner and home picture and the item that captions each (the package's
  `banner_item_id` / `homepage_item_id` when the config names no item);
- the welcome popup (a locale entry of the site's);
- the timeline page and the country timeline (`has_timeline`,
  `has_country_timeline`);
- the partners the lists hide (`hidden_partner_ids`);
- the sibling sites;
- the logo strip (already the site's `sponsorLogos`).

### Viewer changes this needs

Each is additive: the explicit field is read when present, today's behaviour
otherwise, so the legacy packages render as before.

| Reads today | Where | Also reads |
|---|---|---|
| tag facets on `legacy_tag_id` | `useExhibitionCollection.js` l.42, l.64 | the tag `id` |
| the site's timeline as `source: 'thg_local'` | `useExhibitionTimeline.js` l.38, `catalogue/timeline.js` l.124 | `source: 'site'` |
| related-content categories as legacy ids 1–4 | `RelatedContent.vue` l.17 | `category` |
| the site's runtime from `exhibition.json` | `Shell.vue` l.44–126, `useExhibitionData.js` l.57, `useExhibitionTimeline.js` l.43 | the new `exhibitionConfig` keys first |
| legacy redirects, always added | `viewer-layout/src/dxa/config.js` l.281 | an `exhibitionConfig` option to leave them out |

The country facet needs no change: it keys on `countries.code`, which is now
the ISO alpha-2 code, and `countryCodes.js` already reads that code as ISO.

### Resolved: the worldwide country timeline (pass 6, after the re-import)

The two collections are named in each instance's `timeline_collection_ids`
(see the timelines section above). The paragraph below is the history.

The legacy producers pick the worldwide chronology (37 timelines, 26
countries) by keyspace: `mwnf3:hcr:country:%` and the Sharing History rows
of `…:exhibition:2`. The model has no name for that set. On staging
(2026-11-30) the 185 timelines with a country are 18 with no collection and
167 tied to the eleven Sharing History exhibitions; the worldwide set is the
18 plus the 19 of `sh_exhibition_2`. No model-only rule finds it without
naming that collection.

Recommended: name the set in the data, not in exporter code. For example, a
collection that holds the worldwide chronology, which the legacy importer
fills and the curators can extend. Until then, a legacy-free site ships
without the country timeline (`has_country_timeline` off); its own timeline
is unaffected.

### The writer, as built (2026-11-30)

`collection-site/src/core/exhibition.ts` and `exhibition-tree.ts`; its
README's *Writer stage* section. Choices the table above leaves open:

- **Items.** `images[]` are the item's own images, then its pictures'; the
  per-language `photographers` / `copyrights` maps ship only when a language
  has one. Credits come from the text's credited authors, else its author
  column, else its credit text. The model's `region` is written as
  `province`. `gallery_references` and `exhibition_references` are `[]`.
- **Related records** follow item links whose source is the member or one of
  its pictures, one entry per target, in the links' display order (M1,
  pass 10), then a stable order (target type, then English name).
- **Media.** Audio and video links are the `media` of their item, theme or
  root, not related content.
- **Partners.** `level` and `parent_id` come from the root's partner link
  (else the first in the tree); the English name falls back to the partner's
  `internal_name`, since the viewer prints the id otherwise. The address is
  its lines and postal code joined.
- **Related content** leaves out `entity_country`: the link's `country_code`
  holds a legacy code, not an inventory id.

Proven on staging (2026-11-30): a test exhibition (4 nodes, 4 pictures, 4 items) and
The Hijaz Railway's tree (5 nodes and 11 sub-themes, 621 pictures, 320
items, 46 partners) write every file the routes require, with no legacy key,
only two-letter ISO language codes, and every picture's parent and related
target resolved.

### To verify on a collection-site package

- A placed object standing for itself (`picture_item_id` equal to
  `parent_item_id`) renders on a theme page and links to its sheet.
- The viewer-layout shared tests (`src/dxa/testing.js`) pass on a package
  exported by collection-site. Today they don't: they expect some item
  and some museum to carry a `backward_compatibility` of four or more
  segments (l.802–810), a museum with coordinates (l.624) and a
  `projectColors` entry for every project (l.576–586). Plan step 4 makes
  them hold without a legacy key.
- An item placed twice (on the root and in a theme, as in The Hijaz
  Railway's legacy tree) collapses into one entry of the viewer's picture
  index, for related pictures only.
