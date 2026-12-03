---
layout: default
title: Production Deployment
parent: Deployment Guide
nav_order: 1
---

# Production Deployment

{: .no_toc }

How a merge to `main` reaches the VPS (`inventory.metanull.eu`), how the server is laid out, and what to do when a deploy fails.

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Where the Application Runs

| Host | Role |
|---|---|
| The VPS (OVH), `inventory.metanull.eu` | Runs this application. Deployed automatically from `main`. |
| mwnf-server, `virtual-office.museumwnf.org` | Production server of the legacy MWNF system: the legacy back-office, its databases and image tree. The importer reads from it; this application is not deployed to it. |

The VPS is an Ubuntu 26.04 server set up by `scripts/provision.sh`: Nginx, PHP 8.5-FPM, MySQL, Valkey, and a `deploy` user without `sudo`. [Server Configuration]({{ '/deployment/server-configuration' | relative_url }}) describes each service.

## The Pipeline

Two workflows deploy the application. Both can also be started by hand from the Actions tab.

1. **Build** (`.github/workflows/build.yml`) runs on every push to `main` and on `v*.*.*` tags.
   - Installs the production Composer dependencies (`--no-dev`), checks the platform requirements against `composer.json`, publishes the Filament assets and builds the panel theme (`npm run build`).
   - Packages `app`, `bootstrap`, `config`, `database`, `public`, `resources`, `routes`, `vendor`, the empty `storage` tree, `.env.example`, `artisan` and a `VERSION` file (version, commit, build number).
   - Uploads it as the artifact `release-<commit>` (`release.tar.gz`, kept 7 days), and attaches a zip to a GitHub pre-release tagged `<version>.<run number>`.
2. **Deploy to OVH** (`.github/workflows/deploy-ovh.yml`) runs when Build completes successfully on `main`. Started by hand, it takes a Build run ID, or the latest successful Build on `main` when left empty.
   - Checks out `scripts/deploy.sh` from the commit the artifact was built from, and refuses to deploy when the script, the artifact's `VERSION` and the Build run name different commits.
   - Copies the tarball and `deploy.sh` to the VPS over SSH, runs `deploy.sh` as the `deploy` user, then removes both files.
   - Uses the GitHub environment `inventory.metanull.eu`, whose secrets `VPS_HOST`, `VPS_SSH_USER` and `VPS_SSH_KEY` name the server, the user and its private key.

Deploys never run concurrently: a second one waits for the first.

There is no command to run. To check the last deploy:

```bash
gh run list -R museumwithnofrontiers/inventory-app --workflow=deploy-ovh.yml --limit 1
```

## Server Layout

Everything the application owns is under `/opt/inventory`, owned by `deploy:www-data`:

```
/opt/inventory/
├─ current -> releases/<timestamp>     the live release (symlink)
├─ releases/
│  └─ <YYYYmmddHHMMSS>/                one directory per deploy, the last 5 kept
│     ├─ .env -> ../../shared/.env
│     └─ storage -> ../../shared/storage
├─ shared/
│  ├─ .env                             the configuration, kept across deploys
│  └─ storage/                         logs, sessions, caches, images, documents,
│                                      OAuth signing keys
├─ backups/                            daily MySQL dumps
└─ backup-db.sh
```

Nginx serves `/opt/inventory/current/public`. The queue worker (`inventory-queue.service`) runs from `/opt/inventory/current`.

## What `deploy.sh` Does

`scripts/deploy.sh` runs as `deploy`, without `sudo`, and is safe to re-run.

1. **Pre-flight.** Refuses to run as root, and checks that PHP, `tar`, a writable `/opt/inventory` and `shared/storage` exist.
2. **Extract.** Unpacks the release into `releases/<timestamp>`, links `storage` to the shared storage, and closes `bootstrap/cache` to everyone but `deploy` and `www-data`.
3. **Guard the image originals.** Resolves the available-images disk with the live `.env` (`php artisan storage:image-path available --json`). If it resolves to `public`, the originals would be web-reachable: the release is removed and the deploy stops, with the previous release still serving.
4. **Go live.** Points `current` at the new release.
5. **Configure.** Links the shared `.env`. Generates `APP_KEY` if it is missing, and the Passport signing keys (`shared/storage/oauth-*.key`) if they are missing. The keys are made once and kept, because new keys would invalidate every issued token.
6. **Migrate.** `php artisan migrate --force`, then `php artisan permissions:sync`, which makes the roles and permissions in the database match `App\Enums\Role` and `App\Enums\Permission`.
7. **Cache.** `php artisan optimize` writes the config, route, event and view caches, so PHP-FPM only reads `bootstrap/cache`.
8. **Restart the queue.** `php artisan queue:restart`; systemd starts a fresh worker on the new code.
9. **Prune.** Keeps the 5 newest releases.
10. **Smoke check.** Asks the server itself, over HTTPS under the site's name, for `/` (must redirect to `/admin`) and `/admin/login` (must answer 200). Three tries; a failure fails the workflow.

### The First Deploy

When `shared/.env` does not exist, `deploy.sh` creates it from the release's `.env.example` and sets:

