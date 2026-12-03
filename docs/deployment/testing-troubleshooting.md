---
layout: default
title: Testing & Troubleshooting
parent: Deployment Guide
nav_order: 7
---

# Testing & Troubleshooting

{: .no_toc }

How to check that the application works, locally and on the VPS, and what to do about the common failures.

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Testing the Application

### Test Suites

The tests are Pest tests, run against SQLite `:memory:`: `phpunit.xml` forces it, so they never touch a real database.

| Suite | Covers |
|---|---|
| `Unit` | Classes on their own |
| `Api` | The REST API |
| `Filament` | The admin panel |
| `Configuration` | The configuration files |
| `Console` | The Artisan commands |
| `Event` | Events and listeners |
| `Integration` | Flows across several parts |

```bash
docker compose exec app composer test                         # every suite
docker compose exec app php artisan test --testsuite=Filament # one suite
docker compose exec app composer check                        # Pint, PHPStan, then every suite
```

CI (`.github/workflows/continuous-integration.yml`) runs each suite in its own job, with coverage, when backend files change. It also checks the code style, the PHP version agreement, the committed OpenAPI document and the theme build.

### Quick Check of the Local Stack

```bash
docker compose ps                                   # every service running, migrate exited 0
curl -I http://localhost:8010/                      # 302 to /admin
curl -I http://localhost:8010/admin/login           # 200
curl -I http://localhost:8010/up                    # 200: the application boots
docker compose exec app php artisan migrate:status
docker compose exec app php artisan about
```

### Quick Check of the VPS

Each deploy ends with a smoke check: `/` must redirect to `/admin` and `/admin/login` must answer 200. By hand:

```bash
curl -I https://inventory.metanull.eu/
curl -I https://inventory.metanull.eu/admin/login
curl -I https://inventory.metanull.eu/up
```

The response headers include `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options` and `Content-Security-Policy`.

## Troubleshooting the Local Stack

### A Service Does Not Start

```bash
docker compose ps -a
docker compose logs migrate
docker compose logs app
```

`app`, `worker` and `docs-model` wait for `migrate` to exit successfully. When a migration fails, `migrate`'s log says why; fix it, then `docker compose up -d` again.

### Port Already in Use

The stack publishes `8010` (nginx), `3337` (MySQL), `8026` and `1026` (Mailpit), all on `127.0.0.1`. Stop whatever owns the port, or change the published port in `compose.yml`.

```powershell
Get-NetTCPConnection -LocalPort 8010 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
```

### Class Not Found, Stale Configuration

```bash
docker compose exec app composer dump-autoload
docker compose exec app php artisan optimize:clear
```

`vendor/` lives in the `dev-vendor` volume, not in the checkout. After a dependency change, run `docker compose run --rm --no-deps app composer install`.

### Queued Jobs Never Run

The `worker` service consumes the queue. Check it is running, and restart it after changing a job's code:

```bash
docker compose ps worker
docker compose restart worker
docker compose exec app php artisan queue:status
```

### Mail Does Not Arrive

In development every message goes to Mailpit, at `http://localhost:8026`. Nothing leaves the machine.

### Start From an Empty Database

The dev database is disposable:

```bash
docker compose down -v
docker compose up -d
```

`down -v` removes the `inventory_*` volumes only. The staging volumes (`inventory-staging-*`) are external and survive it.

## Troubleshooting the VPS

### A Deploy Fails

Read the failed step in the `Deploy to OVH` run. `deploy.sh` prints `[DEPLOY]` lines; the last one names the problem.

| Message | Cause | Fix |
|---|---|---|
| `scripts/deploy.sh and release.tar.gz come from different commits` | The Build run, the checkout and the artifact disagree | Start the deploy again with the right Build run ID |
| `SSH auth rejected` | `VPS_SSH_KEY` or `VPS_SSH_USER` is wrong | Fix the secrets of the `inventory.metanull.eu` environment |
| `... is not writable. Run provision.sh first.` | `/opt/inventory` is missing or not owned by `deploy` | Run `scripts/provision.sh` as root |
| `Could not give ... to the www-data group` | `deploy` is not in `www-data`, or does not own the file | Run `provision.sh`, or give the file back to `deploy` |
| `The available-images disk resolves to 'public'` | `AVAILABLE_IMAGES_DISK=public` in the `.env` | Set it to `image-originals`, or remove the line, then deploy again |
| `Smoke check FAILED` | The new release does not answer | Read the application log; the release is already live, so fix forward or roll back ([Production Deployment]({{ '/deployment/production-deployment' | relative_url }})) |

Every check before the `current` symlink is swapped leaves the previous release serving.

### 500 Internal Server Error

```bash
tail -n 100 /opt/inventory/shared/storage/logs/laravel.log
tail -n 100 /var/log/nginx/error.log
```

Check that `/opt/inventory/shared/.env` exists, is owned by `deploy:www-data` with mode `640`, and has an `APP_KEY`. After editing it, run `php artisan optimize` in `/opt/inventory/current`.

### 502 Bad Gateway

Nginx cannot reach PHP-FPM:

```bash
systemctl status php8.5-fpm
ls -l /run/php/php8.5-fpm.sock
```

The socket in `/etc/nginx/snippets/inventory-php-handler.conf` must match the installed PHP-FPM.

### 413 Request Entity Too Large

Nginx refused an upload larger than its `client_max_body_size`, which `provision.sh` does not set. Raise it, and PHP's `upload_max_filesize` and `post_max_size`, above `UPLOAD_IMAGES_MAX_SIZE` (20 MB by default).

### Queued Jobs Never Run

```bash
systemctl status inventory-queue
tail -n 100 /opt/inventory/shared/storage/logs/queue-worker.log
```

### Database Connection Refused

MySQL listens on `127.0.0.1` only. Check `systemctl status mysql`, and that the `DB_*` values in the `.env` match `/home/deploy/.inventory-db-credentials`.

### Certificate Problems

```bash
certbot certificates
systemctl list-timers certbot.timer
```

Re-running `provision.sh` retries a certificate that could not be issued, then rewrites the Nginx site.

## Information to Include When Asking for Help

```bash
docker compose exec app php artisan about
docker compose exec app php artisan migrate:status
tail -n 50 storage/logs/laravel.log
```

Never paste the `.env`: it holds the database password and the app key.

---

## Next Steps

- [Development Setup]({{ '/deployment/development-setup' | relative_url }}) - The local stack
- [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}) - The deploy pipeline and rollback
- [Server Configuration]({{ '/deployment/server-configuration' | relative_url }}) - The services on the VPS
