---
layout: default
title: Development Workflow
parent: Collaborator Guide
nav_order: 5
---

# Development Workflow

The development tools run in Docker, never on the host. `compose.yml` starts one stack: the `app` container, built from the `dev` target of `.docker/Dockerfile` (PHP-FPM with the project's extensions, Composer, Node.js), an nginx `web` container serving it on `http://localhost:8010`, MySQL, Valkey, a queue worker and Mailpit.

```bash
docker compose up -d                   # the development stack
docker compose --profile docs up -d    # + the documentation site on http://localhost:4000/inventory-app/
docker compose exec app sh             # a shell in the app container
```

VS Code can attach to the same `app` container through `.devcontainer/devcontainer.json`, so the editor and the terminal share one environment. See [Development Setup]({{ '/deployment/development-setup' | relative_url }}) for the first start.

## Backend checks

Run inside the `app` container:

```bash
composer pint:test                                   # code style, check only (composer pint fixes it)
composer stan                                        # PHPStan
php artisan test --testsuite=Filament --parallel     # one suite
composer test                                        # every suite
```

From a Windows host, `scripts/Invoke-Check.ps1` runs the same checks in the right container, and `scripts/Invoke-VolumeCheck.ps1` runs Pint, PHPStan or the tests from a copy of the checkout in a Docker volume, which avoids the slow Windows file share. CI runs Pint and every test suite, but not PHPStan.

## Documentation checks

Start the `docs` profile and check that the pages you changed build and render at `http://localhost:4000/inventory-app/`. The container rebuilds the site when a file changes. When you change an API endpoint, regenerate the OpenAPI document with `composer ci-openapi-doc` and commit it.

## Test placement

- Put new Filament tests in `tests/Filament/`.
- Put management API tests in `tests/Api/`, MCP server tests in `tests/Api/Mcp/`.
- Put Artisan command tests in `tests/Console/`, and event and listener tests in `tests/Event/`.
- Put pure PHP business logic tests in `tests/Unit/`.

## Safe change habits

- Create new migrations instead of editing existing migrations.
- Keep generated files out of manual edits.
- Keep importer transformation logic close to transformer files.
- Use the existing model methods for image attach and detach.
- Build authentication pages as Filament pages; Fortify serves no route.
- Work on a `feature/*` or `fix/*` branch; never commit to `main`.
