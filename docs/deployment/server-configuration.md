---
layout: default
title: Server Configuration
parent: Deployment Guide
nav_order: 4
---

# Server Configuration

{: .no_toc }

The services on the VPS (`inventory.metanull.eu`) and how `scripts/provision.sh` configures them. The same script sets up a new server; it runs as root and is safe to re-run.

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Operating System and Users

- Ubuntu 26.04 (the script warns on an older release), timezone `Europe/Brussels`.
- `deploy`: the user the deploys and the command-line tools run as. No `sudo`, member of `www-data` and `docker`. SSH by key only.
- `www-data`: PHP-FPM, Nginx and the queue worker.
- SSH: root login and password authentication are off.

The server also hosts another Laravel application. Each keeps to its own directories, database, Valkey databases and Nginx site.

## PHP

PHP 8.5 from the distribution packages: `php8.5-fpm` with the `mysql`, `sqlite3`, `mbstring`, `xml`, `curl`, `zip`, `bcmath`, `intl`, `gd` and `redis` extensions. The minor version is set once, in `provision.sh` (`PHP_VERSION`), and matches `.docker/Dockerfile` (`php:8.5-fpm-alpine`) and `composer.json` (`^8.5`). The CI job `php-version-drift` fails when the Dockerfile, the platform version in `composer.json` and the CI setup action name different minors.

PHP-FPM uses the distribution's default pool, listening on `/run/php/php8.5-fpm.sock`. `provision.sh` does not change `php.ini`, so its limits are the distribution defaults.

## Nginx

The site is `/etc/nginx/sites-available/inventory`, linked into `sites-enabled`.

- Port 80 redirects to HTTPS. Port 443 serves `/opt/inventory/current/public`.
- Every request that is not a file goes to `index.php`; PHP goes to the PHP-FPM socket.
- Headers: `Strict-Transport-Security` (one year, subdomains), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`. `server_tokens off` hides the version. A `location` that sets its own `add_header` drops these, so none does.
- Dotfiles are denied, except `.well-known`.
- `/islamicart` serves the islamicart viewer, a static single-page app in `/opt/islamicart`, written there by its own deploy workflow.

Two snippets in `/etc/nginx/snippets/` hold the locations shared by the HTTPS and HTTP-only variants: `inventory-shared-locations.conf` and `inventory-php-handler.conf`.

A catch-all site (`default-catchall`) answers host names that no site serves, such as the bare IP: `444` on HTTP, a rejected handshake on HTTPS. Without it, Nginx would hand them to the first site it loaded, under a certificate that doesn't match. It is only written when no other site already claims `default_server`.

The application itself sets the Content Security Policy (`config/csp.php`), not Nginx.

## TLS Certificates

Certbot issues the certificate before the Nginx site is written, so the site is written once, with HTTPS:

1. With OVH API credentials in `/etc/certbot/ovh.ini`, a wildcard certificate for the base domain (`*.metanull.eu`) through the DNS challenge.
2. Otherwise, a certificate for the site's own name through the standalone HTTP challenge (Nginx is stopped for it).

The `certbot.timer` renews them. When no certificate could be issued, the site is written for HTTP only; re-running the script retries.

## MySQL

MySQL server from the distribution, bound to `127.0.0.1`. The script creates the database `inventory` (`utf8mb4_unicode_ci`) and the user `inventory`, with a generated password stored in `/root/.inventory-db-credentials` and copied for `deploy` to `/home/deploy/.inventory-db-credentials`, which the first deploy reads.

A daily cron job (`/etc/cron.d/inventory-backup`, 3:30) runs `/opt/inventory/backup-db.sh` as `deploy`: a gzipped `mysqldump` into `/opt/inventory/backups/`, deleting dumps older than 14 days.

## Valkey

Valkey (Redis-compatible) on `127.0.0.1:6379`, protected mode on, `maxmemory 256mb` with `allkeys-lru`. It holds the cache, the sessions and the queue. This application uses databases 2 (`REDIS_DB`) and 3 (`REDIS_CACHE_DB`), the other application on the server 0 and 1.

## Queue Worker

`/etc/systemd/system/inventory-queue.service` runs, as `www-data` from `/opt/inventory/current`:

```bash
php artisan queue:work redis --queue=glossary,default --sleep=3 --tries=3 --max-time=3600 --memory=128
```

systemd restarts it when it exits, which is how each deploy's `queue:restart` takes effect. Its output goes to `/opt/inventory/shared/storage/logs/queue-worker.log`, and its umask (`0002`) keeps the files it writes group-writable.

```bash
systemctl status inventory-queue
```

## Firewall and Updates

- UFW: incoming traffic denied except SSH (22), HTTP (80) and HTTPS (443).
- Fail2ban: the `sshd` jail, banning for an hour after 5 failures in 10 minutes.
- `unattended-upgrades` installs the security updates.

## Docker

Docker Engine and the Compose plugin are installed, and `deploy` may run `docker compose` over SSH. The global search (Meilisearch, `search.metanull.eu`) runs on the same server; `scripts/search/` describes it.

## Other Web Servers

`deployment/nginx.conf` and `deployment/apache.conf` are sample configurations for a host other than the VPS. Replace the server name, paths and certificates, and point the PHP handler at the PHP-FPM socket of the PHP version installed (`/run/php/php8.5-fpm.sock` on Ubuntu).

## The Docker Production Image

The `prod` target of `.docker/Dockerfile` runs Nginx and PHP-FPM in one container under supervisord, with the code and the built assets baked in. The `staging` Compose profile serves it on `http://localhost:8020` to click through the imported dataset locally. Its configuration is in `.docker/nginx.conf`, `.docker/fpm.conf` (PHP-FPM on `127.0.0.1:9000`) and `.docker/php.ini` (OPcache on, 20 MB uploads, 512 MB memory). The VPS does not run this image.

---

## Next Steps

- [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}): the deploy pipeline and the server layout
- [Configuration]({{ '/deployment/configuration' | relative_url }}): environment variables
- [Testing & Troubleshooting]({{ '/deployment/testing-troubleshooting' | relative_url }}): common problems
