---
layout: default
title: ADR 009 — One address grammar for every site
parent: Architecture Decisions
nav_order: 9
---

# ADR 009 — One address grammar for every site

- **Status:** Accepted (Pascal, 2026-12-09)
- **Date:** 2026-12-09
- **Milestone:** M19 — Readable addresses on every site (design #3044, Epic A #3045, Story A1 #3049)

## Context

The business found legacy's addresses too long, cryptic and inconsistent. The new sites did better, but not enough:

`https://museumwithnofrontiers.github.io/islamicart/#/item/9fd48483-773e-56ef-a4ac-80ac9b4f89d0?lang=fr`

- The path carries the full UUID of the record. Some filters carry UUIDs too (`?partner=7712e497-…`), and the mini-sites' zoom windows carry a whole image address (`?img=https://…`).
- The same thing has different names in different families: `/partner/:id/items` and `/partner/:id/objects`, `/database/results` and `/collection-results`, `/timeline/results` and `/timeline-results`, three shapes of exhibition and theme pages, dates as `begin`/`end`, `start`/`end`, `since`/`until` or `from`/`to`.
- About 45 links to another site were built by hand (`${parent}/#/item/${id}`).
- The language is a query parameter (`?lang=fr`), kept there so the legacy route shapes could keep matching by path.

The assessment offered five options: A (one grammar), B (readable record references), C (real paths instead of `#/`), D (the language in the path) and E (one host scheme).

## Decision

A, B and D are done now (M19). C and E wait for the move of the hosting to an OVH server under `museumwnf.org`, whose final shape is not decided yet (Epic #3065, not to be implemented in M19). Nothing in M19 makes that move harder: every address is built in one place.

End to end, while the sites stay on GitHub Pages:

`https://museumwithnofrontiers.github.io/islamicart/#/fr/item/ataifor-bowl-9b4f89d0`

### 1. One grammar (A)

1. **A record** is `/<singular section>/<ref>`: `/item/…`, `/partner/…`, `/dynasty/…`, `/exhibition/…`, `/theme/…`.
2. **A list** is the plural: `/partners`, `/exhibitions`, `/dynasties`. **A list under a record** is a path under it: `/partner/<ref>/items`, `/dynasty/<ref>/monuments`.
3. **A page under a record** is a path under it too: `/exhibition/<ref>/introduction`, `/exhibition/<ref>/theme/<ref>`.
4. **The results of a search page** are `/<page>/results`: `/database/results`, `/collection/results`, `/timeline/results`. A site-wide search (a box in the page frame, or the form on Publications' home) has its results at `/search/results`.
5. **Filters and the page number** travel in the query, never in the path, under one name each across the estate (the table below). `page` is left out when it is 1.
6. **No address in a parameter.** A zoom window names its picture by the page that holds it: `<page>/zoom`, and `<page>/zoom/<n>` (1-based) when that page holds more than one picture.
7. **Every old shape keeps working** as a redirect-only `legacyRoutes` entry, so no link already shared breaks.

### 2. Readable record references (B)

1. **A reference** is `<slug>-<short id>`, or the short id alone: `/item/ataifor-bowl-9b4f89d0`.
2. **The short id** is the last 8 hexadecimal characters of the inventory UUID. Ids never change, so the short id doesn't either. The last, not the first: a record created in the panel has a UUIDv7, whose first characters are its creation time, the same for every record created in that minute. The last are random in a v7 and hash bits in the importer's v5.
3. **Only the short id finds the record.** The slug is never read to find one, except to choose between two records of one entity that share a short id. Where that happens the canonical reference carries the full UUID, and the export refuses the package (B4), so it is not expected to occur.
4. **The slug** is computed by the site from the record's name, in the language the page shows the record in (the record's own fallback, as its sheet):
   - markdown removed, lower case;
   - Latin letters folded to ASCII (`é` → `e`, `ß` → `ss`), Arabic vowel signs removed, other scripts kept as they are;
   - every run of other characters becomes one `-`;
   - at most 60 characters, cut at a word;
   - nothing when the name gives nothing (the reference is then the short id alone).
5. **Any reference opens the record:** the wrong slug, no slug, another language's slug, or the full UUID. The router then replaces the address with the canonical one, without a history entry. Full-UUID addresses keep working for good.
6. **Filters that name a record** carry its short id: `?partner=ff00f87c`. A full UUID is still read, and rewritten.
7. **Nothing changes in the inventory or in what the exporters write.** The slug is a site concern (inventory principles, ADR 006). `backward_compatibility` is never part of an address.

### 3. The language in the path (D)

1. **Every route of every site** sits under `/<two-letter ISO code>/`, single-language sites included: `/fr/item/…`, `/en/`.
2. **`/`** negotiates the language (the visitor's stored choice, then the browser's languages, then the site's base language) and goes to `/<lang>/`. A code the site doesn't offer is negotiated the same way and replaced without a history entry.
3. **The switcher changes only the prefix** and keeps the rest of the address, apart from the record's slug, which follows the language.
4. **`?lang=xx`** addresses go to `/xx/…` without the parameter.
5. **The route table never sees the prefix.** The router's history adds it to every address it writes and removes it from every address it reads, so the routes, the links and the `legacyRoutes` are declared without it. No route's first segment may be two letters or a parameter; the router refuses one.
6. **A legacy address that carries a language** (`?lang=`, a language segment) hands it on as `?lang=` in the location it resolves to, and rule 4 moves it into the prefix. Publications' `/publication/<ref>/<language>` is different: that segment is the version of the book, its content, and stays.

### 4. Where it is built

- **One builder** in viewer-core answers every address of every site: this one, or another by its slug, with a path, a query and a language. It builds from `site.origin` and `NEW_SITES_PARENT`. The hosting move (C, E) then changes this one function, not the sites. The global search link, My Collection's links, the legacy-address table and the project links go through it.
- **No address is built by hand.** A check in viewer-core's testing entry point fails on a `` `${…}/#/…` `` or `'#/…'` address in a site's source; viewer-core, viewer-layout and the templates run it.
- **The router** reads a record route's references through `meta.refs` (`{ id: 'items' }`: the param and the entity it names), and the old filter names through `meta.queryAliases` and the estate-wide list below.

## The route table

"Kept" means the shape already follows the grammar; its record params then take references. Every "Was" shape redirects to its "Now" shape.

### DXA galleries (viewer-layout, every gallery site)

| Was | Now |
|---|---|
| `/` , `/about`, `/credits`, `/partners`, `/timeline`, `/timeline/gallery`, `/collection` | kept |
| `/item/:id`, `/partner/:id` | kept, with references |
| `/partner/:id/objects` | `/partner/<ref>/items` |
| `/collection-results` | `/collection/results` |
| `/timeline-results` | `/timeline/results` |
| `/search` (results of the box) | `/search/results` |
| `/how-to-search` | `/search/how-to` |
| Legacy: `/database-item/…`, `/partner/:country/:id/:language`, `/partner-objects/…`, `/timeline-gallery/…`, `/error` | kept as redirects, to the new shapes |

### DXA exhibitions (viewer-layout, every exhibition site)

| Was | Now |
|---|---|
| `/`, `/about`, `/themes`, `/related`, `/timeline`, `/timeline/gallery`, `/credits`, `/partners`, `/collection` | kept |
| `/item/:id`, `/partner/:id`, `/institution/:id`, `/institution/:id/monuments` | kept, with references |
| `/theme/:id/:subtheme?/:image?` | kept (`/theme/<n>/<subtheme>/<picture>`, numbers in the theme tree) |
| `/theme-gallery/:id/:subtheme?` | `/theme/<n>/gallery/<subtheme>` |
| `/partner/:id/objects` | `/partner/<ref>/items` |
| `/collection-results` | `/collection/results` |
| `/timeline-results` | `/timeline/results` |
| `/search` | `/search/results` |
| `/how-to-search` | `/search/how-to` |
| Legacy: `/institution/:country/:id/:language`, `/institution-monuments/…` and the gallery ones | kept as redirects |

### Mini-sites (viewer-layout: generic, Baroque Art, Sharing History, Artistic Introduction)

| Was | Now |
|---|---|
| `/`, `/introduction`, `/credits`, `/map`, `/further-reading`, `/cover-image` | kept |
| `/exhibition/:theme/:page?` (generic, Baroque Art) | `/theme/<n>/<page>` |
| `/page/:theme/:page?` (Artistic Introduction) | `/theme/<n>/<page>` |
| `/theme/:theme`, `/theme/:theme/:page` (Sharing History) | kept |
| `/zoom?img=<address>` | `<page>/zoom[/<n>]`: `/theme/<n>/<page>/zoom`, `/introduction/zoom/<n>`. An old `?img=` address redirects when the picture belongs to the mini-site, and is otherwise the not-found page |

### Discover Islamic Art (islamicart)

| Was | Now |
|---|---|
| `/`, `/mission-statement`, `/dynasties`, `/recommended-links`, `/permanent-collection`, `/permanent-collection/results`, `/database`, `/database/results`, `/glossary-spelling`, `/timeline`, `/timeline/results`, `/timeline/gallery`, `/partners`, `/partners/results`, `/partners/explore`, `/sponsors`, `/artistic-introduction`, `/exhibitions` | kept |
| `/item/:id`, `/item/:id/timeline`, `/partner/:id`, `/partner/:id/items`, `/artistic-introduction/:themeId` | kept, with references |
| `/dynasties/:id` | `/dynasty/<ref>` |
| `/dynasties/:id/objects`, `/dynasties/:id/monuments` | `/dynasty/<ref>/objects`, `/dynasty/<ref>/monuments` |
| `/dynasties/:id/timeline` | `/dynasty/<ref>/timeline` |
| `/exhibitions/:exhibitionId` | `/exhibition/<ref>` |
| `/exhibitions/:exhibitionId/introduction` | `/exhibition/<ref>/introduction` |
| `/exhibitions/:exhibitionId/theme/:themeId` | `/exhibition/<ref>/theme/<ref>` |

### Discover Baroque Art (baroqueart)

| Was | Now |
|---|---|
| `/`, `/permanent-collection`, `/permanent-collection/results`, `/database`, `/database/results`, `/timeline`, `/timeline/results`, `/timeline/gallery`, `/partners`, `/partners/results`, `/sponsors`, `/credits`, `/exhibitions` | kept |
| `/item/:id`, `/item/:id/timeline`, `/partner/:id`, `/partner/:id/items` | kept, with references |
| `/exhibitions/:exhibitionId`, `…/introduction`, `…/theme/:themeId` | `/exhibition/<ref>`, `/exhibition/<ref>/introduction`, `/exhibition/<ref>/theme/<ref>` |

### Sharing History (sharinghistory)

| Was | Now |
|---|---|
| `/`, `/about`, `/about/team`, `/about/chronology`, `/sponsors`, `/sponsors/local`, `/permanent-collection`, `/permanent-collection/results`, `/database`, `/database/results`, `/timeline`, `/timeline/results`, `/timeline/gallery`, `/partners`, `/partners/results`, `/exhibitions`, `/historical-background`, `/historical-background/insight`, `/historical-background/read-more`, `/historical-background/perspective/:page`, `/historical-profiles`, `/bibliography` | kept |
| `/item/:id`, `/item/:id/timeline`, `/partner/:id`, `/partner/:id/items`, `/about/chronology/:id`, `/historical-background/topic/:id` | kept, with references |
| `/exhibitions/:exhibitionId`, `…/introduction`, `…/further-reading`, `…/theme/:themeId`, `…/theme/:themeId/chapter/:chapterId` | `/exhibition/<ref>`, `/exhibition/<ref>/introduction`, `/exhibition/<ref>/further-reading`, `/exhibition/<ref>/theme/<ref>`, `/exhibition/<ref>/theme/<ref>/chapter/<ref>` |
| `/historical-profiles/:recordId/:pageId?` | `/historical-profile/<ref>/<page ref>` |
| Legacy: `/historical-background/:recordId` | kept as a redirect, to `/historical-profile/<ref>` |

### Explore (explore)

| Was | Now |
|---|---|
| `/`, `/about`, `/credits`, `/get-involved`, `/important-information`, `/new`, `/search/:type(mwnf\|google)` | kept |
| `/theme/:id`, `/country/:id`, `/country/:id/itineraries`, `/territory/:id`, `/location/:id`, `/monument/:id`, `/itinerary/:id`, `/sub-itinerary/:id`, `/route/:id` | kept, with references. A monument and a location are Explore's own sections, so they keep their names |
| Legacy: `/themes/…`, `/countries/…`, `/itineraries/…` | kept as redirects |

### The Galleries hub (galleries)

| Was | Now |
|---|---|
| `/`, `/partners`, `/about`, `/credits` | kept |
| `/item/:id`, `/partner/:id` | kept, with references |
| `/list/:page?` | `/galleries?page=<n>` |
| `/partner/:id/objects` | `/partner/<ref>/items` |
| Legacy: `/galleries`, `/partner/:database/…`, `/partner-objects/…`, `/database-item/…` | kept as redirects (`/galleries` is now the list itself) |

### Publications (publications)

| Was | Now |
|---|---|
| `/`, `/category/:category` | kept |
| `/publication/:id/:language?` | kept, with a reference; the language segment is the book's version |
| `/results` | `/search/results` |
| Legacy: `/book/:number/:language?` | kept as a redirect |

### Travels (travels)

| Was | Now |
|---|---|
| `/`, `/trails` | kept |
| `/trail/:id`, `/itinerary/:id` | kept, with references |

### The global search (search) and My Collection (my-collection)

| Was | Now |
|---|---|
| search `/` | kept |
| My Collection `/`, `/add`, `/privacy` | kept. `/add?site=<slug>&id=<uuid>` keeps the full UUID: it is a command, not a record address, and My Collection refuses anything that is not one |

### The templates

| Template | Routes |
|---|---|
| website-template | `/search` kept; `/catalogue` → `/search/results`; `/item/:id` and `/about` kept, `/item` with references |
| gallery-template, exhibition-template | the DXA tables above |
| minisite-template, baroqueart-minisite-template, sharinghistory-minisite-template | the mini-site table above |

## The filter names

| Name | Means | Old names read and rewritten |
|---|---|---|
| `q` | the free text | — |
| `page` | the page of results, left out when 1 | — |
| `from`, `to` | the date bounds (years) | `begin`/`end`, `start`/`end`, `since`/`until` |
| `country`, `partner`, `dynasty`, `exhibition`, `theme`, `chapter`, `province`, `territory`, `project`, `type`, `tags` | the record or the value the results are limited to; a record by its short id | — |
| `searchlang` | the language the text is searched in | `searchlanguage` |
| `source` | the global search: the site the visitor came from | `from` when its value is a site slug |
| `site` | the global search: the site the results are limited to | — |

A page's own parameters that name no filter (`tab`, `field`, `opt`, `all`, `subtheme`) keep their names. An old name is read, and the router replaces the address with the new one without a history entry.

## Consequences

- viewer-core and viewer-layout take a major version each (5.0.0 and 4.0.0). Every site follows through the operator tools (viewer-workflows `MAINTENANCE.md`).
- A site's tests read routes without the prefix (`router.currentRoute.value.path` is `/item/…`); its addresses (`href`, `location.hash`) carry it.
- The exporters that write links to the new sites (`@museumwnf/viewer-core/legacy-addresses`) write the new shapes once they take viewer-core 5. The links already published keep working through the redirects.
- The export refuses a package in which two records of one entity share their short id (B4).
- The hosting move (C, E) changes the builder, the router's history and the server, not the routes.

## Alternatives not taken

- **The language as a route parameter** (`/:lang/item/:id` in every route record). Every route, link and `legacyRoute` of every site would have changed, and a legacy shape could be caught by the parameter. The history keeps it out of the route table.
- **A slug that finds the record.** Names change and repeat ("Stove", two "*Ataifor* (bowl)." in islamicart); a short id doesn't.
- **The first 8 characters of the UUID as the short id.** The first draft of this ADR took them. B4's check showed they repeat for panel records (UUIDv7): comics-library's 1,081 items share `01a2320a`. The last 8 repeat in no published package (119,722 records).
- **Slugs computed by the exporters.** A slug is how a site writes its addresses, not content: the Inventory and the packages stay as they are.
- **Real paths now** (C). GitHub Pages can't answer an unknown path with the site and a 200; it waits for the OVH server (#3065).
