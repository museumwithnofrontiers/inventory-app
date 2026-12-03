---
layout: default
title: Development Setup
parent: Deployment Guide
nav_order: 2
---

# Development Setup

{: .no_toc }

How to set up and use the local development environment: the Docker Compose stack in `compose.yml`.

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Prerequisites

### Required Software

**Docker Desktop** (or Docker Engine + Compose v2). Nothing else — no PHP, no
Composer, no Node, no database on the host. Every tool the project needs lives
in `.docker/Dockerfile` (PHP 8.5, Composer, Node), built and versioned once,
so every contributor runs the same toolchain. Installing PHP, Composer, or
Node.js directly on your workstation is not part of the supported workflow.

Also useful, though not required to run the stack:

- **Git**
- **VS Code** (with the Dev Containers extension if you want the editor
  attached inside the `app` container — see
  [`.devcontainer/devcontainer.json`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/.devcontainer/devcontainer.json))

## Step 1: Install Docker

Install Docker Desktop (Windows/macOS) or Docker Engine + the Compose v2 plugin
(Linux), then verify:

```bash
docker --version
docker compose version
```

That's the entire prerequisite. The `dev` target of `.docker/Dockerfile`
bundles PHP, the required extensions, Xdebug, Composer, and Node.

## Step 2: Project Setup

### 2.1 Clone Repository

```bash
git clone https://github.com/museumwithnofrontiers/inventory-app.git
cd inventory-app
```

### 2.2 Start the Stack

```bash
docker compose up -d
```

This builds the image, starts MySQL, Valkey, and Mailpit, waits for them to be
healthy, installs Composer dependencies into a named volume, runs the
migrations, and brings up php-fpm, nginx, and a queue worker. Environment
configuration for the dev stack (database, cache, queue, mail) is supplied by
`compose.yml` itself, not by a `.env` file you need to create or edit.

**Access the application:**

| | |
|---|---|
| Admin panel (the only UI) | http://localhost:8010/admin |
| API docs | http://localhost:8010/docs/api |
| Mailpit (captures all outbound mail) | http://localhost:8026 |
| MySQL | `127.0.0.1:3337`, database/user `inventory`, password `secret` |

Other profiles add services to the same stack:

| Profile | Started with | What it adds |
|---|---|---|
| `docs` | `docker compose --profile docs up -d` | This documentation site on http://localhost:4000 |
| `staging` | `docker compose --profile staging up -d` | The imported dataset, served by the production image on http://localhost:8020, with its own MySQL on `127.0.0.1:3316` |
| `search` | `docker compose --profile search up -d` | Meilisearch and the search edge on http://localhost:8091 |
| `tools` | `docker compose run --rm tools ...` | One-shot Node container (npm, Vite); also the parity check and the data-packages MCP server |
| `jobs` | `docker compose run --rm <service>` | One-shot jobs on the staging database: `staging-glossary-sync`, `staging-seed-auth`, `exporter` |
| `import` | see `scripts/import-tool/README.md` | The legacy importer (`stage`, `ship`); needs `scripts/import-tool/.env` |

`docker compose run` enables the service's own profile, so one-shot jobs need
no `--profile` flag.

## Step 3: Development Servers

`docker compose up -d` (Step 2.2) already starts everything — there is no
separate "start the server" step. To watch the logs or restart a single
service:

```bash
docker compose logs -f app
docker compose restart app
```

The only front-end asset is the admin panel's Tailwind theme
(`resources/css/filament/admin/theme.css`). Work on it (Vite) runs through the
`tools` profile, so the dev image stays free of a running Vite process:

```bash
docker compose run --rm tools npm ci
docker compose run --rm --service-ports tools npm run dev   # vite on :5173
```

## Step 4: IDE Configuration

### 4.1 VS Code Setup

Install recommended extensions:

```json
{
  "recommendations": [
    "bmewburn.vscode-intelephense-client",
    "bradlc.vscode-tailwindcss",
    "ryannaddy.laravel-artisan",
    "onecentlin.laravel-blade",
    "mikestead.dotenv"
  ]
}
```

### 4.2 VS Code Settings

Intelephense needs *a* PHP binary to introspect, but not the one that runs
your code — it never has to be the same version as `.docker/Dockerfile`. If
you don't have PHP on your machine at all, omit `php.validate.executablePath`
and let Intelephense fall back to its bundled stubs.

