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

> **Status (2026-11-29): not possible end to end yet.** The inventory side
> works today: the panel can hold a whole new exhibition, and the
> `collection-site` exporter turns it into a model-only package. Two things
> are missing before a site can go live: a viewer must read the model-only
> package, and the package must go through the publishing pipeline. Part 1
> lists every gap. Steps that depend on one are marked **🚧 blocked**.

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
| **Viewer** | No viewer package reads the `collection-site` package. The exhibition pages fail at the first navigation, because they require `exhibition.json`. | ❌ Blocker (gap B) |
| **Pipeline** | No instance kind `collection`, no batch entry, no `--publish`, no site template or `new-website.mjs` class. | ❌ Blocker (gap C) |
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

### B. No viewer reads the model-only package

**Why.** Package data reaches the pages through one door,
`viewer-core/src/composables/useDataPackage.js`, and the exhibition pages
(`viewer-layout/src/dxa/exhibition/*`, `viewer-core/src/dxa/exhibition/*`) are
shaped on the legacy `dxa-exhibition` package. Checked at viewer-core 2.23.1
and viewer-layout 3.79.0:

- **Entities.** Every exhibition route loads `exhibition`, `items`,
  `partners`, `countries` (`routes.js` l.144). A missing file throws
  `Unknown entity`. The model package has a root collection, not an
  `exhibition.json`, and a flat `collections.json` + `placements.json`, not a
  nested `themes.json`.
- **Languages.** The viewer uses two-letter codes (`en`, `fr`) and defaults
  to `'en'` (`useDataPackage.js` l.40, l.90). The model package uses the
  inventory's ids (`eng`, `fra`). Labels and fallbacks therefore come out
  empty.
- **Runtime read from the package.** The banner and home picture, their image
  paths and captions, `has_timeline`, `hidden_partner_ids`, the welcome popup
  and the sibling sites come only from the package. `exhibitionConfig`
  accepts only `datasetPackage`, `siteName`, `origin`, `projectColors`,
  `noticeProjects`, `creditsBody`, `partnerObjects`, `chrome` and
  `sponsorLogos`. Under the core principle these settings belong to the site,
  so the model package rightly doesn't carry them.
- **Legacy keys.** Behaviour is keyed on legacy values:
  - institution vs partner: the `mwnf3:institutions:` prefix;
  - the Explore chip;
  - the architects label: a project code read from `backward_compatibility`;
  - badge tones: project codes;
  - theme filter ids, tag facets (`legacy_tag_id`), country codes, item order;
  - legacy redirects.
- **Renamed fields.** The model package uses the M16 column names: `scribe`,
  `catalogue_references`, `image_rights`, `artist_birth_date`, credits as
  `authors[]`, image captions in `translations/item_images`, related records
  in `item_links` and `outside_items`.

**What it takes.** A *collection-site* variant of the exhibition family,
reusing the components and changing the data layer:

- **Reused as is:** `SiteShell`, the record and sheet views, catalogue
  results and facets, the search form, the partner list, the timeline, the
  picture gallery and narrative, the popup logo, the glossary and markdown
  pipeline.
- **New in viewer-core:**
  - a language mapping, or a configurable default language;
  - a `useCollectionSiteData` layer: the root collection in place of
    `exhibition`, `projects.json` in place of `manifest.projects`,
    `collection_partners.visible` for hiding, `partner.type` for
    institutions, no project codes;
  - a tree built from `collections` + `placements`;
  - sheet, catalogue and timeline specs on the model's field names.
- **New in viewer-layout:**
  - `collectionSiteConfig()`, whose new config keys take the site's runtime:
    banner and home item, timeline page on or off, hidden partners, popup,
    siblings, headline;
  - its routes, without `legacyRoutes`;
  - a Shell that reads the root collection.

The 2026-11-24 try proved the split with a site-side adapter of about 450
lines (`tools/adapt-package.mjs` in a local clone). That clone stayed on the
old workstation and is gone. #2727's final direction is "no adapter built on
legacy": the variant above reads the model package directly.

### C. The package and the site have no pipeline yet

