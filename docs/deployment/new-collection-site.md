---
layout: default
title: New Exhibition Site from Inventory Data
parent: Deployment Guide
nav_order: 13
---

# New exhibition site from the inventory's own data
{: .no_toc }

How a **new** exhibition, in the family of The Hijaz Railway, is made from
records created in the admin panel, with no legacy record behind it and no
`backward_compatibility` key: from preparing the data to a site deployed on
GitHub Pages.

This guide follows the platform's core principle:

- the **inventory** holds the curatorial data;
- each **site** holds its own non-curatorial assets and texts (palette, logos,
  banner, credits, UI texts, which pages and languages it offers);
- sites share common features through the `viewer-*` packages, but the
  sharing stays balanced: no site factory, and each site may redefine or
  extend what it shares.

It builds on the analysis and the try in
[#2727](https://github.com/museumwithnofrontiers/inventory-app/issues/2727)
and on the [New Website Recipe](new-website), which covers sites made
from legacy collections. Where a step is the same as in that recipe, this guide
says so instead of repeating it.

> **Status (2026-12-01): done end to end.** Every gap of Part 1 that
> blocked a site is closed (Part 4, steps 1 to 5), and the pilot exhibition
> went through every step below: made in the staging panel, exported,
> published on npm, and live at
> <https://museumwithnofrontiers.github.io/pilot-stations-of-the-levant/>,
> listed on the organization site.
> [Verified on the pilot](#verified-on-the-pilot-2026-12-01) says
> what held and what is still missing. One step stays by hand by design: a
> new package's first version is published by someone logged in to npm
> (step 3).

## Table of Contents
{: .no_toc .text-delta }

1. TOC
{:toc}

---

# Part 1 — Is it possible today?

## Short answer

| Layer | Today | Verdict |
|---|---|---|
| **Data model and panel** | Every concept an exhibition needs has a home and a panel form: a top-level collection, themes and sub-themes, ordered placements with their own texts, new items with pictures, partners and their level, contributors, links, a timeline tied to the collection, item links in a context, tags. None needs a legacy key. | ✅ Ready |
| **Exporter** | `scripts/exporters/collection-site/` exports one collection tree using the model's concepts only (rules R1–R8, no legacy key, no `extra`), plus a readiness check. It was tested on a brand-new exhibition built on a throwaway database (#2727, 2026-11-24). It was re-run on 2026-11-29 on the fresh staging import for The Hijaz Railway: 16 collections, 621 placements, 320 members, 46 partners, texts in 5 languages. | ✅ Works, still flagged "a try" |
| **Where the data is made** | Today every environment is rebuilt from legacy by each re-import: the local staging copy and the OVH validation server, which is not production. Panel-made data lives there until the next re-import, which is enough to build and validate a site. | ✅ Working note (A) |
| **Package shape** | `collection-site` writes a model-shaped package (`collections`, `placements`, `eng`…), and its writer stage turns it into the exhibition contract the viewer reads (`exhibition.json`, nested `themes.json`, `en`…). viewer-core 2.24.0 and viewer-layout 3.80.0 read it, and take the site's own choices from its config (gap B). | ✅ Done |
| **Pipeline** | Instance kind `collection`: the batch exports it, `--publish` stages it into data-packages, the sites rule and the org site read it (gap C). The site template and `new-website.mjs --class exhibition` fit. | ✅ Done |
| **Site texts** | `scripts/site-i18n` extracts texts from legacy only. A new site writes its texts by hand, which is fine and simple. | ✅ By hand |

## What is missing, and why

### A. Where the data is made (a working note, not a gap)

During the migration, the data flows one way: legacy → importer → staging →
`ship` → the OVH server. The OVH server is a private server for validating in
real conditions, **not production**; `ship` wiping and rebuilding it is
expected (`scripts/import-tool/README.md`, step 6). Staging is reset by
`migrate:fresh` before every `stage` in the same way.

So panel-made exhibition data lasts until the next re-import. That is enough
to build and validate a site:

- **Local loop (recommended for a pilot).** Enter the data in the staging
  panel (<http://localhost:8020/admin>). The `exporter` service in
  `compose.yml` already reads `staging-mysql`, so export and readiness check
  read the same database with no extra setup.
- **On the OVH server.** Enter the data there after a ship, to validate in
  real conditions. To export it, read that database (over the SSH tunnel) or
  a dump of it restored into staging.

Plan pilots between re-imports, or keep the entry short enough to redo. In
the future production, the panel is the source of truth, and none of this
applies.

### B. The exporter doesn't write the exhibition contract yet

**The principle.** An exporter packages the data in the shape its viewer
reads; a viewer knows nothing of how the inventory stores it. #2727 D1 had
chosen the opposite (a model-shaped package plus a viewer that rebuilds the
tree, the placements and the text fallback). That would push inventory
knowledge into the viewer, so it is dropped.

**Decision (2026-11-30): one exhibition contract, two producers.** The
exhibition viewer reads one contract, specified in
`scripts/exporters/docs/dxa-exhibition-data-package.md`. `dxa-exhibition`
writes it from legacy-keyed data, as today. `collection-site` writes the
same contract from model data only. Its rules R1–R8 stay as they are; a new
**writer stage** turns their result into the contract's files. No new viewer
family, no new site template.

**Why the model-shaped package can't be read today.** Checked at viewer-core
2.23.1 and viewer-layout 3.79.0:

- **Files.** Each route's entities are required; a missing one throws
  `Unknown entity` (`useDataPackage.js` l.44). Every route needs
  `exhibition.json` (an object), `items`, `partners` and `countries`
  (`viewer-layout/src/dxa/routes.js` l.144); theme pages need a nested
  `themes.json`; the related page needs `related_content.json`.
  `collection-site` writes none of `exhibition`, `themes` or
  `related_content`.
- **Languages.** English, as `en`, is the platform's base language. It is
  hard-coded as the default (`useExhibitionData.js` l.38), and an item with
  texts but none in `en` is hidden (l.78). With `eng` the whole catalogue
  comes out empty. viewer-i18n and right-to-left detection use two-letter
  codes too.
- **Field names.** The model package uses the M16 names (`scribe`,
  `catalogue_references`, `image_rights`, credits as `authors[]`, image
  captions in `translations/item_images`, links in `item_links`). The viewer
  reads the contract's (`scriber`, `linkcatalogs`, `copyright`, `author`,
  `images[].captions`, `related_items[]`).

**What the writer stage produces** (from the model, nothing legacy):

| Contract file | Built from |
|---|---|
| `manifest.json` | `site.languages` and `site.names` from the root's titles; `projects[uuid]` (name, `site_url`) from the Projects of the members |
| `exhibition.json` | the root collection: `titles`, `subtitles`, `headlines` (quote), `banner_captions` (cover caption) |
| `themes.json` | the collection tree and its placements, nested. The About entry comes first, from the root's introduction; themes and sub-themes follow in `display_order`. `pictures[]` come from placements, their texts (`image_caption`, `contextual_description`) from the placement texts, `related[]` from item links |
| `items.json` + `translations/items.<lang>.json` | the members, under the contract's field names; `images[]` with captions, photographers and copyrights; `related_items[]` from item links |
| `partners.json`, `countries.json`, `tags.json`, `dynasties.json`, `glossary.json` | the same model rows, under the contract's names |
| `timelines.json`, `timeline_events.json` | the timeline tied to the root (R6). The worldwide country timeline has no model rule yet (gap D11) |
| `related_content.json` | the links (R7), and later further reading (D1) |

**Codes.** The exporter works on the inventory's three-letter ISO ids
(`eng`, `jor`) for every selection and fallback. Where the viewer needs a
two-letter code, the writer converts at output through a fixed ISO table:
`eng` → `en` (ISO 639-1), `jor` → `jo` (ISO 3166-1 alpha-2). It never reads
the legacy two-letter codes in `backward_compatibility`, which are not ISO
(`swe` is `se` in legacy, `sv` in ISO; `aus` is `al`, Albania's ISO code).
English becomes required: a member or collection without an English text is
an `error` in the readiness check. The spec's
[Legacy-free producer](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/docs/dxa-exhibition-data-package.md#legacy-free-producer-collection-site)
section holds the details, file by file.

**Where the viewer derived behaviour from a legacy value**, and what the
contract carries instead. Each viewer change is additive: it reads the
explicit field when present and keeps today's derivation otherwise, so the
six legacy sites and their packages don't change. ✅ All done in viewer-core
2.24.0 ([viewer-core#153](https://github.com/museumwithnofrontiers/viewer-core/pull/153))
and viewer-layout 3.80.0
([viewer-layout#230](https://github.com/museumwithnofrontiers/viewer-layout/pull/230)).

| Before | Where | Explicit field, and the viewer change |
|---|---|---|
| Tag facets keyed on `legacy_tag_id` | `useExhibitionCollection.js` l.42, l.64 | ✅ facet on the tag `id` when `legacy_tag_id` is absent |
| The country facet keys on `countries.code`, the legacy code in legacy packages | `useExhibitionCollection.js` l.53 | none needed: the writer ships the ISO alpha-2 code there, which `countryCodes.js` already reads as ISO |
| The site's own timeline is the row with `source: 'thg_local'` | `useExhibitionTimeline.js` l.38, `catalogue/timeline.js` l.124 | ✅ `source: 'site'` too (`isSiteTimeline`) |
| Related-content categories are hard-coded legacy ids 1–4 | `RelatedContent.vue` l.17 | ✅ a `category` key, the link's type: further reading and catalogues under Further reading, any other link under Other content |
| The About theme is the one with `display_order` 1 | `useExhibitionThemes.js` l.133 | none needed: the writer follows the convention |
| The Explore chip reads `mwnf3_explore:` in `backward_compatibility` | `useExhibitionData.js` l.194 | none needed: false for model items |
| Legacy redirects, always added by `exhibitionConfig` | `viewer-layout/src/dxa/config.js` l.281 | ✅ `legacyRoutes: false` in `exhibitionConfig` |

**The site's runtime moves to the site** ✅. The Shell read the banner and
home picture (`banner_item_id`, `homepage_item_id`, their image paths), the
welcome popup, `has_timeline` and `hidden_partner_ids` from
`exhibition.json`. They are the site's choices, not curatorial data. Since
viewer-layout 3.80.0 they are `exhibitionConfig` keys, read first, with
`exhibition.json` as the fallback for the legacy sites: `home`, `banner`
(`{ item, image }`), `popup`, `timeline` (`'site'`, `'country'` or
`false`) and `hiddenPartners`. The exhibition template reads them from
`src/exhibition.json` (step 5). The `collection-site` writer doesn't write
them. The sibling sites stay open (D6).

**Found by the pilot, and fixed with step 4:**

- the collection pages' theme filter keyed themes on their legacy id, so the
  results came out empty (viewer-layout 3.80.0);
- a theme with no sub-themes showed nothing in its gallery (viewer-layout
  3.80.0);
- the writer gave an image with no text of its own `languages: []`, which
  hid it on every item page; it now leaves the key out;
- the writer gave every project `home_site: null`, which draws the Galleries
  chip; it now leaves the key out (a site names a chip in `projectColors`);
- the template didn't hand `theme/assets/` to the layout (`chrome`), so a
  site's own banner or logo file wasn't found.

**How it is proven.** The family smoke suite (`src/dxa/testing.js`) runs on
each legacy site, as before. On a site made from the template against the
pilot's package, 31 of its tests pass, and the legacy-redirect test is
skipped because the site sets `legacyRoutes: false`. viewer-core's PR ran
every downstream site's tests (95 checks, green). The Hijaz Railway's own
tests pass on both new versions.

### C. The package and the site had no pipeline ✅

✅ Done with step 5:

- `collection` → `collection-site` in `plan.mjs`;
- `shared/sites.mjs` shows on it the objects and monuments placed in its tree (rule `placed`, R2);
- `list-sites.mjs` lists it as an exhibition;
- the DXA exporters leave it out of a legacy site's sibling lists until D6;
- `--publish` and `--instance <slug>` in the CLI.

The `exporter` service needed nothing: it runs any exporter directory.

| Was missing | Where | Why it matters |
|---|---|---|
| Instance kind `collection` in `scripts/exporters/instances/`, `plan.mjs`, `shared/sites.mjs`, `scripts/org-site/list-sites.mjs` | inventory-app | Without it, `docker-entrypoint.sh all` doesn't export the site, global search doesn't index its items, and the org site doesn't list it (#2727 G6). The example instance sits in `collection-site/examples/` on purpose. |
| `--publish` in the `collection-site` CLI | `collection-site/src/cli/export.ts` | Today it only writes `output/<slug>/` ("publishing … is a later step of the story"). Without it the package can't be staged into data-packages. |
| An `exporter` service entry for `collection-site` | `compose.yml`, `scripts/exporters/docker-entrypoint.sh` | It forces the database to the right environment, as for the other exporters. |
| A legacy-free section in the contract `scripts/exporters/docs/dxa-exhibition-data-package.md` | inventory-app | It says which fields a model-only producer writes, which it leaves out, and the explicit fields of gap B (#2727 epic step 1). |

The site repository needs nothing new: the producer writes the contract the
`exhibition` template already reads, so `new-website.mjs --class exhibition`
creates it.

### D. Smaller gaps that affect what the site shows

| # | Gap | Issue | Effect if left |
|---|---|---|---|
| D1 | A bibliography line without a URL has no home. It is to become a child collection of type `further-reading`. | [#2792](https://github.com/museumwithnofrontiers/inventory-app/issues/2792) (its blocker #2794 is merged) | No "Related content / Further reading" list |
| D2 | Item links have no order | [#2791](https://github.com/museumwithnofrontiers/inventory-app/issues/2791) | Related pictures and records show in arbitrary order |
| D3 | A Project has no short name, only `internal_name` and its translated long name | #2727 M2 | Partner badges print the long name |
| D4 | Tag facets can't be limited to "this site's tags" without a legacy key | #2727 T7 | Facets offer every tag of a category; a site-side facet rule can trim them |
| D5 | Which picture is the home picture: the site names it in its code | [#2793](https://github.com/museumwithnofrontiers/inventory-app/issues/2793) | Readiness check and README still to be updated |
| D6 | Sites listing each other ("Also on display in", siblings) | #2727 D7 | Later, through `sites.mjs` |
| D7 | ✅ Fixed in [#2806](https://github.com/museumwithnofrontiers/inventory-app/pull/2806): `npm run check -- output/<slug>` read the path only when `--languages` was given | — | — |
| D8 | The exhibition bundle of `viewer-i18n` covers `en` only (`namespaces.json`) | — | A site in another language needs every shared section translated first |
| D9 | ✅ Fixed in [#2806](https://github.com/museumwithnofrontiers/inventory-app/pull/2806): the **Child collections** tab lists children in their order and reorders them by dragging, and the collection form has the order field. Found by the pilot. | — | — |
| D10 | ✅ Fixed in [#2806](https://github.com/museumwithnofrontiers/inventory-app/pull/2806): the Legacy links section shows only on a record that has a legacy key. Found by the pilot. | — | — |
| D11 | The worldwide country timeline has no name in the model: legacy exporters pick it by keyspace (the `mwnf3:hcr` rows and those of `sh_exhibition_2`) | — | The site ships without the country timeline page; its own timeline is unaffected |
| D12 | ✅ Fixed: viewer-i18n 7.0.0 keys Swedish `sv` (was legacy `se`), its check refuses a file named after a legacy code, and every exporter writes ISO codes (`sv`, `sl`, `zh`) | — | — |

D1 and D2 are worth closing before a first real site.

---

# Part 2 — Roles

| Role | Who, in MWNF terms | Access needed |
|---|---|---|
| **Curator** (business) | Builds the exhibition: tree, items, texts, partners, pictures | Panel account with the **Manager of Data** role (ADR 007) |
| **Reviewer** (business) | Reads the drafts and signs off | Panel **Visitor** role is enough |
| **Translator** (business) | Writes the site's own UI texts and credits in each language | A GitHub account; edits `locales/*.json` on GitHub ("Propose changes") |
| **Inventory developer** | Runs the export and readiness check, writes the instance file, prepares the package | inventory-app checkout, Docker; read access to the source database |
| **Frontend developer** | Owns the site repository: palette, logo, chrome images, sponsor logos, site runtime, smoke-test picks | Write access to the site repository |
| **Operator** | First npm publish (2FA), repository creation with org settings | npmjs session with 2FA on `@museumwnf`; `gh` admin on `museumwithnofrontiers` |
| **Platform maintainer** | Viewer packages, templates, releases and propagation | Maintainer on `viewer-*`, `viewer-workflows`, data-packages |

---

# Part 3 — The steps

The order is fixed: data, check, package, repository, site values, texts,
review, registration. Each step says who does it, where, and what proves it
worked.

## Step 0 — Decide (Curator + Inventory developer + Frontend developer)

Agree on these before anyone starts:

- **Title** in each language, e.g. *Rails and Routes*.
- **Slug**: kebab-case. It is also the repository name
  (`museumwithnofrontiers/<slug>`) and the package name
  (`@museumwnf/<slug>-data`). Check that neither exists:
  `gh repo view museumwithnofrontiers/<slug>` and
  `npm view @museumwnf/<slug>-data` must both fail.
- **Namespace**: one word, camelCase allowed (`railsAndRoutes`). It prefixes
  every site text key.
- **Site languages**: the languages the site is built in. **English is
  always one of them**: it is the platform's base language, and the viewer
  hides a record with no English text. Every language needs a title on the
  root collection and texts for the members. The shared UI texts exist in
  English only today (gap D8).
- **Pages**: timeline page or not; which partners the partner list hides;
  welcome popup or not; which tag categories are facets.
- **Context for site texts.** Either reuse the Default Context, or create a
  context of the site's own (step 1.1). A context of its own lets the curator
  write texts that differ from an item's usual text, for this site only.
- **Home and banner picture**: which item, or which image file of the site's
  own (#2793: the site names it in its code).

**Proof:** a short note, kept as the issue that tracks the site, with the
answers above.

## Step 1 — Prepare the data in the panel (Curator)

Where: the staging panel (<http://localhost:8020/admin>) or the OVH server's
panel. The data lasts until the next re-import (working note A).

Pictures are served from the inventory named by the export's `--base-url`
(`https://inventory.metanull.eu/pub/<file>`). A new picture uploaded in the
local staging panel exists nowhere else, so its link is dead on the site: an
exhibition with new pictures is entered on the OVH server's panel.

Everything below is in the admin panel. Leave **`backward_compatibility`
empty** on every new record: that field exists only for imported rows.

Keep every new record in **Draft** until review (step 7). A draft collection
is left out together with everything below it; a draft item or text never
ships (`scripts/exporters/shared/drafts.mjs`). The export fails if a draft id
leaks into any file.

Until a preview mode exists (step 7), the export and the readiness check see
nothing in Draft: a draft root fails with "does not exist or is a draft". So
the Curator switches Draft off (step 7.3) before step 2, once the entry is
done.

### 1.1 The context (optional)

*Contexts* → *New*: `internal_name` such as `rails_and_routes`. Don't make it
the default context.

### 1.2 The root collection

*Collections* → *New*:

| Field | Value |
|---|---|
| Internal name | e.g. `exhibition_rails_and_routes` |
| Type | `exhibition` |
| Parent | **empty**: the root is a top-level collection (#2727 D9) |
| Context | the context of step 1.1, or the Default Context |
| Project | optional: the Project that owns the exhibition's own items |
| Cover item | optional, see step 0 |
| Draft | on |

Then the **Translations** tab, one row per site language: *title* (required),
*subtitle*, *description*, *introduction*, *quote*, *cover caption*. A
collection's texts carry a context too: write them in the site's context
(step 1.1), or in the Default Context. The site's
languages are those in which the root has a title. The introduction becomes
the site's About page. Write the subtitle in
*subtitle*, never inside the description (the defect #2787 fixes for imported
data).

### 1.3 Themes and sub-themes

From the root: **Child collections** → *New*, type `theme`, one per theme; then
from each theme, type `subtheme`. Each needs a title in every site language,
and preferably a description or introduction.

**Order** the siblings. Two siblings with the same order, or no order, are
an error in the readiness check. The **Child collections** tab shows the
order and reorders the children by dragging (*Reorder records*); the
collection form has the field too (*Order among its siblings*).

### 1.4 New items

*Items* → *New*, for each object or monument that isn't in the inventory yet:

| Field | Value |
|---|---|
| Type | `object` or `monument` |
| Project | the item's Project: it owns the copyright chain, and its context is where the item's own texts are looked up |
| Holder (partner) | the museum or institution that holds it; create it first (1.6) if new |
| Country, dates, location | as known; dates feed the catalogue's date facet |
| Draft | on |

- **Translations** tab: one text per language, *name* (required),
  *description*, and the sheet fields (dates text, location, holder line,
  dimensions, materials, inscriptions, credits …). Write it in the Project's
  context for the item's usual text, or in the site's context for a text
  meant for this site only.
- **Pictures:** upload the files under *Available Images* (credit,
  photographer, copyright), then attach them to the item from its **Images**
  tab, in order. A picture shown on a theme page is usually a **picture item**,
  a child item of type `picture` under the object, with its own images and
  caption text. The renditions burn the copyright in from the image → Project
  chain.
- **Tags, dynasties, artists:** from the item's tabs. Create missing ones
  under *Tags*, *Dynasties*, *Artists*.

### 1.5 Existing items borrowed into the exhibition

Find them under *Items* and place them (1.7). Nothing is copied. An item
borrowed from another Project prints, per language, the first text it finds
in this order (rule R3):

1. the site's context;
2. its Project's context;
3. the Default Context.

To give a borrowed item a text of its own for this site, add a translation in
the **site's context**. Its usual text stays untouched.

### 1.6 Partners

- New partner: *Partners* → *New*, with *Translations* (name required in every
  site language), country, address, website, contacts, and a logo under
  **Logos**.
- Partners that hold members ship automatically.
- Partners **of the exhibition itself** (organiser, sponsor, material
  provider): root collection → **Partners** → *Attach*, with *level*
  (`partner`, `associated_partner`, `minor_contributor`, `material_provider`),
  *visible*, and *parent partner* where one partner belongs to another.
  Hiding one from the partner list is the site's choice (step 5), not the
  data's.

### 1.7 Placements: what each page shows

From each theme or sub-theme: **Items** → *Attach* the objects, monuments or
picture items, then **reorder** them. Items placed on the root collection
itself are the pictures of the About page.

A placement can carry its own texts per language (title, caption, description,
justification), shown on that theme page only. Edit them from the placement's
row; they are kept apart from the item's own texts.

A picture placed on a theme stands for its parent object. The object becomes
a member of the site and ships with all its pictures (rule R2).

### 1.8 Timeline (if the site has a timeline page)

*Timelines* → *New*, with **Collection** set to the root collection (rule R6).
Then the **Events** tab: start year (required), end year, a name or
description per language, images, and the items an event shows.

### 1.9 Related pictures and records

On an item: **Outgoing links** → *New*, the target item and the **context**.
Use the site's context for links meant for this site. A link ships when its
source ships and its context is one that R3 reads (rule R8). A target outside
the site ships as a reference only.

Today these links have no order (gap D2).

### 1.10 Links, contributors, further reading

- **Links** (videos, documents, websites, catalogues, virtual visits): from the
  root or a theme, **Links** tab, with type, title, language and order.
- **Contributors** (credits, sponsors as named people or bodies): root →
  **Contributors**, with category and translations.
- **Further reading without a URL**: no home yet (gap D1, #2792).

**Proof:** step 2 runs with no `error`.

## Step 2 — Check readiness (Inventory developer)

Run the exporter against the database that holds the data, then the readiness
check. Run them in a container, never on the host (the repository's rule).

Read the database the Curator worked in: `staging-mysql` (local port 3316)
for the local loop, or the OVH server's database over the SSH tunnel
(bound to `127.0.0.1` on your side, read from the container as
`host.docker.internal`). The `exporter` service of `compose.yml` reads
staging only, by design: for data on the OVH server, steps 2 and 3 use the
plain `docker run` below with `--publish` and the data-packages checkout
mounted (`-e DATA_PACKAGES_DIR=/dp -v <data-packages>:/dp`).

1. Write a local instance file, e.g. `collection-site/examples/<slug>.json`.
   It holds exactly these five fields; any other field is refused:

   ```json
   {
     "kind": "collection",
     "slug": "<slug>",
     "name": "<Title>",
     "collection_id": "<root collection uuid>",
     "package_name": "@museumwnf/<slug>-data"
   }
   ```

2. Export, then check. The example below reads the local staging database on
   port 3316; adapt `DB_*` to the database that holds the data:

   ```powershell
   docker run --rm -v "${PWD}\scripts\exporters:/x" -w /x/collection-site `
     -e DB_HOST=host.docker.internal -e DB_PORT=3316 -e DB_USERNAME=inventory -e DB_PASSWORD=secret -e DB_DATABASE=inventory `
     node:24-alpine sh -c "npm ci --no-audit --no-fund && npx tsx src/cli/export.ts --instance examples/<slug>.json --base-url https://inventory.metanull.eu && npx tsx src/cli/check.ts output/<slug> --languages eng"
   ```

   `--languages` takes the site's language ids (`eng,fra`); without it, the
   check uses the languages the root has a title in. English (`eng`) is
   always checked, and a list without it is an error.

3. Read `output/<slug>.readiness.json`, or the printed summary, and hand the
   findings back to the Curator:
   - **`error`**: a page can't be built. Examples: a collection without a
     title, siblings without order, a member with no text in a site language,
     a placement whose item has no image, a partner without a name.
   - **`warning`**: the page is visibly lacking. Examples: no description, no
     holder, no Project, no cover on the root.
   - **`info`**: worth knowing. Examples: no dates, no country, no cover on a
     theme.

   *Member texts by context* shows where the texts came from (site, Project,
   default). It is a quick way to confirm that site-specific texts were
   written in the right context.

**Proof:** no `error`; every `warning` is fixed or accepted by the Curator.

## Step 3 — Instance file and data package (Inventory developer, then Operator)

This follows the
[New Website Recipe](new-website) steps 2 and 3 with `collection-site`
in place of `dxa-exhibition`:

1. **Instance file** in an inventory-app PR:
   `scripts/exporters/instances/<slug>.json` (the five fields above) and a site
   note `<slug>.md`. The site note records the root collection, the context,
   and the decisions of step 0.
2. **Proof run on the exporter service** (the service sets no `BASE_URL`, so
   pass it):
   `docker compose --profile jobs run --rm exporter collection-site --instance <slug> --base-url https://inventory.metanull.eu`.
   The package is in `scripts/exporters/collection-site/output/<slug>/`, the
   exhibition contract in `output/<slug>-exhibition/`.
3. **First publish** (Operator, npm 2FA): stage it into a data-packages branch
   with the same command and `--publish` (it stages the contract into
   `../data-packages/packages/<slug>-data/` as 1.0.1 and says the package is
   new), commit `packages/<slug>-data/`, open the data-packages PR (its
   "Validate packages" check fails until the package is on npm), then, from
   that branch, logged in to npm:

   ```bash
   npm login --auth-type=web
   node scripts/publish.mjs --first <slug>-data --dry-run
   node scripts/publish.mjs --first <slug>-data
   npm trust github @museumwnf/<slug>-data --repository museumwithnofrontiers/data-packages --file release.yml --allow-publish
   ```

   Run them in an interactive terminal (a `node` container started with
   `-it` will do; npm 11.10 or later has `npm trust`). `npm login` prints a
   link to sign in on npmjs.com; without a terminal it falls back to a
   username prompt and quits. The publish prints a second link, for 2FA:
   ticking "stay connected for 5 minutes" there also covers `npm trust`.
   Each link expires about five minutes after it is printed: start the
   command only when the person who approves it is at their browser.
   Run `npm logout` once done.

   Once `npm view` answers (a new package took about four minutes on the
   pilot), re-run the PR's failed check and merge the data-packages PR. Not
   before: its release workflow refuses a package npm has never seen, and
   would fail. Every later version goes out through `release.yml` (trusted
   publishing, no token); the pilot's 1.0.2 did.

**Proof:** `npm view @museumwnf/<slug>-data version` answers. Registry lag is
real: wait a few minutes before concluding otherwise.

## Step 4 — Create the repository (Operator)

It needs the package on npm (step 3): the tool installs it.

The step is the recipe's
[step 4](new-website#4-create-and-configure-the-repository), with
`--class exhibition`: the package follows the exhibition contract (gap B),
so the exhibition template fits. Run it from a `viewer-workflows` clone, in
a container with `gh`, with `GH_TOKEN=$(gh auth token)`. Not on a Windows
host: the tool runs `npm` without a shell there and reports the package as
missing. Not from the `.new-architecture/viewer-workflows` submodule either:
its `.git` is a pointer file, and `gh auth setup-git` refuses it (a plain
copy without `.git` works, with `--owner museumwithnofrontiers`).

```bash
node tools/new-website.mjs --slug <slug> --class exhibition --namespace <ns> --title '<Title>' --palette <slug>.json --dry-run
# then the same without --dry-run
```

The tool:

- creates the public repository from the template;
- turns on Pages with **GitHub Actions** as the source;
- sets the `main-requires-pr` ruleset and branch protection, with the four
  required checks `ci / Build (blocking)`, `ci / Test (blocking)`,
  `ci / Texts (blocking)` and `locales / Validate locale files`;
- turns on auto-merge, delete-branch-on-merge, CodeQL and Dependabot security
  fixes;
- opens and auto-merges the scaffold PR, with the placeholders and palette
  replaced and the data package installed.

No secrets are needed: the packages are public.

The **palette file** comes from the Frontend developer. For the exhibition
family it has six colours, one per `__PALETTE_<NAME>__` placeholder of the
template's `theme/tokens.css`:

```json
{ "MAIN": "#1f3a5f", "MAIN_TEXT": "#ffffff", "SECONDARY": "#ffffff",
  "SECONDARY_TEXT": "#1f3a5f", "CONTRAST": "#e8d8b8", "CONTRAST_TEXT": "#000000" }
```

**Proof:** the scaffold PR is merged; the `deploy.yml` run on `main` is
green; `https://museumwithnofrontiers.github.io/<slug>/` answers in its own
colours.

## Step 5 — The site's own values (Frontend developer)

All of this is site code, in the site repository, through pull requests. It
is the part each site is free to make its own.

The scaffold PR of step 4 holds only the placeholders, the palette and the
package. Everything else below comes in the site's next PR, by hand or on
GitHub. The site's own choices, which legacy sites take from their package,
go in `src/exhibition.json` (exhibition template, since viewer-layout
3.80.0):

```json
{
  "legacyRoutes": false,
  "home": { "item": "<item id>" },
  "banner": { "item": "<item id>", "image": "banner.jpg" },
  "timeline": "site",
  "popup": { "body": "<ns>.popup.body" },
  "hiddenPartners": []
}
```

`legacyRoutes: false` because a new site has no legacy addresses. `home` and
`banner` show the item's first picture, or the `image` file under
`theme/assets/`, captioned with the item's sheet. `timeline` is `"site"` for
the exhibition's own chronology, `"country"` for the worldwide one, `false`
for none. `popup` names a locale entry holding the welcome notice, or is
`false`.

| What | Where | Notes |
|---|---|---|
| Palette | `theme/tokens.css` | Six colours; full token list in `@museumwnf/viewer-layout/src/tokens.reference.css` |
| Anything beyond the palette | `theme/overrides.css` | The escape hatch; keep it small |
| Logo | `theme/assets/logo_black.png` | The template ships none: copy the MWNF mark from any exhibition site. Without it the header shows the text "MWNF" |
| Banner and home picture | `src/exhibition.json` `home`, `banner` | An item id from the package, or an image file under `theme/assets/` |
| Chrome images | `theme/assets/chrome/…` | Any image the pages show that isn't curatorial |
| Sponsor logos | `src/sponsor-logos.json` + files under `theme/assets/`, passed as `sponsorLogos` in `src/dataset.config.js` | `image`, `alt` (a locale key), `href`, `category_id`, `visible`, `display_order`, as The Hijaz Railway's. The template ships no such file: a site with sponsors adds it |
| Timeline page, hidden partners, welcome popup | `src/exhibition.json` `timeline`, `hiddenPartners`, `popup` | Legacy sites take these from their package |
| Facet categories, sibling sites | — | An exhibition's collection page filters on theme, country, dates and the tag categories `type` and `material` only (`CollectionResults.vue`); tags of another category show on the sheets, not as filters. Sibling sites are D6 |
| Source chip colours | `src/dataset.config.js` `projectColors` | Optional |
| Own pages or overrides | `src/views/` + config | A site may add or replace a page |
| Favicon, page title | `public/favicon.ico`, `index.html` | |
| Smoke-test picks | `tests/smoke.test.js` | None needed: the family suite finds what it checks in the package. Pass `dynasties: false` if no dynasty has a translated history |

Run it locally with `docker compose up` (dev server on port 5173). Never run
Node on the host.

**Proof:** `npm run test` and `npm run build` pass in CI on the PR.

## Step 6 — Site texts (Translator, Frontend developer)

Two kinds of UI text:

- **Shared texts** (menus, buttons, labels) come from `@museumwnf/viewer-i18n`.
  A site doesn't edit them, but may override any key locally.
- **Site texts** live in the site repository, `locales/<lang>.json`, every key
  prefixed with the namespace: `<ns>.credits.body`, `<ns>.sponsors.logo1` …

A new site has no legacy texts to extract (`scripts/site-i18n` reads legacy
only), so the Translator writes them:

1. On GitHub, open `locales/en.json` in the site repository → ✏️ *Edit* →
   change the values → *Propose changes*. Markdown is allowed; HTML and
   `{` `}` are not.
2. For another language, add `locales/<lang>.json` with the same keys.
3. The `locales / Validate locale files` check runs; a green PR that changes
   only texts merges itself and redeploys the site.

The **Credits** page body is `<ns>.credits.body`. The exhibition's own
curatorial texts (introduction, theme texts, captions) are **not** site texts:
they are data, written in the panel (step 1).

**Proof:** `ci / Texts (blocking)` is green; the deployed Credits page shows
the text.

## Step 7 — Review and go live (Reviewer, Curator, Inventory developer)

1. **Preview:** the Inventory developer exports the package with the drafts
   still in (🚧 a preview mode doesn't exist; until then, review in the panel
   and on a local build of the site against a local export).
2. **Sign-off:** the Reviewer checks the pages in each language. Use the
   readiness report as the checklist of known lacks.
3. **Publish the data:** the Curator switches **Draft off** on the root, the
   themes, the new items and their texts.
4. **Release the package:** the Inventory developer runs the export with
   `--publish` and opens the data-packages PR. Its merge publishes the new
   version. The site picks it up through propagation:

   ```bash
   node tools/propagate.mjs --expect <slug>-data@<version> --repo museumwithnofrontiers/<slug>
   ```

   This opens a PR on the site with auto-merge armed. The merge deploys.

**Proof:** the site's `package-lock.json` on `main` pins the new
`@museumwnf/<slug>-data` version, its `deploy.yml` run is green, and the live
pages show no draft content.

## Step 8 — Register the site (Inventory developer)

The same as the recipe's steps
[7 to 9](new-website#7-record-the-site-in-inventory-app):

1. **Submodule** in inventory-app, in its own PR:
   `git submodule add https://github.com/museumwithnofrontiers/<slug> .new-architecture/<slug>`
   (no `shallow = true`).
2. **Discovery check:**
   `node tools/propagate.mjs --dry-run --expect <slug>-data@<version> --repo museumwithnofrontiers/<slug>`.
   Sites are found from their `template_repository` link.
3. **Org site:** regenerate `sites.json` with `scripts/org-site/list-sites.mjs`
   (it lists kind `collection` as an exhibition) and open a PR on
   `museumwithnofrontiers.github.io`.
4. **Global search:** nothing by hand. `shared/sites.mjs` reads the instance
   files (kind `collection`: the objects and monuments placed in the tree), so the next search-data export
   indexes the site's items.

**Proof:** the site appears on <https://museumwithnofrontiers.github.io>, and
its items are found by the global search.

## Step 9 — Living with the site

| Change | Who | Path |
|---|---|---|
| Curatorial data (a text, a new item, a reordered theme) | Curator | Panel → export → data-packages PR → `release.yml` → `propagate.mjs` → site redeploys |
| Site texts | Translator | `locales/*.json` PR, merges and deploys itself |
| Look, logos, runtime switches | Frontend developer | Site PR |
| Shared features | Platform maintainer | `viewer-*` release → `propagate.mjs` raises every site's range |
| A feature only this site needs | Frontend developer | In the site (`src/views/`, config), not in `viewer-*`. It moves to `viewer-*` only when a second site needs the same thing. |

---

# Part 4 — Closing the gaps, in order

The plan follows the decision of gap B: one exhibition contract, two
producers. Each step is its own PR; none changes what a legacy site shows.

1. **Contract** (inventory-app) ✅: the
   [Legacy-free producer](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/docs/dxa-exhibition-data-package.md#legacy-free-producer-collection-site)
   section of `scripts/exporters/docs/dxa-exhibition-data-package.md`: the
   ISO code rule, what the writer produces file by file, what it leaves to
   the site, and the viewer changes it needs. #2727 records that its D1 is
   replaced by this decision.
2. **Panel and check** (inventory-app) ✅
   [#2806](https://github.com/museumwithnofrontiers/inventory-app/pull/2806):
   - make child collections orderable on `display_order`, with the field on
     the form (D9);
   - hide the legacy-links diagnostic on a record with no
     `backward_compatibility` (D10);
   - fix the `check.ts` argument bug (D7);
   - make English a required language in the readiness check.
3. **Writer stage** (inventory-app, `collection-site`) ✅: from the R1–R8
   result, write the contract's files as in the table of gap B, with the
   ISO tables (three-letter ids → two-letter codes) in
   `scripts/exporters/shared/`. Prove it on the pilot data: every file the
   routes require is there, and no `backward_compatibility` or `mwnf3` value
   is in it.
4. **Viewer** (viewer-core, viewer-layout, one minor release each) ✅
   viewer-core 2.24.0, viewer-layout 3.80.0, exhibition-template:
   - the additive readings of gap B: tag `id`, `source: 'site'`,
     related-content `category`;
   - the new `exhibitionConfig` keys for the site's runtime, with
     `exhibition.json` as the fallback;
   - an option to leave out `legacyRoutes`;
   - the shared tests run on a fixture exported from the pilot.

   Released through the platform flow. The parity gate on the six legacy
   sites must stay green.
5. **Pipeline** (gap C) ✅: instance kind `collection` in `instances/`,
   `plan.mjs`, `shared/sites.mjs` and `org-site/list-sites.mjs`; the
   exporter service entry; `--publish`.
6. **Pilot site** ✅ (see [Verified on the pilot](#verified-on-the-pilot-2026-12-01)): the pilot exhibition, re-entered in the staging panel
   (D9 closed), exported, published as `@museumwnf/pilot-stations-of-the-levant-data`,
   and live on GitHub Pages from a site made with `--class exhibition`.
7. **First real site.** Close D1 (#2792) and D2 (#2791) first.

Steps 2 and 3 can run in parallel; step 4 needs the contract of step 1 and
a package from step 3 to test against.

---

# Verified on the pilot (2026-12-01)

The pilot exhibition *Pilot: Stations of the Levant* (instance
`pilot-stations-of-the-levant`) went through Part 3 once the gaps were closed.
A webmaster's part came down to the steps the platform aims for:

1. the template (`new-website.mjs --class exhibition`);
2. the data package as a dependency (the tool installs it);
3. the palette (`--palette`);
4. the files in `theme/assets/` (the logo);
5. the texts in `locales/en.json` (credits, welcome notice);
6. the site's own choices in `src/exhibition.json`.

The site is <https://museumwithnofrontiers.github.io/pilot-stations-of-the-levant/>
(repository `museumwithnofrontiers/pilot-stations-of-the-levant`, made by
`new-website.mjs`). Its own files came in one PR: `src/exhibition.json`,
`locales/en.json` and `theme/assets/logo_black.png`. The family's smoke suite
passes: 31 tests, and the legacy-redirect test skipped. On the published
site, every page renders:

- the home picture and the banner;
- the welcome notice;
- themes, a theme and its gallery;
- the collection, its filters and its results;
- the item pages with their pictures;
- partners;
- the site's own timeline;
- the related content and the credits.

**What held as written:** steps 1 to 6 and 8, with the corrections now in
the text:

- step 3: `--base-url`; the order of the first publish and the data-packages
  merge; `npm login` needing a terminal, the two npmjs.com links, and the
  registry lag;
- step 4: where `new-website.mjs` can run;
- step 5: `src/exhibition.json` and its rows.

Step 7 was not run: there is no preview mode, and the pilot is no real
exhibition. Step 8 ran as written: the submodule (#2812), the discovery
check, and the organization site
(museumwithnofrontiers/museumwithnofrontiers.github.io#11).

**Found on the published site and fixed:** the themes page drew empty cover
strips, because no theme of the pilot had a cover set in the panel. The
writer now gives such a theme its first picture (#2811). The package went
out as 1.0.2 through `release.yml`, which proved the trusted publishing set
up by hand in step 3.

**What is still missing, and why:**

| What | Why | Effect |
|---|---|---|
| The first npm publish of a new package needs a person | npm trusted publishing cannot create a package; someone signs in on npmjs.com and approves the 2FA, once per package | Two links to open. An agent can run the commands and show them; it cannot sign in. Until it is done, the site can't be created (step 4) and the data-packages PR can't merge |
| The template ships no logo | The MWNF mark is a file each site keeps under `theme/assets/` | One more file to copy; a default in viewer-layout would remove it |
| No preview of a package with drafts in (step 7) | Not built | Review in the panel and on a local build against a local export |
| Panel data lasts until the next re-import (working note A) | Every environment is still rebuilt from legacy | The batch fails on the pilot's instance after a re-import; the published package stays |
| The galleries hub doesn't list a `collection` site; legacy sites don't list it under "Also on display in" | Both link by legacy key or host | Left to D6 |
| A project of a panel-made site has no `home_site` | The model doesn't say which site is a project's home | No source chip unless the site sets `projectColors` |
| D1, D2, D3, D4, D8, D11, D12 | As in Part 1 | Close D1 and D2 before a first real site |

The pilot's own data has the gaps its readiness check lists (a member with
no picture, a picture file shared by two items); its site note
`scripts/exporters/instances/pilot-stations-of-the-levant.md` records them.