```json
{
  "intelephense.files.maxSize": 3000000
}
```

### 4.3 Debug Configuration

Step debugging (Xdebug) is compiled into the `dev` image but off by default.
Set `XDEBUG_MODE=debug` on the `app` container (or uncomment the line in
`.devcontainer/devcontainer.json`) to arm it against port 9003, then create
`.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Listen for Xdebug",
      "type": "php",
      "request": "launch",
      "port": 9003,
      "pathMappings": {
        "/var/www/app": "${workspaceFolder}"
      }
    }
  ]
}
```

## Step 5: Development Workflow

### 5.1 Daily Development

```bash
# Start the stack (if not already running)
docker compose up -d

# Access applications:
# - Admin panel: http://localhost:8010/admin
# - API docs: http://localhost:8010/docs/api
# - Vite dev server: http://localhost:5173 (docker compose run --rm --service-ports tools npm run dev)
```

### 5.2 Code Quality

Everything runs inside the containers:

```bash
docker compose exec app composer check      # pint --test, phpstan, pest
docker compose exec app composer pint       # fix code style
docker compose exec app composer stan       # phpstan
docker compose run --rm tools npx prettier --check --ignore-unknown ./resources/**
```

On Windows,
[`scripts/Invoke-Check.ps1`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/Invoke-Check.ps1)
and
[`scripts/Invoke-Fix.ps1`](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/Invoke-Fix.ps1)
run the same checks and fixes through `docker compose run`.

### 5.3 Database Management

```bash
# Snapshot auth before a destructive reset
docker compose exec app php artisan auth:snapshot auth-snapshots/pre-reset.json.enc --force

# Reset database and run migrations
docker compose exec app php artisan db:wipe --force
docker compose exec app php artisan migrate --force
docker compose exec app php artisan db:seed --class=MinimalDatabaseSeeder --force
docker compose exec app php artisan permissions:sync

# Restore users, MFA setup, role assignments and direct permissions
docker compose exec app php artisan auth:restore auth-snapshots/pre-reset.json.enc --force

# Create new migration
docker compose exec app php artisan make:migration create_example_table

# Create new model with factory and seeder
docker compose exec app php artisan make:model Example -mfs

# Run specific seeder
docker compose exec app php artisan db:seed --class=ExampleSeeder
```

On Windows, `scripts/Reset-Database.ps1` wraps the snapshot/wipe/migrate/seed/
restore sequence above in one command, already routed through
`docker compose run --rm app`.

### 5.4 Admin Panel Theme

```bash
# Install a front-end dependency
docker compose run --rm tools npm install package-name

# Build the theme for production
docker compose run --rm tools npm run build
```

## Step 6: Testing Environment

### 6.1 Backend Testing

The suite runs against SQLite `:memory:` — `phpunit.xml` forces that
regardless of the container's own `DB_CONNECTION`, so tests never touch the
dev database. The suites are `Unit`, `Api`, `Filament`, `Configuration`,
`Console`, `Event` and `Integration`:

```bash
docker compose exec app composer test                            # every suite
docker compose exec app php artisan test --testsuite=Api         # one suite
docker compose exec app php artisan test --filter ExampleTest    # one test
```

### 6.2 Admin Panel Testing

The admin panel is tested from PHP, in the Filament suite (`tests/Filament/`):

```bash
docker compose exec app php artisan test --testsuite=Filament
```

### 6.3 API Testing

The REST API answers 404 on every `/api` route until it is switched on. Add
`API_ENABLED=true` to a `.env` at the repository root (the compose file does
not set it, so Laravel reads it from there), then restart `app`:

```bash
curl http://localhost:8010/api/health
```

The other routes need an OAuth access token (Laravel Passport):

```bash
curl -X GET http://localhost:8010/api/project \
     -H "Accept: application/json" \
     -H "Authorization: Bearer YOUR_TOKEN"
```

**Windows (PowerShell)**, where the trailing `\` line continuation is bash
syntax — use a backtick, and call `curl.exe` directly so it isn't resolved to
the `Invoke-WebRequest` alias:

```powershell
curl.exe -X GET http://localhost:8010/api/project `
     -H "Accept: application/json" `
     -H "Authorization: Bearer YOUR_TOKEN"
```

## Step 7: Common Development Tasks

### 7.1 Creating New Features