| Missing | Where | Why it matters |
|---|---|---|
| Instance kind `collection` in `scripts/exporters/instances/`, `plan.mjs`, `shared/sites.mjs`, `scripts/org-site/list-sites.mjs` | inventory-app | Without it, `docker-entrypoint.sh all` doesn't export the site, global search doesn't index its items, and the org site doesn't list it (#2727 G6). The example instance sits in `collection-site/examples/` on purpose. |
| `--publish` in the `collection-site` CLI | `collection-site/src/cli/export.ts` | Today it only writes `output/<slug>/` ("publishing … is a later step of the story"). Without it the package can't be staged into data-packages. |
| An `exporter` service entry for `collection-site` | `compose.yml`, `scripts/exporters/docker-entrypoint.sh` | It forces the database to the right environment, as for the other exporters. |
| A `collection-site-template` repository and a `--class collection` in `viewer-workflows/tools/new-website.mjs` | GitHub org, viewer-workflows | Without it the repository is created by hand (#2727 G7, #1514). |
| A package specification `docs/collection-site-data-package.md` | inventory-app | It is the contract between the exporter and the viewer variant (#2727 epic step 1). |

### D. Smaller gaps that affect what the site shows

| # | Gap | Issue | Effect if left |
|---|---|---|---|
| D1 | A bibliography line without a URL has no home. It is to become a child collection of type `further-reading`. | [#2792](https://github.com/museumwithnofrontiers/inventory-app/issues/2792) (its blocker #2794 is merged) | No "Related content / Further reading" list |
| D2 | Item links have no order | [#2791](https://github.com/museumwithnofrontiers/inventory-app/issues/2791) | Related pictures and records show in arbitrary order |
| D3 | A Project has no short name, only `internal_name` and its translated long name | #2727 M2 | Partner badges print the long name |
| D4 | Tag facets can't be limited to "this site's tags" without a legacy key | #2727 T7 | Facets offer every tag of a category; a site-side facet rule can trim them |
| D5 | Which picture is the home picture: the site names it in its code | [#2793](https://github.com/museumwithnofrontiers/inventory-app/issues/2793) | Readiness check and README still to be updated |
| D6 | Sites listing each other ("Also on display in", siblings) | #2727 D7 | Later, through `sites.mjs` |
| D7 | `npm run check -- output/<slug>` ignores the path unless `--languages` is given: `check.ts` l.19 skips argument 0 when there is no `--languages` flag | — | Always pass `--languages` until fixed |
| D8 | The exhibition bundle of `viewer-i18n` covers `en` only (`namespaces.json`) | — | A site in another language needs every shared section translated first |

None of these blocks a first site. D1 and D2 are worth closing before one.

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
- **Site languages**: the languages the site is built in. Every language
  needs a title on the root collection and texts for the members. The shared
  UI texts exist in English only today (gap D8).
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

Everything below is in the admin panel. Leave **`backward_compatibility`
empty** on every new record: that field exists only for imported rows.

Keep every new record in **Draft** until review (step 7). A draft collection
is left out together with everything below it; a draft item or text never
ships (`scripts/exporters/shared/drafts.mjs`). The export fails if a draft id
leaks into any file.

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
*subtitle*, *description*, *introduction*, *quote*, *cover caption*. The site's
languages are those in which the root has a title. Write the subtitle in
*subtitle*, never inside the description (the defect #2787 fixes for imported
data).

### 1.3 Themes and sub-themes

From the root: **Child collections** → *New*, type `theme`, one per theme; then
from each theme, type `subtheme`. Each needs a title in every site language,
and preferably a description or introduction.

**Order** the siblings with drag and drop. Two siblings with the same order,
or no order, are an error in the readiness check.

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
picture items, then **reorder** them.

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
for the local loop, or the OVH server's database over the SSH tunnel.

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

   Pass `--languages` with the site's language ids (`eng,fra`); without it
   the check ignores the path (gap D7).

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

**🚧 blocked by gap C.** Once the pipeline exists, this follows the
[New Website Recipe](new-website) steps 2 and 3 with `collection-site`
in place of `dxa-exhibition`:

1. **Instance file** in an inventory-app PR:
   `scripts/exporters/instances/<slug>.json` (the five fields above) and a site
   note `<slug>.md`. The site note records the root collection, the context,
   and the decisions of step 0.
2. **Proof run on the exporter service:**
   `docker compose --profile jobs run --rm exporter collection-site --instance <slug> --force`.
3. **First publish** (Operator, npm 2FA): stage it into a data-packages branch
   with `--publish --base-url https://inventory.metanull.eu`, commit
   `packages/<slug>-data/`, then:

   ```bash
   node scripts/publish.mjs --first <slug>-data
   npm trust github @museumwnf/<slug>-data --repository museumwithnofrontiers/data-packages --file release.yml --allow-publish
   ```

   Merge the data-packages PR. Every later version goes out through
   `release.yml` (trusted publishing, no token).

**Proof:** `npm view @museumwnf/<slug>-data version` answers. Registry lag is
real: wait a few minutes before concluding otherwise.

## Step 4 — Create the repository (Operator)

**🚧 blocked by gaps B and C** (no template reads the model package).

Once a `collection-site-template` exists, the step is the recipe's
[step 4](new-website#4-create-and-configure-the-repository), with
`--class collection`. Run it from a `viewer-workflows` checkout, in a
container, with `GH_TOKEN=$(gh auth token)`:

```bash
node tools/new-website.mjs --slug <slug> --class collection --namespace <ns> --title '<Title>' --palette <slug>.json --dry-run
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

The files below are those of The Hijaz Railway today. A collection-site
template is expected to keep the same layout, with its runtime keys in
`src/dataset.config.js` (gap B).

| What | Where | Notes |
|---|---|---|
| Palette | `theme/tokens.css` | Six colours; full token list in `@museumwnf/viewer-layout/src/tokens.reference.css` |
| Anything beyond the palette | `theme/overrides.css` | The escape hatch; keep it small |
| Logo | `theme/assets/logo_*.png` | |
| Banner and home picture | `src/dataset.config.js` (new keys, 🚧 gap B) | An item id from the package, or an image file under `theme/assets/` |
| Chrome images | `theme/assets/chrome/…` | Any image the pages show that isn't curatorial |
| Sponsor logos | `src/sponsor-logos.json` + files under `theme/assets/` | `image`, `alt` (a locale key), `href`, `category`, `visible`, `display_order`; `tests/sponsor-logos.test.js` checks each has a file and a caption |
| Timeline page, hidden partners, welcome popup, facet categories, sibling sites | `src/dataset.config.js` (new keys, 🚧 gap B) | Today's legacy-shaped sites take these from the package; a collection site takes them from its code |
| Source chip colours | `src/dataset.config.js` `projectColors` | Optional |
| Own pages or overrides | `src/views/` + config | A site may add or replace a page |
| Favicon, page title | `public/favicon.ico`, `index.html` | |
| Smoke-test picks | `tests/smoke.test.js` | The curatorial picks the template leaves as `TODO(dataset)`: number of tiles, paginations, a known item |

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
   (🚧 kind `collection`, gap C) and open a PR on
   `museumwithnofrontiers.github.io`.
4. **Global search:** nothing by hand. `shared/sites.mjs` reads the instance
   files (🚧 kind `collection`, gap C), so the next search-data export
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

1. **Write the package spec** `docs/collection-site-data-package.md` and
   settle #2727 D1–D9 as decisions, not working assumptions. Fix `check.ts`
   (gap D7).
2. **Pipeline** (gap C): instance kind `collection`, `plan.mjs`, `sites.mjs`,
   `list-sites.mjs`, the exporter service entry, `--publish`.
3. **Viewer variant** (gap B): language mapping, `useCollectionSiteData`, the
   tree from collections and placements, model-named sheet specs,
   `collectionSiteConfig()` with the site runtime keys, its routes and Shell.
   Released through the platform flow.
4. **Template** (gap C): `collection-site-template` and `--class collection`
   in `new-website.mjs`; the template README carries steps 5 and 6 of this
   guide.
5. **Pilot:** a small test exhibition made in the staging panel between
   re-imports, exported, rendered, smoke-tested, then validated on the OVH
   server; then the first real site. Close D1
   (#2792) and D2 (#2791) before the first real one.
