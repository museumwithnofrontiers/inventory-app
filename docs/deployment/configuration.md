---
layout: default
title: Configuration
parent: Deployment Guide
nav_order: 6
---

# Configuration

{: .no_toc }

The environment variables the application reads, where each environment gets them from, and the defaults.

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Where the Configuration Comes From

| Environment | Source |
|---|---|
| Development | `compose.yml` sets the variables on the containers (`x-app-env`): MySQL on `mysql`, Valkey on `valkey` (databases 2 and 3), mail to Mailpit, `APP_ENV=local`. Laravel also reads a `.env` at the repository root for any variable the compose file does not set. |
| Local staging | `compose.yml` (`x-staging-app-env`): `APP_ENV=staging`, debug off, Valkey databases 4 and 5. |
| Tests | `phpunit.xml` forces SQLite `:memory:`. |
| The VPS | `/opt/inventory/shared/.env`, created from `.env.example` by the first deploy and edited by hand afterwards ([Production Deployment]({{ '/deployment/production-deployment' | relative_url }})). |

`.env.example` is the reference: every variable below is listed there with its default. Outside development the configuration is cached (`php artisan optimize`), so a change to `.env` takes effect at the next deploy, or after `php artisan optimize`.

## Application

| Variable | Default | Meaning |
|---|---|---|
| `APP_NAME` | `Inventory-App` | Shown in the panel and in mail |
| `APP_ENV` | `production` | `local`, `testing`, `staging` or `production` |
| `APP_KEY` | empty | Encryption key. `php artisan key:generate`; the first deploy generates it |
| `APP_DEBUG` | `false` | Never `true` outside development |
| `APP_URL` | `http://localhost` | Full URL of the site, used in links and mail |
| `APP_TIMEZONE` | `UTC` | |
| `APP_LOCALE`, `APP_FALLBACK_LOCALE` | `en` | |
| `APP_MAINTENANCE_DRIVER` | `file` | Where `php artisan down` keeps its state |
| `APP_DEFAULT_ADMIN_*`, `APP_DEFAULT_USER_*` | `admin@example.com`, `user@example.com` | The accounts `LocalUserSeeder` creates. It refuses to run unless `APP_ENV=local` |

## Database

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=laravel
DB_USERNAME=root
DB_PASSWORD=
```

MySQL in development (MySQL 8.4 container) and on the VPS. SQLite is used by the tests only.

## Cache, Sessions and Queue

`.env.example` uses the database for all three:

```env
CACHE_STORE=database
SESSION_DRIVER=database
QUEUE_CONNECTION=database
```

Development, local staging and the VPS use Valkey for all three (`redis`):

```env
CACHE_STORE=redis
SESSION_DRIVER=redis
QUEUE_CONNECTION=redis
REDIS_CLIENT=phpredis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_DB=2
REDIS_CACHE_DB=3
```

`REDIS_DB` holds the sessions and the queue, `REDIS_CACHE_DB` the cache. Each environment sharing one Valkey gets its own pair: another application on the VPS uses 0 and 1, and the local staging stack uses 4 and 5 so its sessions and jobs never reach the development worker.

A queue worker must run, or queued jobs (the glossary spelling sync above all) wait forever: the `worker` service in development, `inventory-queue.service` on the VPS.

### Session Cookie

| Variable | Default | Meaning |
|---|---|---|
| `SESSION_LIFETIME` | `120` | Minutes |
| `SESSION_ENCRYPT` | `false` | |
| `SESSION_DOMAIN` | `null` | The cookie's domain. `null` is the site's own host; set `.example.org` (leading dot) only to share the session with subdomains |
| `SESSION_SECURE_COOKIE` | unset | `true` sends the cookie over HTTPS only |
| `SESSION_SAME_SITE` | `lax` | |

## Mail

```env
MAIL_MAILER=log
MAIL_HOST=127.0.0.1
MAIL_PORT=25
MAIL_USERNAME=null
MAIL_PASSWORD=null
MAIL_ENCRYPTION=null
MAIL_FROM_ADDRESS="user@example.com"
MAIL_FROM_NAME="${APP_NAME}"
```

With `MAIL_MAILER=log`, mail is written to the log and never sent. Invitations (`user:create`), password resets and e-mail verification need a real mailer (`smtp`). In development every message goes to Mailpit, at `http://localhost:8026`. `php artisan mail:test someone@example.org` sends a test message.

## REST API and OAuth

```env
API_ENABLED=false
#PASSPORT_PRIVATE_KEY=
#PASSPORT_PUBLIC_KEY=
PASSPORT_ACCESS_TOKEN_MINUTES=60
PASSPORT_REFRESH_TOKEN_DAYS=30
API_DOCS_ENABLED=false
```

- `API_ENABLED`: while `false`, every route under `/api` answers 404 before authentication runs (`config/api.php`). The routes stay registered, so the OpenAPI export keeps working.
- The API authenticates with OAuth 2.1 (Laravel Passport). The only grant is the authorization code with PKCE (S256), for every client, and every authorization goes through the panel's consent page.
- The signing keys are `storage/oauth-private.key` and `storage/oauth-public.key` (`php artisan passport:keys`); on the VPS the first deploy creates them in shared storage. Set `PASSPORT_PRIVATE_KEY` and `PASSPORT_PUBLIC_KEY` only to supply the keys some other way.
- `API_DOCS_ENABLED`: the API documentation at `/docs/api` is open in the `local` and `testing` environments, to signed-in users elsewhere, and to everyone when this is `true`.

