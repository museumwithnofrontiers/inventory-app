---
layout: default
title: Release and Propagation
parent: Deployment Guide
nav_order: 9
---

# Release and Propagation

{: .no_toc }

How a change travels from this repository to a public website, through every
layer of the platform. This page explains the principle of each stage and gives
the exact commands. Where a command applies to a whole family of repositories,
it says so once.

## Table of Contents
{: .no_toc .text-delta }

1. TOC
{:toc}

## The chain

Two independent chains meet in the websites: the **data chain** (content) and
the **platform chain** (code). A website is rebuilt whenever either one changes.
Every release on both chains goes through a reviewed pull request.

```
DATA CHAIN                                   PLATFORM CHAIN

legacy databases                              viewer-workflows (reusable CI/CD)
      │  import-tool: stage                        │  tag vX.Y.Z
      ▼                                            ▼
staging database (local Docker)               viewer-core, viewer-layout, viewer-i18n
      │  import-tool: ship                         │  PR, merge
      ▼                                            │  Release workflow (Run workflow, version)
inventory-app on the VPS (OVH)                     │  → tag vX.Y.Z → package-release.yml → npmjs
      │  Export data packages (Run workflow):      │
      │  export on the server, parity gate         │
      ▼                                            │
data-packages: pull request, review, merge         │
      │  release.yml → npmjs                       │
      ▼                                            ▼
@museumwnf/<site>-data ──────────────► propagate.yml (called by both releases):
      │                                     one PR per website, merge on green
      │  deploy-viewer-<site>-ovh (by hand)        │  merge → deploy.yml
      ▼                                            ▼
demo viewers on the VPS (OVH)                 GitHub Pages
```

The workflows of the data chain, from the export to the websites, are
described with a diagram in
[Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}).

Two hosting targets exist, each for its own purpose:

- **OVH (the VPS)** hosts inventory-app itself, the image serving, the global
  search service and the demo viewers kept in this repository under
  `scripts/viewers/`.
- **GitHub Pages** hosts the public websites, one repository each, created from
  one of the six site templates.

## Which command, when