- `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://inventory.metanull.eu`;
- the MySQL database, user and password from `/home/deploy/.inventory-db-credentials`, which `provision.sh` writes;
- `CACHE_STORE`, `SESSION_DRIVER` and `QUEUE_CONNECTION` to `redis`, with `REDIS_DB=2` and `REDIS_CACHE_DB=3`. Another Laravel application on the same server uses Valkey databases 0 and 1.

Review that file before the site goes live. Mail settings, in particular, stay at the `.env.example` values (`MAIL_MAILER=log`) until set by hand.

## Changing the Configuration

`shared/.env` is edited by hand, as `deploy`. The configuration is cached, so a change takes effect at the next deploy, or at once after:

```bash
cd /opt/inventory/current
php artisan optimize
php artisan queue:restart
```

[Configuration]({{ '/deployment/configuration' | relative_url }}) lists the variables.

## Permissions

Two users share the server's files:

- `deploy` runs the command-line tools: the deploy itself, `images:backfill-originals`, the legacy image sync and the import-tool `ship`.
- `www-data` runs PHP-FPM and the queue worker: uploads, `/pub` and `/doc`.

### Secrets

| Path | Owner | Mode | Why |
|---|---|---|---|
| `/opt/inventory/shared/.env` | `deploy:www-data` | `640` | Holds the database password and the app key. Applied on every deploy, so a `.env` copied or restored by hand is closed again at the next one. |
| `bootstrap/cache/` of each release | `deploy:www-data` | `2770` | `php artisan optimize` writes `config.php` there with every value of the `.env`. Closing the directory keeps a later `optimize` or `config:cache` run by hand closed too, and setgid keeps the files in `www-data`. |
| `shared/storage/oauth-private.key`, `oauth-public.key` | `deploy:www-data` | `640` | The Passport signing keys, read by PHP-FPM through the group. |

A backup of the `.env` made with `cp` is readable by everyone: `chmod 640` it.

The deploy fails, before the new release goes live, if `deploy` can't give the `.env` or `bootstrap/cache` to `www-data`. That happens when `deploy` isn't in the `www-data` group, which `provision.sh` sets up, or when the `.env` isn't owned by `deploy`.

### Image Storage

| Directory (under `/opt/inventory/shared/storage/app`) | Owner | Mode | Why |
|---|---|---|---|
| `private/image-originals/` and `images/` | `deploy:www-data` | `2770` | The pristine originals. Group read/write, nothing for others, and setgid keeps new files in `www-data`. |
| `public/pictures/` | `deploy:www-data` | `2775` | The burned renditions (copyright drawn in) that `www-data` writes and `/pub` serves. |

The app chmods every original it writes to `0660`. It can't fix a directory that the process umask narrowed when creating it, which is why `provision.sh` creates the directories up front. To apply the modes again, as `deploy`, who owns the tree:

```bash
cd /opt/inventory/shared/storage/app
mkdir -p private/image-originals/images public/pictures
chgrp -R www-data private/image-originals public/pictures
find private/image-originals -type d -exec chmod 2770 {} +
find private/image-originals -type f -exec chmod 0660 {} +
chmod 2775 public/pictures
```

If a `find` line reports `Operation not permitted`, the file was created by `www-data`, and only its owner or root can change its mode. Run that line as root.

## Rolling Back

Each deploy leaves the previous releases in `/opt/inventory/releases`. To serve an earlier one, as `deploy`:

```bash
ls -1t /opt/inventory/releases
ln -sfn /opt/inventory/releases/<timestamp> /opt/inventory/current
cd /opt/inventory/current
php artisan optimize
php artisan queue:restart
```

Swapping the symlink does not undo migrations: if the newer release changed the schema, the older code runs against the newer schema. The usual way back is a fix merged to `main`, which deploys like any other change.

## Provisioning a New Server

`scripts/provision.sh` installs and configures everything, as root, and is safe to re-run. It needs two variables, set in `scripts/infra.local` (never committed) or in the environment:

| Variable | Meaning |
|---|---|
| `INVENTORY_DOMAIN` | The site's host name, such as `inventory.metanull.eu` |
| `INVENTORY_ADMIN_EMAIL` | The address Let's Encrypt registers the certificate under |

```bash
sudo bash scripts/provision.sh 'ssh-ed25519 AAAA... deploy-key'
```

The optional argument is the public key added to `deploy`'s `authorized_keys`. Then put the server name, `deploy` and the matching private key into the `inventory.metanull.eu` environment secrets, and merge to `main`.

## Monitoring

| What | Where |
|---|---|
| Application log | `/opt/inventory/shared/storage/logs/laravel.log` |
| Queue worker | `/opt/inventory/shared/storage/logs/queue-worker.log`, `systemctl status inventory-queue` |
| Nginx | `/var/log/nginx/` |
| Health | `https://inventory.metanull.eu/up` answers 200 when the application boots |
| Backups | `/opt/inventory/backups/inventory-<date>.sql.gz`, written at 3:30 daily, kept 14 days |

---

## Next Steps

- [Server Configuration]({{ '/deployment/server-configuration' | relative_url }}): the services on the VPS
- [Configuration]({{ '/deployment/configuration' | relative_url }}): environment variables
- [Testing & Troubleshooting]({{ '/deployment/testing-troubleshooting' | relative_url }}): when a deploy fails
- [Release and Propagation]({{ '/deployment/release-and-propagation' | relative_url }}): what happens after the application, up to the public websites
