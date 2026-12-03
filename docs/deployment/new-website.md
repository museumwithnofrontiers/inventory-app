---
layout: default
title: New Website Recipe
parent: Deployment Guide
nav_order: 11
---

# New Website Recipe

{: .no_toc }

The one ordered procedure for standing up a new gallery or exhibition
website: from choosing the legacy collection to a live, deployed,
discovered site. Each step below names the command, the directory it runs
from, who runs it, and what proves it worked.

This recipe covers **`gallery`** and **`exhibition`** sites made from a
legacy collection: the lookup command (step 1) finds the collection, and the
parameterised `dxa-gallery` and `dxa-exhibition` exporters (steps 2–3) export
it from an instance file. A `standalone` site (a whole virtual museum, like
`islamicart` or `baroqueart`) is not created by this recipe: it needs its own
exporter (see
[`scripts/exporters/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/README.md#adding-a-new-dataset),
"A standalone site"). An exhibition made in the panel, with no legacy record
behind it, follows
[New Exhibition Site from Inventory Data]({{ '/deployment/new-collection-site' | relative_url }}).

## Table of Contents
{: .no_toc .text-delta }

1. TOC
{:toc}

## Who runs what

| Step | Who | Why |
|---|---|---|
| 1. Look up the collection | any developer | reads the staging/app database, no special access |
| 2. Instance file and site note | any developer | an ordinary pull request |
| 3. First publish | **the operator holding the npm session** | `npm publish` needs an authenticated npmjs login with 2FA |
| 4. Create and configure the repository | **an operator with `gh` admin rights on the org** | repository administration is not a permission `GITHUB_TOKEN` can ever hold |
| 5. Texts | any developer | `scripts/site-i18n` only ever issues `SELECT`s against the legacy database |
| 6. Catalogue, sheet and theme | any developer | the site's own pull request |
| 7. Record the site in inventory-app | any developer | an ordinary pull request |
| 8. Discovery check | any developer | a read-only dry run |
| 9. List the site on the organization site | any developer | reads GitHub, then an ordinary pull request |

## Standing warning: which database, which environment

Two different tools in this recipe read from two different places, and
neither is the staging database by default:

- An exporter run on its own reads whatever its
  `scripts/exporters/<exporter>/.env` points at, which may be a production
  database. Steps 2–3 below run through the `exporter` service of the
  repo-root `compose.yml`, which sets `DB_*` to `staging-mysql`; those values
  win over the exporter's own `.env` (see
  [`scripts/exporters/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/README.md#running-an-export)).
- `scripts/site-i18n`'s `.env` normally points at the **production** legacy
  database, over the VPN, and step 5 below connects to it: there is no
  staging copy of the legacy database for this tool. Every statement
  `scripts/site-i18n` issues against the legacy database is a `SELECT` (see
  [`scripts/site-i18n/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/site-i18n/README.md)).

## 0. Inputs

Before starting, have on hand:

- the legacy gallery or exhibition — its legacy id, slug, or exact English
  title;
- the site slug — kebab-case, also the repository name
  (`museumwithnofrontiers/<slug>`) and the data package
  (`@museumwnf/<slug>-data`);
- the class — `gallery` or `exhibition` (`standalone` sites are not created
  by this recipe, see above; a `minisite`, one of legacy's virtual
  exhibitions, follows `minisite-template`'s README, whose steps 0 and 2 are
  `scripts/minisites/legacy-minisite.mjs` and whose step 3 is steps 7 to 9
  here);
- the namespace — one lowercase word, no hyphens (`carpets`,
  `waterInIslam`) — the four DXA sites' own choices are examples: `carpets`,
  `amulets`, `colours` (not `theUseOfColoursInArt`), `waterInIslam`;
- the display title, e.g. `"Carpets"`.

## 1. Look up the collection

Resolve the legacy selector to the inventory-app collection UUID, inside
the `app` or `staging-app` container (from the `inventory-app` checkout):

```bash
docker compose exec staging-app php artisan importer:find-collection gallery <legacy id|slug|exact English title> --json
# or: exhibition, in place of gallery
```

If the answer is "there are no commands defined in the importer namespace",
the container runs a built image (`inventory-app:staging`) older than the
command. Either rebuild that image first or run the command with the
checkout mounted over it:

```bash
docker compose run --rm --no-deps -T -v "${PWD}:/var/www/app" staging-app php artisan importer:find-collection gallery <legacy id|slug|exact English title> --json
```

The command's signature and output fields are in
[`app/Console/Commands/FindCollection.php`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/app/Console/Commands/FindCollection.php).

**Proof:** exactly one row is returned, its `type` matches the class from
step 0, and its `id` is the `collection_id` step 2 needs.

## 2. Instance file and site note

Two new files, `scripts/exporters/instances/<slug>.json` and
`scripts/exporters/instances/<slug>.md`, in one pull request on
`inventory-app`. The field shapes (`kind`, `slug`, `name`, `collection_id`,
`package_name`) and what the site note holds are in
[`scripts/exporters/instances/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/instances/README.md).
`kind` is `"gallery"` or `"exhibition"` and picks whether `dxa-gallery` or
`dxa-exhibition` reads the file.

**Proof**, from the `inventory-app` repo root, against staging:

```bash
docker compose --profile jobs run --rm exporter dxa-gallery --instance <slug> --force
# or: dxa-exhibition, in place of dxa-gallery
```

writes `scripts/exporters/dxa-gallery/output/<slug>/` (or
`scripts/exporters/dxa-exhibition/output/<slug>/`) without error. See
[`scripts/exporters/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/README.md#adding-a-new-dataset)
for validating the counts before the first publish.

## 3. First publish

Every package's source is a folder of
[data-packages](https://github.com/museumwithnofrontiers/data-packages), and
every version is published by merging a data-packages pull request: its
`release.yml` publishes through npm trusted publishing. Trusted publishing
cannot create a package, so a new site's **first** version is published by
hand, by the operator, who logs in to npm for it. With data-packages cloned
next to inventory-app:

1. Stage the package on a data-packages branch: the same command as step 2,
   with `--publish` and the image base URL added.

   ```powershell
   git -C ../data-packages switch main
   git -C ../data-packages pull --ff-only
   git -C ../data-packages switch -c feature/<slug>-data
   docker compose --profile jobs run --rm exporter dxa-gallery --instance <slug> --force --publish --base-url https://inventory.metanull.eu
   # or: dxa-exhibition, in place of dxa-gallery
   ```

2. Commit `packages/<slug>-data/` on that branch, push it and open the
   data-packages pull request. Its `Validate packages` check fails until the
   package exists on npmjs.
3. From that branch, in an interactive terminal (Node 24, npm 11.10 or later
   for `npm trust`), log in, publish the first version and set the package's
   trusted publisher:

   ```bash
   npm login --auth-type=web
   node scripts/publish.mjs --first <slug>-data --dry-run
   node scripts/publish.mjs --first <slug>-data
   npm trust github @museumwnf/<slug>-data --repository museumwithnofrontiers/data-packages --file release.yml --allow-publish
   npm logout
   ```

   `publish.mjs --first` refuses a package npmjs already has.
4. Once `npm view` answers, re-run the pull request's failed check and merge
   it. The release run skips the version npmjs already holds. Every later
   version is published by `release.yml`, through a reviewed pull request.

**Proof:**

```bash
npm view @museumwnf/<slug>-data version
```

answers with a version. npmjs can lag behind the publish: check again before
concluding that it did not happen, and never re-publish on the strength of
one check.

## 4. Create and configure the repository

Two paths end in the same site; pick one.

**With the tool.** From a `viewer-workflows` checkout whose `origin` is
museumwithnofrontiers/viewer-workflows, in a `node:lts-alpine` container with
`git` and `gh` (not on a Windows host, where the tool cannot run `npm`), by
an operator authenticated with `gh` and
holding admin rights on the `museumwithnofrontiers` org (this tool never
stores a token). `--class` picks the template: `gallery-template` or
`exhibition-template`. A gallery or an exhibition also needs its own colours,
in a small JSON file, one entry per `__PALETTE_<NAME>__` placeholder of the
template's `theme/tokens.css` — a gallery's five from
`.legacy-code/dxa-client/src/sites/<code>/_variables.scss`, an exhibition's
six from its legacy compiled stylesheet (the comment above the placeholders
says how). The family's theme (`@museumwnf/viewer-layout/dxa/gallery.css` or
`exhibition.css`) reads them for every surface, text and border:

```json
{ "THEME_DARK": "#504819", "THEME_MEDIUM_DARK": "#6b612b",
  "THEME_MEDIUM": "#7e743e", "THEME_LIGHT": "#91864d", "BACKGROUND_COLOR": "#fffff0" }
```

```bash
export GH_TOKEN=$(gh auth token)
docker run --rm -it \
  -e GH_TOKEN \
  -v "$PWD:/w" \
  -w /w node:lts-alpine sh -c "apk add --no-cache git github-cli >/dev/null && \
    node tools/new-website.mjs --slug <slug> --class gallery|exhibition --namespace <ns> --title '<Site name>' --palette <slug>.json"
```

Add `--dry-run` first to preview without touching anything; it also checks
the palette file against the template. The full flag reference is in
`viewer-workflows`'
[`MAINTENANCE.md`](https://github.com/museumwithnofrontiers/viewer-workflows/blob/main/MAINTENANCE.md#creating-a-website)
("Creating a website"). The tool requires the data package published on
npmjs first (step 3) — it refuses to run otherwise, unless `--settings-only`.

The tool creates the repository from the class's template, switches on Pages
(source: GitHub Actions), the `main-requires-pr` ruleset, classic branch
protection with the four required checks, allow-auto-merge,
delete-branch-on-merge, CodeQL default setup and Dependabot security
fixes/alerts, then opens and auto-merges the first PR (the placeholders and
the palette replaced, `@museumwnf/<slug>-data@latest` installed).

**By hand.** Anyone with a GitHub account: "Use this template" on
[`gallery-template`](https://github.com/museumwithnofrontiers/gallery-template)
or [`exhibition-template`](https://github.com/museumwithnofrontiers/exhibition-template),
then that template's own `scripts/setup-repo.sh` (or `.ps1`) and its
README's "Admin" steps: the same settings, the placeholders and the palette
replaced by hand, the dataset installed. The template's install guard
refuses to install while a placeholder or a palette colour is left.

**Proof:**

- the tool's own console summary (`[Repository]`, `[Palette]`,
  `[Pull request]` lines), or the setup script's report;
- the first PR reaches `MERGED` once its checks pass (auto-merge armed,
  unless `--no-merge` was passed). A gallery's or an exhibition's smoke test
  keeps a few curatorial picks as `TODO(dataset)` on purpose, so that PR's
  `ci / Test` stays red until the picks (step 6) are pushed onto it;
- ```bash
  gh api repos/museumwithnofrontiers/<slug> --jq .template_repository.full_name
  ```
  prints `museumwithnofrontiers/gallery-template` or
  `museumwithnofrontiers/exhibition-template`;
- ```bash
  gh run list -R museumwithnofrontiers/<slug> --workflow=deploy.yml --branch main --limit 1
  ```
  is `completed success`;
- `https://museumwithnofrontiers.github.io/<slug>/` answers, in its own
  colours.

## 5. Texts

From `scripts/site-i18n` (inventory-app checkout), any developer, reading
the **production** legacy database over the VPN (see the standing warning
above):

```bash
docker run --rm --network host -v "${PWD}:/app" -v site-i18n-node-modules:/app/node_modules -w /app node:22-alpine npm run extract -- <legacy selector> --layout website --namespace <ns> --force
```

`--layout website` writes exactly this one site's own texts (`en.json` plus
one file per legacy language that has at least one of the site's own
texts) into `output/<slug>/locales/`. Reuse the same legacy selector step 0
identified (step 1 already resolved it) rather than a separate
`npm run list` search; the options are in
[`scripts/site-i18n/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/site-i18n/README.md).
Copy `output/<slug>/locales/` into the site repository's own `locales/`
and open the texts PR there. One file needs a merge rather than a copy:
the scaffold's `locales/en.json` already exists and holds the placeholder
entry `<ns>.credits.body` that the credits page reads. Replace its value
with the extracted credits and add the other extracted entries. If the legacy database holds this site's texts
in English only, `en.json` is the only file the extraction writes, and
that is not an error.

**Proof:** `ci / Texts (blocking)` on that PR validates the copied keys
against the `viewer-i18n` dictionary; once merged and deployed, the About
page shows the extracted text for a **gallery** (an exhibition's About page
is its about theme, from the data package) and the Credits page shows it
for both.

## 6. The site's own values

The site's own work, on the repository step 4 created. Its pages are the
family's (`@museumwnf/viewer-layout/dxa`); what is its own is the source
chips and the Explore-partner notice in `src/dataset.config.js`, the
curatorial picks of `tests/smoke.test.js`, and the theme beyond the palette —
each marked `TODO(dataset)` in the file, and described in the family
template's README (steps 4 to 7).

**Proof:** the site's own tests (`npm run test`) and build pass.

## 7. Record the site in inventory-app

Add the new site as a submodule under `.new-architecture/`, in the same
form as the existing entries — check
[`.gitmodules`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/.gitmodules)
first: the `.new-architecture/*` entries carry no `shallow = true` line,
unlike the `.legacy-code/*` and `.legacy-database/*` ones.

```bash
git submodule add https://github.com/museumwithnofrontiers/<slug> .new-architecture/<slug>
```

Open this as its own pull request on `inventory-app`.

**Proof:** the diff shows the new `.gitmodules` stanza and the gitlink. From
then on, `git submodule update --remote .new-architecture` after a re-import
moves this site's pointer with the others.

## 8. Discovery check

From the `viewer-workflows` checkout used in step 4:

```bash
node tools/propagate.mjs --dry-run --expect <slug>-data@<published version> --repo museumwithnofrontiers/<slug>
```

`--repo` restricts the run to this one site;
drop it to also see the site appear in the full discovered list — a site is
discovered from its `template_repository` link, not from any file listing
sites by name.

Run it in the `node:lts-alpine` container with
`-e GH_TOKEN=$(gh auth token)`, as for propagation
([Release and Propagation]({{ '/deployment/release-and-propagation' | relative_url }}), §5.2),
from a real clone: a git worktree or a submodule cannot be mounted, because
its `.git` is a pointer file and `gh auth setup-git` refuses it. The flags are
in `propagate.mjs`'s header and in viewer-workflows'
[`MAINTENANCE.md`](https://github.com/museumwithnofrontiers/viewer-workflows/blob/main/MAINTENANCE.md)
("Step 3, with the tool").

**Proof:** the dry-run's report includes this site.

## 9. List the site on the organization site

<https://museumwithnofrontiers.github.io> lists every website, from a
`sites.json` that
[`scripts/org-site/list-sites.mjs`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/org-site/README.md)
generates. The new site is found the way step 8 found it, and takes its
title and kind from the instance file of step 2. Regenerate the list into the
`.new-architecture/museumwithnofrontiers.github.io` submodule, then commit
`sites.json` there on a branch and open a pull request on that repository:

```powershell
docker run --rm -e GH_TOKEN=$(gh auth token) -v "${PWD}:/w" -w /w node:lts-alpine sh -c "apk add --no-cache github-cli >/dev/null && node scripts/org-site/list-sites.mjs"
```

**Proof:** once that pull request merges, the site appears on
<https://museumwithnofrontiers.github.io> under its group.

## What a new site does not need

- **No list of sites to edit.** Propagation, `package-ci.yml`'s downstream
  build and the organization site's list all discover a website from the
  `template_repository` link GitHub records at creation (step 4), which is
  why step 4's proof checks that link.
- **No Dependabot entry in inventory-app.** A website is its own repository,
  with its own `dependabot.yml` from its template. inventory-app's
  `dependabot.yml` covers only inventory-app's own Node projects, with
  directory patterns, so a new site adds nothing there.