| Step | Trigger | Command | Verify |
|---|---|---|---|
| App deploy | Merge to `main` | None: automatic ([§1](#1-application-inventory-app)) | `gh run list -R museumwithnofrontiers/inventory-app --workflow=deploy-ovh.yml --limit 1` is `completed success` |
| Content re-import | New legacy content is ready to land | `stage`, then `ship` ([§2](#2-content-import-tool)) | The staged database reviewed before `ship`; `ship`'s console output |
| Data package release | Shipped content should reach the websites | "Run workflow" on "Export data packages", then review and merge its data-packages pull request ([§3](#3-data-packages-exporters)) | The export run is `completed success`; data-packages' `release.yml` run is `completed success`, then `npm view @museumwnf/<site>-data version` |
| Shared package release | A viewer-core / viewer-layout / viewer-i18n change should reach the websites | PR, merge, then "Run workflow" on the package's Release workflow with the `version` ([§5.1](#51-release)) | The package's `release.yml` run is `completed success`, then `npm view @museumwnf/<package> version` |
| Propagate | A data or shared package version is on npmjs | None: the release workflow calls `propagate.yml`. By hand: "Run workflow" on viewer-workflows' "Propagate" ([§5.2](#52-propagate)) | Each site's propagation PR is merged, then its `deploy.yml` run is `completed success` |
| Websites | A propagation PR or a change to the site merges | None: automatic ([§7](#7-websites)) | `gh run list -R museumwithnofrontiers/<site> --workflow=deploy.yml --limit 1` is `completed success` |

## Families of repositories

| Family | Repositories | What a "release" is | Who triggers it |
|---|---|---|---|
| Application | inventory-app | push to `main` | merge of a PR |
| Content | the staged database | `ship` to the VPS | operator, by hand |
| Data packages | museumwithnofrontiers/data-packages, written by the "Export data packages" workflow | merge to `main`: `release.yml` publishes every package whose version npmjs does not hold yet, then propagates them | merge of the export's PR |
| Reusable workflows | viewer-workflows | git tag `vX.Y.Z` | operator, by hand |
| Shared packages | viewer-core, viewer-layout, viewer-i18n | GitHub Release `vX.Y.Z`, created by the Release workflow, which then propagates it | operator: "Run workflow" |
| Templates | website-template, gallery-template, exhibition-template, minisite-template, baroqueart-minisite-template, sharinghistory-minisite-template | none: a new site is created from one | n/a |
| Websites | one repository per site | merge to `main` | merge of a PR (propagation or a change to the site) |

## 1. Application (inventory-app)

Every merge to `main` deploys the application to the VPS.

- `Build` runs on every push to `main` (and on `v*.*.*` tags). `deploy-ovh`
  runs when a `Build` of `main` completes successfully, and copies the
  artefact to the VPS over SSH. Both can be started by hand from the Actions
  tab (`workflow_dispatch`); `deploy-ovh` then takes an optional Build run id.
- `continuous-deployment_github-pages` publishes `docs/` on every push to `main`.
- `deploy-search-ovh` exports the global search on the VPS and loads it, on
  "Run workflow" or when a push to `main` changes the search service or its
  exporter ([§9](#9-the-global-search)).
- `export-data-packages-ovh` ("Export data packages") exports the data
  packages on the VPS and opens the data-packages pull request, on "Run
  workflow" only ([§3](#3-data-packages-exporters)).

There is no command to run. The server side (directories, symlinks, rollback)
is described in [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}).

## 2. Content (import-tool)

Nothing goes from the legacy databases straight to the server. The import is
two structurally separate steps, run from the repository root with the
`scripts/import-tool/.env` file:

1. `stage` builds a local copy of the data from legacy into the `staging-mysql`
   Docker volume. It has no SSH key and cannot reach the server.
   `staging-glossary-sync` then computes the glossary links on that copy.
2. `ship` sends that local copy to the VPS as one bulk handoff. It has no legacy
   credentials and cannot read the legacy source.

`ship` rebuilds the deployed database from the staged copy every time, so what
is deployed is exactly what was reviewed locally. It requires
`CONFIRM_WIPE=yes-really-wipe-production` on the command line, never in `.env`.

```bash
docker compose --env-file scripts/import-tool/.env --profile import run --build --rm stage
docker compose run --rm staging-glossary-sync
```

```bash
docker compose --env-file scripts/import-tool/.env --profile import run --rm backup-permissions
CONFIRM_WIPE=yes-really-wipe-production docker compose --env-file scripts/import-tool/.env --profile import run --build --rm ship
```

`backup-permissions` snapshots the deployed users, roles and permissions, which
`ship` restores after the wipe.

`ship` updates the application only. The websites see the new content when
their data packages are released and propagated (stages 3 and 5 below).
`scripts/import-tool/README.md` has the full walkthrough: the image mirror,
the image-sync retries, the review against production, and a copy-paste
version.

## 3. Data packages (exporters)

Every website installs one data package, `@museumwnf/<site>-data`, from npmjs.
Every package's source is a folder of
[data-packages](https://github.com/museumwithnofrontiers/data-packages),
`packages/<site>-data/`. The exporters under `scripts/exporters/` write those
folders; nobody edits them by hand. A version is published only by merging a
pull request on data-packages: its `release.yml` publishes through npm trusted
publishing, with provenance. No npm token is stored anywhere, and a release
needs no npm login.

A brand-new package is the one exception: trusted publishing cannot create a
package, so its first version is published by hand
(see [New Website Recipe]({{ '/deployment/new-website' | relative_url }}), step 3).

The global search's export is no data package: `instances/search.json` names
no `package_name`, the batch's plan shows `-` for it, and `exporter all
--publish` skips it. It is exported and loaded on the VPS
([§9](#9-the-global-search)).

### Export on the server

A release of the data packages starts with "Run workflow" on "Export data
packages" (`export-data-packages-ovh.yml`). Inputs: `only` (instance slugs,
comma-separated; empty for every instance) and `dry_run` (export and gate, open
no pull request).

```bash
gh workflow run export-data-packages-ovh.yml -R museumwithnofrontiers/inventory-app
gh workflow run export-data-packages-ovh.yml -R museumwithnofrontiers/inventory-app -f only=carpets,islamicart -f dry_run=true
```

1. The workflow runs the export batch on the inventory server, against the
   live database, with the read-only account `data_export`. It stages each
   changed package, with its next patch version, into a copy of
   data-packages' `main`.
2. It runs the parity gate on every staged package, against the stored
   baselines. A failed gate stops the run before any pull request; the report
   is the artifact `parity-report`, and the run summary shows it.
3. The job `data-pr` opens one pull request on data-packages, on
   `chore/data-<export id>`, with the token of the data-packages GitHub App.
   Nothing changed, no pull request; the same content as an open pull
   request, no second one.
4. A person reviews the pull request and merges it. data-packages'
   `release.yml` publishes the new versions and propagates them
   ([§5.2](#52-propagate)).

The export reads what is on the VPS, so `ship` the content first
([§2](#2-content-import-tool)). The steps, the GitHub Apps and the
provisioning of the server are in
[Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}).

### By hand, in Docker

The procedure below exports from the local staging database. It is the
development path, for working on an exporter or checking an export before
`ship`; a release goes through the workflow.

#### Prepare the checkouts

Docker bind-mounts this checkout, so the export runs whatever is currently
checked out here. Bring it to the commit you mean to release:

```powershell
git pull --ff-only origin main
git log -1 --format=%h
```

The data-packages checkout sits next to this one (`../data-packages`, or
`DATA_PACKAGES_PATH`). Bring it to `main` and branch it:

```powershell
git -C ../data-packages switch main
git -C ../data-packages pull --ff-only
git -C ../data-packages switch -c feature/reimport-<date>
```

`--publish` refuses to start when that checkout is missing.

The `exporter` service reads `staging-mysql`, and `stage` only migrates that
database on a full rebuild. After pulling a change that adds a migration, run
`docker compose --profile jobs run --rm staging-migrate` (non-destructive)
before exporting, or the export can fail with an `Unknown column` error.
Columns the importer fills stay NULL until the next full `stage`.

#### Gate the export

Export without `--publish`, then compare the export on disk with the live
legacy sites:

```powershell
docker compose --profile jobs run --rm --no-deps exporter all --force --base-url https://inventory.metanull.eu
docker compose run --rm parity packages --packages local
docker compose run --rm parity --packages local --only <slug>[,<slug>…]
```

Release only when the parity run exits 0. It fails when a field or a record
set compares worse with legacy than in the stored baseline, when an image URL
is not `https://inventory.metanull.eu/pub/<uuid>.<ext>`, or when a text holds
raw HTML. The runbook, its verdicts and its baselines are in
[`scripts/parity/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/parity/README.md#before-a-publish-the-gate).

#### Stage the packages

One command re-exports every instance and stages each changed package. It
reads every `scripts/exporters/instances/*.json` and runs the exporter each
one names. See the plan first, then run it:

```powershell
docker compose --profile jobs run --rm --no-deps exporter all --dry-run
docker compose --profile jobs run --rm --no-deps exporter all --force --publish --base-url https://inventory.metanull.eu
```

`--publish` requires an absolute https `--base-url`: the packages carry every
image URL, and without it they are relative and no website can load them.
`--only <slug>[,<slug>…]` redoes a subset. To redo one site with its own
exporter:

```powershell
docker compose --profile jobs run --rm --no-deps exporter islamicart --force --publish --base-url https://inventory.metanull.eu
docker compose --profile jobs run --rm --no-deps exporter dxa-gallery --instance carpets --force --publish --base-url https://inventory.metanull.eu
docker compose --profile jobs run --rm --no-deps exporter collection-site --instance <slug> --force --publish --base-url https://inventory.metanull.eu
```

Each run writes a changed package into `packages/<name>-data/` of the
data-packages checkout, with the next patch version: one above the later of
the version the checkout holds and the registry's latest
(`--package-version <semver>` sets another). A package whose export is
unchanged keeps its version and is not staged.

The batch runs every instance even when one fails, then prints a summary table
(instance, exporter, result, staged version) and exits non-zero if any
instance failed. It ends with the line to propagate the new versions:

```
node tools/propagate.mjs --expect <pkg>@<version> --expect <pkg>@<version> …
```

#### Release them through a pull request

1. Commit `packages/` on the data-packages branch, push it and open a pull
   request on museumwithnofrontiers/data-packages.
2. Its `Validate packages` check (`ci.yml`) checks every changed package: the
   JSON layout, a `manifest.json` without `generatedAt`, a version above
   `main`'s and not yet on npmjs, and an `npm pack` dry run. The diff of the
   pull request is the review of the data.
3. Merge it. `release.yml` publishes every package whose version npmjs does
   not hold yet, and logs a skip for the others. When it published at least
   one, it then propagates them ([§5.2](#52-propagate)).

Verify: the `release.yml` run is `completed success` and logs
`+ @museumwnf/<site>-data@<version>` for each staged package; then
`npm view @museumwnf/<site>-data version` answers it. npmjs can lag behind
the run: check again before concluding that a publish did not happen, and
never re-publish on the strength of one check. What was published is the
package's folder in data-packages at the merge commit.

The merge is the decision that the websites move: the propagation it starts
opens their pull requests, which merge on green and deploy the sites
([§5.2](#52-propagate)). After that, run `docker compose run --rm parity`
again, on what the sites now install.

## 4. Reusable workflows (viewer-workflows)

Every other repository's CI and deployment is a thin caller of a reusable
workflow in `viewer-workflows`, pinned to an exact tag. A release is a tag, and
nothing else: no version file, no moving `v1` tag, no rebuild.

From a checkout whose `origin` is `museumwithnofrontiers/viewer-workflows`
(`git remote get-url origin` says so):

```bash
git -C E:/inventory/viewer-workflows switch main
git -C E:/inventory/viewer-workflows pull --ff-only origin main
git -C E:/inventory/viewer-workflows tag vX.Y.Z
git -C E:/inventory/viewer-workflows push origin vX.Y.Z
gh release create vX.Y.Z -R museumwithnofrontiers/viewer-workflows --verify-tag --title vX.Y.Z --generate-notes
```

Consumers adopt the new tag through Dependabot's `github-actions` ecosystem:
one PR per consumer, auto-merged when minor or patch and green. To trigger it
at once on a repository: **Insights → Dependency graph → Dependabot → Check
for updates**. There is no `gh` command for that.

Tags are immutable. Never force-move a tag.

## 5. Shared packages (viewer-core, viewer-layout, viewer-i18n)

The same procedure for all three. The websites declare `^X.Y.Z` ranges on
them and install from their lockfile, so a release reaches no site until it is
propagated.

### 5.1 Release

1. Open a PR on the package repository. Its CI (`package-ci.yml`) packs the
   tarball and builds every website against it. The version bump in
   `package.json` and the `CHANGELOG.md` entry go in that PR (every entry is a
   version; there is no "Unreleased" section).
2. Merge it.
3. "Run workflow" on the package's **Release** workflow (`release.yml`), on
   `main`, with the new `version` (`X.Y.Z`, no `v`). The merge alone releases
   nothing.

   ```bash
   gh workflow run release.yml -R museumwithnofrontiers/<package> --ref main -f version=X.Y.Z
   ```

   The workflow checks that `package.json` holds that version, that
   `CHANGELOG.md` has its section and that the tag does not exist yet. It
   creates the GitHub Release `vX.Y.Z` on the commit it runs on, with that
   section as notes, then calls `package-release.yml`, which publishes to
   npmjs through trusted publishing. When the publish succeeds, it calls the
   propagation ([§5.2](#52-propagate)). A release published by hand (`gh
   release create`) runs the same publish and propagation.

4. Confirm the publish:

   ```bash
   gh run list -R museumwithnofrontiers/<package> --workflow=release.yml -L 1
   npm view @museumwnf/<package> version
   ```

   The run reads `completed success`, and npmjs answers the new version. npmjs
   can lag behind the run: check again before concluding that a publish did
   not happen, and never re-publish on the strength of one check.

When several PRs on the same package each bump the version, merge them in
order and let the last one carry the version that gets released.

### 5.2 Propagate

Propagation moves the websites to the new versions. It is the same for data
packages and shared packages, and it runs as viewer-workflows' `propagate.yml`
("Propagate"):

- **After a release, by itself.** data-packages' `release.yml` calls it with
  every version it published; a shared package's `release.yml` calls it with
  the version it published. The decision that the websites move is the merge
  of the data-packages pull request, or the run of the Release workflow.
- **By hand.** "Run workflow" on "Propagate", with `expect` (the versions,
  space-separated) and optionally `repo` (some targets only, `owner/name`) and
  `dry_run`: after a release whose propagation failed, or to move a site
  created since.

  ```bash
  gh workflow run propagate.yml -R museumwithnofrontiers/viewer-workflows -f expect="viewer-layout@X.Y.Z carpets-data@X.Y.Z" -f dry_run=true
  ```

The workflow runs `tools/propagate.mjs` with the token of the propagation
GitHub App (organisation secrets `PROPAGATION_APP_ID` and
`PROPAGATION_APP_KEY`). It waits up to 15 minutes for npmjs to serve every
expected version. Pull requests opened and merged with the App's token run the
sites' CI and deploy. Without the secrets, the run says so and opens nothing.
Whether a family's pull requests merge on green is set per site template in
`MERGE_ON_GREEN` (all six do today); see
[Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}).

#### The tool, run by hand

`tools/propagate.mjs` in `viewer-workflows` opens one PR per website, which
raises the range in `package.json` and the version in `package-lock.json`,
with auto-merge armed where its family merges on green. The workflow is the
way to run it; running it from a computer remains possible, with your own
`gh` login. It finds the websites under the owner of its own checkout's
`origin` remote, so run it from a checkout of
museumwithnofrontiers/viewer-workflows (or pass `--owner museumwithnofrontiers`),
pulled first:

```powershell
git -C E:\inventory\viewer-workflows pull --ff-only
```

Run it in Docker, with your own `gh` login (PowerShell). `--expect` is
mandatory and repeatable: name every version this run must find on npmjs.

```powershell
docker run --rm -e GH_TOKEN=$(gh auth token) -v E:\inventory\viewer-workflows:/w -w /w node:lts-alpine sh -c "apk add --no-cache git github-cli >/dev/null && node tools/propagate.mjs --dry-run --expect viewer-layout@X.Y.Z"
```

Then the same command without `--dry-run`.

- `GH_TOKEN` must be passed explicitly: `gh auth login` on the host commonly
  stores the token in the OS keyring, which a container cannot reach.
  `gh auth token` reads it wherever `gh` stores it. The tool runs
  `gh auth setup-git` itself, so `git push` uses the same credentials.
- The commit identity comes from `GIT_AUTHOR_*` / `GIT_COMMITTER_*` when
  passed with `-e`, else from the container's git config, else from the `gh`
  login.
- `--expect` exists because a run started before npmjs serves the new version
  resolves `latest` to the previous one, bumps nothing and exits 0. With
  `--expect`, it refuses instead.
- Other flags: `--repo <owner/name>` (restrict to one site, repeatable),
  `--no-merge` (open the PRs without arming auto-merge), `--wait <seconds>`
  (wait that long for npmjs to serve the expected versions).

A run without `--repo` visits, in this order:

1. every website discovered from its `template_repository` link to one of the
   six site templates;
2. the pins listed in `PINNED_TARGETS`: a directory of another repository
   whose `package.json` holds an exact version of a `@museumwnf` package. The
   list is empty;
3. the six templates, whose platform ranges in `package.json` are raised to
   `^<latest>` so a new site starts on the current platform.

Outcomes per site: **opened** (PR with auto-merge armed, merges on green; or
"waits for review" in a family that does not merge on green),
**already current** (lockfile unchanged), **pending** (a PR is still open on
`chore/propagate-platform-packages`: merge or close it, then rerun with
`--repo`), **failed**. The exit code is non-zero only when a site failed.
Discovering no site at all is an error, never a quiet success.

A site created by fork or transferred in carries no `template_repository`
link and is invisible to discovery; pass it with `--repo`.

Each website PR runs that site's own CI. A green PR merges itself: the
package's own CI already built that exact tarball against every site. A red
one waits for a person. Merging deploys the site (stage 7).

Release in batches: every release propagates by itself, and each propagation
costs each site one PR, one CI run and one deploy. One export run carries
every data package that changed in one pull request, so its release propagates
once. For a shared package, merge the changes that belong together and release
once, rather than after each pull request.

Verify: each PR is merged —

```bash
gh pr list -R museumwithnofrontiers/<site> --head chore/propagate-platform-packages --state all -L 1
```

— then its deployment succeeded —

```bash
gh run list -R museumwithnofrontiers/<site> --workflow=deploy.yml --branch main -L 1
```

— `completed success`. Deploys queue for runners when many sites merge at
once, so a pending run is not a failure. To confirm what a site installs, read
`packages["node_modules/@museumwnf/<package>"].version` in its
`package-lock.json` on `main`:

```bash
gh api repos/museumwithnofrontiers/<site>/contents/package-lock.json -H "Accept: application/vnd.github.raw"
```

## 6. Templates

The six site templates are never released. A new website is created from one
(see [New Website Recipe]({{ '/deployment/new-website' | relative_url }})).
Propagation raises their platform ranges; any other change a release needs in
every site (a file, a pinned viewer-workflows version, a new major's code
changes) is made in each template it concerns the same day, by hand. A change
to every existing site's own files is a sweep (`tools/sweep.mjs`, described in
viewer-workflows' `MAINTENANCE.md`).

## 7. Websites

A website has no version and no tag. Its `main` branch is what is deployed.

- A PR runs `ci.yml`, which calls `website-ci.yml` (install, build, test,
  texts) and `locale-validate.yml` (the translation files).
- A merge to `main` runs `deploy.yml`, which calls `website-deploy-pages.yml`:
  it builds the site and publishes it to GitHub Pages.
- A merge made with the workflow token (a text-only PR merged by
  `locale-validate.yml`, or a Dependabot PR auto-merged) starts no workflow by
  itself; `website-text-deploy.yml` starts `deploy.yml` once it lands.

Nothing to run by hand. To check a deployment:

```bash
gh run list -R museumwithnofrontiers/<site> --workflow=deploy.yml --limit 1
```

GitHub Pages must be enabled with the source "GitHub Actions" on the
repository; the deploy checks it first and fails with a readable message when
it is not.

## 8. Demo viewers on the VPS

The viewers under `scripts/viewers/<site>/` are demos hosted on OVH, not the
public websites. Each has a workflow `deploy-viewer-<site>-ovh.yml` that
installs `@museumwnf/<site>-data@latest`, builds, and copies the result to the
VPS over SSH. It runs on a push to `main` that touches
`scripts/viewers/<site>/**`.

A newly published data package does **not** redeploy a demo viewer. Start the
workflow by hand when the content should be refreshed:

```bash
gh workflow run deploy-viewer-<site>-ovh.yml -R museumwithnofrontiers/inventory-app
```

## 9. The global search

The global search takes no part in the data-packages release or in
propagation. `deploy-search-ovh.yml` ("Deploy search to OVH") runs on "Run
workflow", or on a push to `main` that changes the search service or its
exporter. It runs the search exporter on the VPS with a read-only database
account, into `/opt/search/exports/<export id>/`, and the loader checks that
export and loads it into Meilisearch. A load that fails its checks leaves the
live index as it was. The workflow then opens a pull request in the search
site (`data/`) and one in My Collection (`public/data/sites.json`), on
`chore/search-data-<export id>` with auto-merge; a repository whose files are
unchanged gets none. See
[Global Search]({{ '/deployment/global-search' | relative_url }}).

## After a full re-import: the whole sequence

The order, end to end, when the content changes:

1. `stage`, then `staging-glossary-sync`, then review locally (stage 2).
2. `backup-permissions`, then `ship` to the VPS (stage 2).
3. "Run workflow" on "Export data packages" (stage 3). It exports from the
   VPS, runs the parity gate and opens the data-packages pull request. Review
   it and merge it.
4. The merge publishes the new versions and propagates them (stage 5.2). The
   website PRs merge on green and deploy the websites.
5. Run "Deploy search to OVH" with `export` on, to export and load the global
   search (stage 9). Its data PRs in the search site and My Collection merge
   on green.
6. Start the demo viewer workflows by hand if the demos should show the new
   content (stage 8).
7. Record the new site commits: `git submodule update --remote .new-architecture`,
   then commit the gitlinks through a pull request on inventory-app.
8. Take a new parity baseline, as `scripts/parity/README.md` describes.

When the platform changes instead (a shared package), the sequence is stage
5.1 then 5.2 for that package only.

## Standing rules

- **No credential in a tracked file.** Every `@museumwnf` package is public on
  npmjs, so CI installs it without any token. Publishing uses trusted
  publishing (OIDC); only a new package's first version needs a person's own
  npm login.
- **Published packages are `1.x` or higher and sites declare `^` ranges**,
  never `*`.
- **Dependabot does not manage the `@museumwnf` scope.** It is ignored in every
  site; propagation is the only way a package version moves. Dependabot still
  handles third-party npm packages and `github-actions`.
- **Tags are immutable** in every repository.
- **Propagate with `--expect`**, always.
- **A green check must have run something.** When a downstream matrix is
  derived (websites discovered from the templates), an empty matrix is a
  discovery failure, not "nothing to do". Read the check names, not only the
  colours.
- **A breaking change in a shared package goes out in a fixed order.** First
  widen the dependent package's peer range (an additive, patch release) and
  propagate it, so every site's lockfile already carries it. Only then release
  the breaking version. `package-ci.yml`'s Downstream job runs `npm ci` and
  then installs the tarball on every site's `main`, so it checks peer
  resolution against the sites' lockfiles, not their declared ranges.

## Further reading

| Stage | Document |
|---|---|
| Application on the VPS | [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}) |
| Content import | `scripts/import-tool/README.md` (walkthrough and copy-paste version) |
| Data export on the server | [Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}), `scripts/exporters/README.md` |
| Data package publishing | `scripts/exporters/docs/publishing.md`, each exporter's `NPM_PUBLISH.md`, and data-packages' `README.md` |
| Parity gate | `scripts/parity/README.md` |
| Reusable workflows | `README.md` and `MAINTENANCE.md` in museumwithnofrontiers/viewer-workflows |
| Shared package release and propagation | `MAINTENANCE.md` in museumwithnofrontiers/viewer-workflows ("The flow"); `tools/propagate.mjs` in the same repository |
| Creating a website | [New Website Recipe]({{ '/deployment/new-website' | relative_url }}) |