## MCP Server

```env
#MCP_LOCAL_USER=user@example.com
#MCP_REDIRECT_DOMAINS=
```

- `MCP_LOCAL_USER`: the account `php artisan mcp:start inventory` acts as.
- `MCP_REDIRECT_DOMAINS`: the domains MCP clients may register redirects to, comma-separated. Unset, they are localhost, `claude.ai` and `claude.com`.

## Image and Document Storage

Images go through three disks, documents through two. Each is set by a disk variable and a directory variable (`config/localstorage.php`). These are the defaults:

```env
# Uploads: transient and private, the input of the image upload pipeline
UPLOAD_IMAGES_DISK=local
UPLOAD_IMAGES_DIRECTORY=image_uploads
UPLOAD_IMAGES_MAX_SIZE=20480

# Originals: pristine, private, never web-reachable. They hold the
# available-image pool and the original of every attached image.
AVAILABLE_IMAGES_DISK=image-originals
AVAILABLE_IMAGES_DIRECTORY=images

# Pictures: the cache of burned renditions (copyright drawn in) that
# /pub/{filename} serves
PICTURES_DISK=public
PICTURES_DIRECTORY=pictures

# Document uploads: transient and private
UPLOAD_DOCUMENTS_DISK=local
UPLOAD_DOCUMENTS_DIRECTORY=document_uploads
UPLOAD_DOCUMENTS_MIN_SIZE=1
UPLOAD_DOCUMENTS_MAX_SIZE=20480
UPLOAD_DOCUMENTS_EXTENSIONS=pdf
UPLOAD_DOCUMENTS_MIME_TYPES=application/pdf

# Documents: the PDFs attached to items and publications. /doc/{filename}
# serves the publications' PDFs only
DOCUMENTS_DISK=document-originals
DOCUMENTS_DIRECTORY=documents
```

- Sizes are in kilobytes.
- The disks are defined in `config/filesystems.php`. `local` is `storage/app/private`, `public` is `storage/app/public`, `image-originals` and `document-originals` are under `storage/app/private` and write files `0660` and directories `0770`, so `deploy` and `www-data` share them.
- `AVAILABLE_IMAGES_DISK` must never be `public`, which would put the originals on the web-reachable disk. `scripts/deploy.sh` refuses to deploy when it resolves to `public`.
- `php artisan storage:image-path {upload|available|pictures} --json` prints the disk, directory and absolute path each one resolves to.
- Only local disks are used and tested. `config/filesystems.php` also defines an `s3` disk (the `AWS_*` variables), but the image pipeline (file moves, the `/pub` cache, the shared permissions) does not run on it.

### Public URL Throttles

| Variable | Default | Meaning |
|---|---|---|
| `PUB_PICTURES_THROTTLE` | `100` | Renditions burned and errors per minute and IP on `/pub/{filename}`. A `304` or a picture served from the cache doesn't count |
| `DOC_DOCUMENTS_THROTTLE` | `60` | Files served and errors per minute and IP on `/doc/{filename}`. A `304` doesn't count |

## Content Security Policy

```env
CSP_ENABLED=true
CSP_REPORT_ONLY=false
```

Every page carries the policy defined in `config/csp.php`. With `CSP_REPORT_ONLY=true` it is sent as `Content-Security-Policy-Report-Only`: violations are reported, not blocked. `CSP_REPORT_URI` sets where reports go.

## Proxies and Cross-Origin Requests

```env
TRUSTED_PROXIES=
CORS_ALLOWED_ORIGINS=
```

- `TRUSTED_PROXIES`: comma-separated IPs or CIDR blocks of reverse proxies whose `X-Forwarded-*` headers Laravel believes. Empty on the VPS, where Nginx passes requests straight to PHP-FPM. It is read with `env()` in `bootstrap/app.php`, so with a cached configuration only a real environment variable counts, not the `.env`. [Trusted Proxy Configuration]({{ '/deployment/trusted-proxies' | relative_url }}) has the details.
- `CORS_ALLOWED_ORIGINS`: comma-separated origins allowed to call `/api/*` from a browser. Empty allows none. [CORS Configuration]({{ '/deployment/cors-configuration' | relative_url }}) has the details.

## Logging

```env
LOG_CHANNEL=stack
LOG_STACK=single
LOG_LEVEL=debug
```

The `stack` channel writes to `storage/logs/laravel.log` (`single`). Set `LOG_STACK=daily` for one file per day (`laravel-<date>.log`), kept `LOG_DAILY_DAYS` days (14 by default), and `LOG_LEVEL=error` or `warning` to log less.

---

## Next Steps

- [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}): where the VPS keeps its `.env`
- [Development Setup]({{ '/deployment/development-setup' | relative_url }}): the local stack
- [Server Configuration]({{ '/deployment/server-configuration' | relative_url }}): the services on the VPS
