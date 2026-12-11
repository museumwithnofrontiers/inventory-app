---
layout: default
title: Data Export and Propagation
parent: Deployment Guide
nav_order: 13
---

# Data Export and Propagation

How the content of the inventory reaches the public websites: the data packages are exported on the inventory server, released through a reviewed pull request on data-packages, and propagated to every website. Releasing a shared package (viewer-core, viewer-layout, viewer-i18n) and propagating it are workflows too. Every step is a workflow started from the Actions tab; nothing runs from a developer's computer. The decision is [ADR 010]({{ '/adr/010-server-actions-as-workflows' | relative_url }}); the whole chain, both data and code, is in [Release and Propagation]({{ '/deployment/release-and-propagation' | relative_url }}).

![The workflow runs the export batch on the inventory server, which reads the database, compares with a copy of data-packages and passes the parity gate; the job data-pr opens a pull request on data-packages; its merge publishes the packages to npm and calls the propagation, which the shared packages' Release workflow also calls; the propagation opens one pull request per website, whose merge deploys the site]({{ '/assets/images/data-export-propagation-flow.svg' | relative_url }})

Solid arrows carry data; dashed arrows are a workflow starting a step.

## The pieces

| Piece | Where | What it does |
|---|---|---|
| Workflow | `.github/workflows/export-data-packages-ovh.yml` ("Export data packages") | Uploads a bundle to the server, runs the export and the parity gate there over SSH, copies back the report and the changed packages, then opens the data-packages pull request. |
| Export | `scripts/exporters/run-export.sh`, on the inventory server | Runs the export batch (`exporter all --force --publish`) as `deploy`, with the read-only MySQL account `data_export` (`SELECT` on `inventory` only), and the parity gate on its result. It works in `/opt/exports/<export id>/` and prints a JSON result. |
| Provisioning | `scripts/exporters/provision-export.sh` (root, once) | Creates `/opt/exports` for `deploy`, the account `data_export` and its credentials file `/home/deploy/.data-export.env` (mode 600). The password is generated on the server and never printed. |
| Parity gate | `scripts/parity/run.mjs packages --no-legacy` | Checks every staged package against the stored baselines: a field or a record set that compares worse, an image URL that is not `https://inventory.metanull.eu/pub/<uuid>.<ext>`, raw HTML in a text. `--no-legacy` leaves out the live legacy sites, which the server does not reach. |
| Pull request | `scripts/exporters/open-data-pr.sh`, on the runner | Opens one pull request on data-packages, on `chore/data-<export id>`, with the token of the **data-packages App**. |
| data-packages | `museumwithnofrontiers/data-packages` | Its `ci.yml` validates the pull request. Its `release.yml` publishes every new version to npmjs on the merge (trusted publishing), then calls the propagation. |
| Release | `release.yml` in viewer-core, viewer-layout, viewer-i18n | "Run workflow" with a `version`: tags `vX.Y.Z` with the notes of its `CHANGELOG.md` section, publishes it (`package-release.yml`), then calls the propagation. |
| Propagation | `propagate.yml` in viewer-workflows, running `tools/propagate.mjs` | Opens one pull request per website (and per template), with the token of the **propagation App**. Each merges on green, per family. |
| Websites | one repository per site | Their CI checks the pull request; the merge runs `deploy.yml`, which publishes the site to GitHub Pages. |

## From the database to a website

1. **Start.** "Export data packages" runs on "Run workflow" only. Its inputs: `only` (instance slugs, comma-separated; empty for every instance) and `dry_run` (export and run the gate, open no pull request).
2. **Bundle.** On the runner, the workflow checks out data-packages' `main` and records its commit. It installs each exporter's production dependencies (the server has Node but no npm) and checks the batch plan. It uploads the exporters, the parity tool and that data-packages copy to `/opt/exports/releases/<run id>-<attempt>` on the inventory server. The three newest bundles are kept.
3. **Export.** The workflow runs `run-export.sh` on the server as `deploy`. The batch reads the live database with the account `data_export`, whose credentials are in `/home/deploy/.data-export.env`. Each instance's export is compared with its package in the data-packages copy; a changed package is staged there with its next patch version, and an unchanged one keeps its version. The batch runs every instance even when one fails. A failed instance fails the run.
4. **Gate.** The script runs the parity gate on every staged package, against the stored baselines. A failed gate stops the run: no pull request is opened. The report is copied back as the artifact `parity-report` and shown in the run summary, whether the gate passed or not.
5. **Result.** The script keeps the changed packages only and moves its work to `/opt/exports/<export id>/`. The export id is the UTC time of the run, `YYYYMMDDTHHMMZ`. The three newest exports are kept. It prints a JSON result, which the run summary shows:

   ```json
   {"operation":"data-export","export_id":"20261211T1420Z","outcome":"ok","instances":18,"gate":"passed","changed":[{"package":"@museumwnf/carpets-data","version":"1.0.48","folder":"carpets-data"}]}
   ```

   `outcome` is `ok`, `gate-failed` or `failed`. The changed packages are copied back as the artifact `data-changes`.
6. **Pull request.** The job `data-pr` runs `open-data-pr.sh` on the runner, with a token of the data-packages App: the secrets `DATA_PACKAGES_APP_ID` and `DATA_PACKAGES_APP_KEY` of the environment `inventory.metanull.eu`, the token limited to data-packages. On `chore/data-<export id>`, branched from the data-packages commit the export compared with, it commits the changed package folders and opens one pull request. Its body lists the packages and their versions and links the run and its parity report.
   - An export that changes nothing opens no pull request.
   - A second run on the same content opens none either: the pull request carries a digest of the packages, and an open one with the same digest is kept.
   - An open data pull request with other content is closed as superseded.
   - The pull request does not merge itself: a person reviews it.
   - Without the secret `DATA_PACKAGES_APP_ID`, the job prints a notice and opens nothing; the packages stay in the artifact `data-changes`. The server holds no GitHub credential.
7. **Review and merge.** data-packages' `Validate packages` check (`ci.yml`) runs on the pull request: the JSON layout, a version above `main`'s and not yet on npmjs, an `npm pack` dry run. The diff is the review of the data. A person merges it.
8. **Publish.** The merge runs data-packages' `release.yml`, which publishes every package whose version npmjs does not hold yet, through trusted publishing, with provenance. It names the versions it published, and when there is at least one, it calls viewer-workflows' `propagate.yml` with one `--expect` per version.
9. **Propagate.** `propagate.yml` mints a token of the propagation App and runs `tools/propagate.mjs`. It waits until npmjs serves every expected version (up to 15 minutes), then opens one pull request per website, on `chore/propagate-platform-packages`, which raises the package's range and lockfile. It also raises the platform ranges of the six templates.
10. **Websites.** Each pull request runs that site's CI. In a family that merges on green, a green pull request merges itself; a red one waits for a person. The merge, made with the App's token, runs the site's `deploy.yml`, which publishes it to GitHub Pages.

A shared package takes the same path from step 9. Its `release.yml`, started with "Run workflow" and a `version`, checks that `package.json` holds that version and that `CHANGELOG.md` has its section, creates the release `vX.Y.Z` with those notes, publishes the package (`package-release.yml`, trusted publishing) and calls `propagate.yml` with `--expect <package>@<version>`.

## Merge on green, per family

`MERGE_ON_GREEN` in viewer-workflows' `tools/propagate.mjs` says, per site template, whether the propagation pull requests of the sites made from it merge themselves when their checks pass. A site belongs to the family of the template it was created from. All six families merge on green. A family set to `false` gets its pull requests opened and left for review; the run's output says "(waits for review)" for each. Changing a family is a pull request on viewer-workflows, then a new tag.

## The GitHub Apps

Two GitHub Apps of the organisation, one per target. Neither key ever reaches the server.

| App | Installed on | Permissions | Secrets |
|---|---|---|---|
| data-packages App | data-packages only | Contents: write; Pull requests: write | `DATA_PACKAGES_APP_ID` and `DATA_PACKAGES_APP_KEY`, in the environment `inventory.metanull.eu` of inventory-app |
| propagation App | every website and the six templates | Contents: write; Pull requests: write | `PROPAGATION_APP_ID` and `PROPAGATION_APP_KEY`, organisation secrets shared with viewer-workflows, data-packages, viewer-core, viewer-layout and viewer-i18n |

A pull request opened, or merged, with an App's token runs the target's workflows, which a pull request opened with the workflow's own token would not. A new website is covered once the propagation App is installed on it ("All repositories" covers it at once).

## Operating it

- **First time on the server:** run `sudo bash scripts/exporters/provision-export.sh` from a checkout of inventory-app on the server. It needs Node 22 or later. Re-running it keeps the account and its credentials file.
- **A new export:** "Run workflow" on "Export data packages". To redo some sites only, set `only` to their instance slugs.
- **Check an export without a pull request:** "Run workflow" with `dry_run` on. The run summary and the artifacts `parity-report` and `data-changes` show what would be proposed.
- **A failed gate:** read the artifact `parity-report` (`diff-runs.md`, then the per-site reports). Fix the content or the exporter, or, when the change is intended, take a new baseline as `scripts/parity/README.md` describes, then run the workflow again.
- **Release a shared package:** merge the pull request that bumps `package.json` and adds the `CHANGELOG.md` section, then "Run workflow" on its Release workflow, with that version.
- **Propagate by hand:** "Run workflow" on viewer-workflows' "Propagate", with `expect` (the versions, space-separated, such as `viewer-core@5.1.0 carpets-data@1.0.48`), and optionally `repo` (some sites only, `owner/name`) and `dry_run`. Use it after a release whose propagation failed, or to move a site created after the release.
- **Verify:**

  ```bash
  gh run list -R museumwithnofrontiers/inventory-app --workflow=export-data-packages-ovh.yml -L 1
  gh run list -R museumwithnofrontiers/data-packages --workflow=release.yml -L 1
  npm view @museumwnf/<site>-data version
  gh run list -R museumwithnofrontiers/<site> --workflow=deploy.yml --branch main -L 1
  ```

The development export (`docker compose --profile jobs run --rm exporter …`, against the local staging database) stays for working on an exporter; it is described in [`scripts/exporters/README.md`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/README.md). The propagation flow is described in viewer-workflows' `MAINTENANCE.md`.
