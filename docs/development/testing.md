---
layout: default
title: Testing
nav_order: 1
parent: Development
---

# Testing Guide

Every change to the codebase includes tests. This page explains how the suites are organised, how to run them, and the patterns new tests follow.

## Test Suites

`phpunit.xml` defines seven suites, one per top-level directory of `tests/`:

| Suite | Directory | What it covers |
|---|---|---|
| `Unit` | `tests/Unit/` | Models, form requests, policies, services and helpers |
| `Api` | `tests/Api/`, `tests/Pub/` | The management API, the MCP server (`tests/Api/Mcp/`) and the public picture URL `/pub` |
| `Filament` | `tests/Filament/` | The `/admin` panel: resources, relation managers, pages, widgets, authorization |
| `Configuration` | `tests/Configuration/` | Configuration, security headers and generated files, such as the OpenAPI document |
| `Console` | `tests/Console/` | Artisan commands |
| `Event` | `tests/Event/` | Events and listeners, such as the image and document pipelines |
| `Integration` | `tests/Integration/` | Multi-step workflows across several parts |

CI runs every suite on each pull request that touches the backend.

## Running Tests

Run the tests in the Docker dev environment, never with a PHP installed on the host:

```bash
# Every suite, in parallel
docker compose exec app composer test

# One suite
docker compose exec app php artisan test --testsuite=Filament --parallel

# One file or directory
docker compose exec app php artisan test tests/Api/Resources/ItemTest.php
```

`scripts/Invoke-Check.ps1 -Check test` and its `test-*` variants run the same commands for you.

### On Windows with Docker Desktop: run from a volume

Docker Desktop reads a bind-mounted Windows folder through the WSL2 VM's file share, which is slow for the many small PHP files a test run loads. `scripts/Invoke-VolumeCheck.ps1` copies the checkout into a Docker volume first and runs one check there, which is much faster:

```powershell
.\scripts\Invoke-VolumeCheck.ps1 -Check pint
.\scripts\Invoke-VolumeCheck.ps1 -Check phpstan
.\scripts\Invoke-VolumeCheck.ps1 -Check tests
.\scripts\Invoke-VolumeCheck.ps1 -Check tests -Tests tests/Filament/RelationManagers
.\scripts\Invoke-VolumeCheck.ps1 -Check tests -Path C:\worktrees\my-branch
```

Each check uses its own volume, so the three can run at the same time. PHPStan keeps its result cache between runs. The copy is one-way: Pint only reports (`--test`), so fix style on the checkout itself.

## Test Organisation

```
tests/
├── Api/
│   ├── Resources/          # one file per API resource: ItemTest.php, PartnerTest.php...
│   ├── Traits/             # shared API test traits (authentication, CRUD, images, permissions)
│   ├── Middleware/         # authentication and authorization middleware
│   └── Mcp/                # the inventory MCP server
├── Pub/                    # /pub/{filename}
├── Filament/
│   ├── Resources/          # one file per Filament resource
│   ├── RelationManagers/
│   ├── Pages/              # login, registration, verification, two-factor, profile
│   ├── Authorization/
│   └── Concerns/           # InteractsWithAdminPanel and other helpers
├── Unit/
│   ├── Models/
│   ├── Requests/
│   ├── Policies/
│   └── Services/
├── Configuration/
├── Console/
├── Event/
├── Integration/
└── Traits/                 # shared traits, such as IssuesOAuthTokens
```

Tests are grouped by domain, not by HTTP method: one file holds every test of a resource. `tests/README.md` describes the layout and the shared traits in more detail.

## Key Principles

- **Write tests for all new functionality**: no untested code enters `main`.
- **Follow existing patterns**: look at a similar entity's tests and replicate the structure.
- **Start from a clean database**: use `RefreshDatabase`.
- **Use factories**: `create()` for records that need to be in the database, `make()->toArray()` for request payloads.
- **Authenticate through the shared helpers**: `AuthenticatesApiRequests` for the API, the `create*User()` helpers of `InteractsWithAdminPanel` for the panel. They create a user with the permissions the test needs.
- **Fake the image disks**: the base `TestCase` already fakes the originals disk; fake `local` (uploads) and `public` (pictures) yourself when a test touches them, and dispatch real events.
- **Test behaviour, not framework internals**: focus on the business logic, not on whether Laravel works.

## What Reviewers Look For

1. **Coverage**: new features and bug fixes have corresponding tests.
2. **Isolation**: each test is independent; no test depends on another.
3. **Clarity**: descriptive test names that explain the scenario being tested.
4. **Edge cases**: validation failures, missing records and permission denials are tested.

---

For related information, see:

- [Contributing Guide](contributing): PR workflow and quality standards
- [Backend Guidelines]({{ '/guidelines/' | relative_url }}): coding conventions
