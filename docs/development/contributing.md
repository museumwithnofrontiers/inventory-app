---
layout: default
title: Contributing
nav_order: 2
parent: Development
---

# Contributing Guidelines

This page covers the branch workflow, the checks a pull request must pass, and how versions are numbered.

## Setting Up

The development tools run in Docker: the `dev` target of `.docker/Dockerfile` is the canonical environment, and `compose.yml` starts it with its database, cache and queue worker. Follow the [Development Setup]({{ '/deployment/development-setup' | relative_url }}) guide to start it.

To reset the database to a clean, seeded state, run inside the `app` container:

```bash
docker compose exec app composer ci-reset
```

## Contribution Workflow

1. Create a branch from `main`: `feature/your-feature-name` or `fix/bug-description`. Never commit to `main`.
2. Make your changes following existing patterns. See [Coding Guidelines]({{ '/guidelines/coding-guidelines' | relative_url }}).
3. Add tests. See [Testing](testing).
4. Run the checks locally (below).
5. Push and open a pull request against `main`.

## Quality Standards

Run the checks in Docker before opening a pull request. `scripts/Invoke-Check.ps1` runs them in the right container:

```powershell
.\scripts\Invoke-Check.ps1                         # lint + PHPStan + tests
.\scripts\Invoke-Check.ps1 -Check lint             # Pint and Prettier, check only
.\scripts\Invoke-Check.ps1 -Check static-analysis  # PHPStan
.\scripts\Invoke-Check.ps1 -Check test-filament    # one suite
```

The same checks as Composer scripts, inside the `app` container:

| Command | What it runs |
|---|---|
| `composer pint` | Pint, fixing style |
| `composer pint:test` | Pint, check only |
| `composer stan` | PHPStan |
| `composer test` | every test suite, in parallel |
| `composer check` | `pint:test`, `stan` and `test` |
| `composer ci-openapi-doc` | regenerates `docs/_openapi/api.json` |

A pull request merges only when the `CI` workflow's `CI Success` check passes. CI runs Pint, every test suite, the OpenAPI check (the committed `docs/_openapi/api.json` must match the generated one), the Filament theme build, dependency review, and the importer, exporter, viewer and tool checks for the paths the change touches. CI doesn't run PHPStan, so run it yourself.

## Versions and Releases

The application version is the `version` field of `package.json`. Every push to `main` runs the `Build` workflow, which tags a pre-release `<version>.<run number>`; deployment to the server uses that build. See [GitHub Workflows](workflows) for the details of each workflow.

## Code Review

Reviewers focus on:

- **Correctness**: does the change do what it claims?
- **Patterns**: does it follow existing conventions?
- **Tests**: are new behaviours covered?
- **Security**: validation, authorization through the policies, and the image and document pipelines
- **Performance**: efficient queries, no N+1 problems

## Getting Help

- [GitHub Issues](https://github.com/museumwithnofrontiers/inventory-app/issues): bug reports and feature requests

---

_Last updated: {{ site.time | date: "%B %d, %Y" }}_
