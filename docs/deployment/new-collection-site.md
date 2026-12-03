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

Two sites are made this way and serve as examples: *Stations of the Levant*
(instance `pilot-stations-of-the-levant`, live at
<https://museumwithnofrontiers.github.io/pilot-stations-of-the-levant/>) and
*The Comics Library* (instance `comics-library`, hosted locally only: its
pictures may not be published online). Their instance files and site notes, in
`scripts/exporters/instances/`, record their data and decisions. Sites made
from a legacy collection follow the
[New Website Recipe]({{ '/deployment/new-website' | relative_url }}) instead;
several steps below are the same, and are given here in full.

## Table of Contents
{: .no_toc .text-delta }

1. TOC
{:toc}

---

# Roles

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

# The steps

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
  root collection and texts for the members. The shared exhibition UI texts
  are in English: viewer-i18n's exhibition bundle has a file per language,
  but those files hold the English texts, apart from a few entries.
- **Pages**: timeline page or not; which partners the partner list hides;
  welcome popup or not; which tag categories are facets.
- **Context for site texts.** Either reuse the Default Context, or create a
  context of the site's own (step 1.1). A context of its own lets the curator
  write texts that differ from an item's usual text, for this site only.
- **Home and banner picture**: which item, or which image file of the site's
  own (the site names it in `src/exhibition.json`, step 5).

**Proof:** a short note, kept as the issue that tracks the site, with the
answers above.

## Step 1 — Prepare the data in the panel (Curator)

Where: the staging panel (<http://localhost:8020/admin>) or the OVH server's
panel. The OVH server is a private validation server, not production, and every
re-import rebuilds it from legacy: panel data lasts until the next one, so keep
the entry short enough to redo, or script it.

Pictures are served from the inventory named by the export's `--base-url`
(`https://inventory.metanull.eu/pub/<file>`). A new picture uploaded in the
local staging panel exists nowhere else, so its link is dead on the site: an
exhibition with new pictures is entered on the OVH server's panel.

Everything below is in the admin panel. Leave **`backward_compatibility`
empty** on every new record: that field exists only for imported rows.

Keep every new record in **Draft** while it is being entered. A draft
collection is left out together with everything below it; a draft item or
text never ships (`scripts/exporters/shared/drafts.mjs`). The export fails if
a draft id leaks into any file.

There is no preview mode: the export and the readiness check see nothing in
Draft, and a draft root fails with "does not exist or is a draft". So the
Curator switches Draft off once the entry is done, before step 2. Nothing is
public until a package version is released and propagated (step 7).

### 1.1 The context (optional)

*Contexts* → *New*: `internal_name` such as `rails_and_routes`. Don't make it
the default context.

### 1.2 The root collection

*Collections* → *New*:

| Field | Value |
|---|---|
| Internal name | e.g. `exhibition_rails_and_routes` |
| Type | `exhibition` |
| Parent | **empty**: the root is a top-level collection |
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
*subtitle*, never inside the description.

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

These links have no order.

### 1.10 Links, contributors, further reading

- **Links** (videos, documents, websites, catalogues, virtual visits): from the
  root or a theme, **Links** tab, with type, title, language and order.
- **Contributors** (credits, sponsors as named people or bodies): root →
  **Contributors**, with category and translations.
- **Further reading without a URL**: the panel has no place for it.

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
   port 3316, with the user and password `compose.yml` gives `staging-mysql`;
   adapt `DB_*` to the database that holds the data:

   ```powershell
   docker run --rm -v "${PWD}\scripts\exporters:/x" -w /x/collection-site `
     -e DB_HOST=host.docker.internal -e DB_PORT=3316 -e DB_USERNAME=<user> -e DB_PASSWORD=<password> -e DB_DATABASE=inventory `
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

The same as the
[New Website Recipe]({{ '/deployment/new-website' | relative_url }}) steps 2
and 3, with `collection-site` in place of `dxa-exhibition`. Every version of
a data package is published from
[data-packages](https://github.com/museumwithnofrontiers/data-packages) by
merging a pull request; only the first one is published by hand, because
trusted publishing cannot create a package.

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
   staying connected there also covers `npm trust`. Each link expires
   shortly after it is printed: start the command only when the person who
   approves it is at their browser. Run `npm logout` once done.

   Once `npm view` answers, re-run the PR's failed check and merge the
   data-packages PR. Not before: its release workflow refuses a package npm
   has never seen, and would fail. Every later version goes out through a
   data-packages PR and `release.yml` (trusted publishing, no token).

**Proof:** `npm view @museumwnf/<slug>-data version` answers. npmjs can lag
behind the publish: check again before concluding otherwise.

## Step 4 — Create the repository (Operator)

It needs the package on npm (step 3): the tool installs it.

The step is the recipe's
[step 4]({{ '/deployment/new-website#4-create-and-configure-the-repository' | relative_url }}), with
`--class exhibition`: the package follows the exhibition contract,
so the exhibition template fits. It needs an operator with `gh` admin rights
on the `museumwithnofrontiers` org. Run it from a `viewer-workflows` clone, in
a `node:lts-alpine` container with `git` and `gh`, with
`-e GH_TOKEN=$(gh auth token)`. Not on a Windows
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
go in `src/exhibition.json` (the exhibition template ships it empty):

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
| Facet categories, sibling sites | — | An exhibition's collection page filters on theme, country, dates and the tag categories `type` and `material` only (`CollectionResults.vue`); tags of another category show on the sheets, not as filters. Sites don't list each other |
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

1. **Review:** there is no preview mode. The Reviewer reads the records in
   the panel, and the pages on a local build of the site against a local
   export (step 2).
2. **Sign-off:** the Reviewer checks the pages in each language. Use the
   readiness report as the checklist of known lacks.
3. **Release the package:** the Inventory developer runs the export with
   `--publish` on a data-packages branch (step 3), commits
   `packages/<slug>-data/` and opens the data-packages PR. Its diff is the
   review of the data; its merge publishes the new version through
   `release.yml`.
4. **Propagate:** from a viewer-workflows checkout, in the `node:lts-alpine`
   container with `-e GH_TOKEN=$(gh auth token)`, as for every propagation
   ([Release and Propagation]({{ '/deployment/release-and-propagation#52-propagate' | relative_url }})):

   ```bash
   node tools/propagate.mjs --expect <slug>-data@<version> --repo museumwithnofrontiers/<slug>
   ```

   This opens a PR on the site with auto-merge armed. It merges when the
   site's CI is green, and the merge deploys.

**Proof:** the site's `package-lock.json` on `main` pins the new
`@museumwnf/<slug>-data` version, its `deploy.yml` run is green, and the live
pages show no draft content.

## Step 8 — Register the site (Inventory developer)

The same as the recipe's steps
[7 to 9]({{ '/deployment/new-website#7-record-the-site-in-inventory-app' | relative_url }}):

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
   files (kind `collection`: the objects and monuments placed in the tree),
   so the next `search-data` release indexes the site's items once its pin
   in `scripts/search` is propagated and merged.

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
