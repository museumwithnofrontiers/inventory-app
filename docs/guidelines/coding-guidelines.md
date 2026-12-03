---
layout: default
title: Coding Guidelines
nav_order: 1
parent: Backend Guidelines
---

# Coding Guidelines

This page covers conventions specific to this project. For general Laravel or PHP knowledge, refer to the [official Laravel documentation](https://laravel.com/docs).

## General Principles

- Follow the code style that **Laravel Pint** enforces with its `laravel` preset (`pint.json`). Pint also orders the `use` statements.
- Use **type hints** on all method parameters and return types. PHPStan (Larastan) checks them.
- Keep functions and classes small and focused on a single responsibility.
- Use PHPDoc to document complex business logic, not to restate what the code already says.
- Use Laravel abstractions (`Storage`, `Config`, Eloquent) and environment variables. No raw SQL, no hardcoded secrets.

## Naming Conventions

- **Models**: singular PascalCase (`Item`, `CollectionTranslation`)
- **API controllers**: `{Model}Controller` (e.g., `ItemController`)
- **Form Requests**: `Store{Model}Request`, `Update{Model}Request`, under `App\Http\Requests\Api`
- **API resources**: `{Model}Resource`
- **Factories**: `{Model}Factory`
- **Database tables**: plural snake_case (`items`, `collection_translations`)
- **Database columns**: snake_case (`internal_name`, `partner_id`)
- **API routes**: singular nouns (`/api/item`, `/api/context`)
- **Admin panel routes**: Filament derives them from each resource (`/admin/items`, `/admin/contexts`)

## Model Conventions

- Models use **UUID primary keys** through the `HasUuids` trait, except:
  - `Language`, keyed by its three-letter ISO 639-3 code (e.g., `eng`);
  - `Country`, keyed by its ISO 3166-1 alpha-3 code (e.g., `egy`);
  - `User`, with Laravel's default integer key.

  Code that needs a two-letter code derives it from these ids through an ISO table. The legacy two-letter codes in `backward_compatibility` are not ISO and are never used for it.
- Content models carry an `internal_name` for the back-office. The public-facing name lives in their translations.
- A record imported from a legacy row keeps that row's key in `backward_compatibility`, one string.
- `extra` holds only true one-offs. A value that more than one importer step writes, or that an exporter reads as content, gets a column, a link or a model, with its field in the panel.
- Define `$fillable` on every model.
- Relationships use standard Eloquent methods (`belongsTo`, `hasMany`, `belongsToMany`).

## Entity Structure Pattern

A new model comes with a migration, a factory, a seeder, an API resource, an API controller with Form Request validation, a policy, and tests. Each entity follows the same file layout:

```
app/Models/{Entity}.php
app/Policies/{Entity}Policy.php
app/Http/Controllers/{Entity}Controller.php
app/Http/Requests/Api/Store{Entity}Request.php
app/Http/Requests/Api/Update{Entity}Request.php
app/Http/Resources/{Entity}Resource.php
app/Filament/Resources/{Entity}Resource.php
database/factories/{Entity}Factory.php
database/migrations/{timestamp}_create_{entities}_table.php
database/seeders/{Entity}Seeder.php
tests/Api/Resources/{Entity}Test.php
tests/Filament/Resources/{Entity}ResourceTest.php
tests/Unit/Models/{Entity}FactoryTest.php
```

When adding a new entity, replicate this structure and follow the patterns of an existing entity (e.g., `Context`). API index and show requests support includes and pagination through `HasPaginationAndIncludes`, and controllers return a `*Resource`.

## Quality Controls

Run these in the Docker dev environment (`docker compose exec app ...`) before submitting code:

```bash
# Fix PHP style
composer pint

# Check PHP style only
composer pint:test

# Static analysis
composer stan

# All test suites
composer test

# All three
composer check
```

`scripts/Invoke-Check.ps1` runs the same checks from the host, in the right container.

## Common Pitfalls

- **Not running Pint** before committing: CI fails on a style difference.
- **Missing type hints**: every parameter and return value must be typed.
- **Ignoring mass assignment**: define `$fillable` on every model.
- **Not testing**: every new feature or fix needs tests.
- **Editing migrations**: never alter an existing migration; create a new one.
- **Checking a permission in a resource**: authorization goes through the model's policy, never `hasPermissionTo` in a Filament resource.
