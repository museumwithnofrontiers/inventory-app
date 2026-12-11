---
layout: default
title: ADR 010 — Every server-side action is a workflow that runs one script
parent: Architecture Decisions
nav_order: 10
---

# ADR 010 — Every server-side action is a workflow that runs one script

- **Status:** Accepted (Pascal, 2026-12-11)
- **Date:** 2026-12-11
- **Milestone:** M18 — Search data stays on the inventory server (design #3022)

## Context

Some operations run on the inventory server (OVH) or act on the GitHub repositories: a deploy, loading the search index, an export, opening a pull request in a site repository. M18 adds the search export on the server, followed by pull requests in `search` and `my-collection` ([ADR 008](008-search-data-on-the-server)).

When such an operation needs someone to log in to the server and type commands, a business owner who wants a new version published has to ask an administrator. A later panel page could let them start these operations and follow them, but only if each operation already has one way to be started and one way to report its result.

## Decision

1. **Every operation on the server is a GitHub Actions workflow in inventory-app.** It has a `workflow_dispatch` trigger, with named inputs for the choices a person makes (for example `allow_shrink`). It may also run on other triggers (a push, a schedule, another workflow).
2. **The workflow calls one script on the server.** It connects over SSH as `deploy`, never as root, and runs one script from the repository. All the steps of the operation are in that script, so the workflow only uploads it, starts it and reports what it returns.
3. **The script reports its result.** It exits non-zero on failure, and it writes a short JSON result with at least the operation, its id, the outcome and its counts. The workflow puts that result in its run summary.
4. **The server holds no GitHub credential.** Repository writes, such as a pull request with files the server produced, are done by the workflow, with a token from a GitHub App limited to the repositories it writes to.
5. **One-time setup is outside this rule.** Provisioning (`scripts/provision.sh`, `scripts/search/provision-search.sh`) runs by hand as root, once, and again only when the setup it describes changes. Each provisioning script can be run again without changing what is already in place.

## Consequences

- **Starting an operation:** a person starts it with "Run workflow" in the repository's Actions tab. A later client, such as a panel page, can start the same workflow through GitHub's `workflow_dispatch` API and read its status, log and summary from the run. Neither the server nor the script changes for that.
- **What such a client needs:** a GitHub App limited to starting and reading workflows (`actions:write`) on inventory-app. It needs no access to the server and no write access to the code.
- **Logs and history:** every run, its inputs and its result are kept in GitHub Actions, whoever started it.
- **Current state:**
  - `deploy-ovh.yml` follows this rule: it runs `scripts/deploy.sh` on the server.
  - `deploy-search-ovh.yml` follows this rule since M18: it runs `scripts/search/run-export.sh` and the loader on the server, and its job `data-prs` opens the site pull requests with the search data App's token.
  - `export-data-packages-ovh.yml` ("Export data packages") follows this rule since M20: it runs `scripts/exporters/run-export.sh` on the server, which exports with the read-only account `data_export` and runs the parity gate, and its job `data-pr` opens the data-packages pull request with the data-packages App's token. Its provisioning is `scripts/exporters/provision-export.sh`. See [Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}).
  - The steps after that pull request run on GitHub, not on the server, and are workflows too (M20): data-packages' `release.yml` publishes and calls viewer-workflows' `propagate.yml`; viewer-core, viewer-layout and viewer-i18n release with "Run workflow" on their `release.yml`, which publishes and calls the same propagation. The propagation's repository writes use the propagation App's token.
  - The viewer deploy workflows (`deploy-viewer-*-ovh.yml`) still copy built files with `scp` and run nothing on the server; their removal is proposed in inventory-app#3104.
  - The import tool's `ship` is still started by hand from a developer's machine: it sends the local staged database, which only that machine holds.