```bash
# 1. Create migration
docker compose exec app php artisan make:migration create_feature_table

# 2. Create model with factory and seeder
docker compose exec app php artisan make:model Feature -mfs

# 3. Create controller
docker compose exec app php artisan make:controller FeatureController --api

# 4. Create resource
docker compose exec app php artisan make:resource FeatureResource

# 5. Add routes to routes/api.php
# 6. Create tests
docker compose exec app php artisan make:test FeatureTest
```

### 7.2 Database Seeding

```bash
# Create seeder
docker compose exec app php artisan make:seeder FeatureSeeder

# Add to DatabaseSeeder.php
# Run seeder
docker compose exec app php artisan db:seed --class=FeatureSeeder
```

### 7.3 Admin Panel Pages

```bash
# Create a Filament resource (list, create and edit pages) for a model
docker compose exec app php artisan make:filament-resource Feature

# Create a standalone Filament page
docker compose exec app php artisan make:filament-page FeatureReport
```

Resources and pages live in `app/Filament/`, their tests in `tests/Filament/`.
The [Filament Back-Office]({{ '/collaborators/filament-admin' | relative_url }})
guide covers the authorization rules every resource follows.

## Step 8: Troubleshooting

### 8.1 Common Issues

#### Port Already in Use

The dev stack publishes `8010` (nginx), `3337` (MySQL), `8026` and `1026`
(Mailpit). Find and stop whatever already owns one of them:

**Linux/macOS:**

```bash
lsof -ti:8010 | xargs kill -9
```

**Windows (PowerShell)**, where `lsof`/`xargs` do not exist:

```powershell
Get-NetTCPConnection -LocalPort 8010 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object { Stop-Process -Id $_ -Force }
```

Or change the published port for the service in `compose.yml`.

#### Composer Issues

```bash
docker compose exec app composer clear-cache
docker compose run --rm --no-deps app composer install
docker compose exec app composer dump-autoload
```

#### NPM Issues

```bash
docker compose run --rm tools npm cache clean --force
docker compose run --rm tools sh -c "rm -rf node_modules && npm ci"
```

### 8.2 Performance Issues

#### Slow Artisan Commands

```bash
# Clear all caches
docker compose exec app php artisan optimize:clear

# Disable Xdebug when not debugging — unset XDEBUG_MODE (or leave it unset,
# it is off by default) rather than editing php.ini inside the container.
```

#### Slow Frontend Compilation

To raise Node's memory limit for the `tools` container, set `NODE_OPTIONS` as
an environment override on the `run` command rather than inside the
container:

```bash
docker compose run --rm -e NODE_OPTIONS=--max-old-space-size=4096 tools npm run build
```

## Step 9: Development Scripts

### 9.1 Composer Scripts

Run inside the container:

| Script | What it runs |
|---|---|
| `composer check` | `pint:test`, `stan` and `test`, in that order |
| `composer pint` / `composer pint:test` | Fix the code style / check it |
| `composer stan` | PHPStan (Larastan) |
| `composer test` | Every test suite, one after the other, each in parallel processes |
| `composer ci-test` | The Unit, Api and Filament suites |
| `composer ci-openapi-doc` | Regenerate the committed OpenAPI document |

```bash
docker compose exec app composer check
```

The PowerShell helpers in `scripts/` (`Invoke-Check.ps1`, `Invoke-Fix.ps1`,
`Invoke-Pest.local.ps1`, `Invoke-Phpstan.local.ps1`) run the same commands
through `docker compose run`; [Scripts]({{ '/development/scripts/' | relative_url }})
describes them.

## Step 10: Git Workflow

### 10.1 Branch Management

```bash
# Create feature branch
git checkout -b feature/new-feature

# Commit changes
git add .
git commit -m "feat: add new feature"

# Push branch
git push origin feature/new-feature
```

### 10.2 Before a Pull Request

```bash
docker compose exec app composer check
docker compose exec app composer ci-openapi-doc   # commit the document if it changed
```

CI checks the code style (Pint), runs every test suite, checks that the
committed OpenAPI document is up to date and builds the theme, each when the
files it covers have changed.

---

## Next Steps

- [Configuration]({{ '/deployment/configuration' | relative_url }}) - Environment variables
- [Testing Guide]({{ '/development/testing' | relative_url }}) - Comprehensive testing strategies
- [API Documentation]({{ '/api/' | relative_url }}) - API endpoint documentation
