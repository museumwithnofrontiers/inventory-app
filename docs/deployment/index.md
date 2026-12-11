---
layout: default
title: Deployment Guide
nav_order: 60
has_children: true
permalink: /deployment/
---

# Deployment Guide

{: .no_toc }

This section covers local setup, configuration and the production deployment of the inventory application. Use it as operational reference after reading the [Collaborator Guide]({{ '/collaborators/' | relative_url }}).

## Table of Contents

{: .no_toc .text-delta }

1. TOC
   {:toc}

---

## Overview

The application is Laravel 13 with a Filament 5 back-office, on PHP 8.5. It runs in three places:

- **Development**: the Docker Compose stack in `compose.yml` (MySQL 8.4, Valkey, Mailpit, PHP-FPM, Nginx and a queue worker). Nothing but Docker is installed on the workstation.
- **The VPS (OVH)**: `inventory.metanull.eu`, an Ubuntu server with Nginx, PHP 8.5-FPM, MySQL and Valkey. Every merge to `main` deploys there automatically.
- **Tests**: SQLite `:memory:`, forced by `phpunit.xml`, locally and in CI.

The legacy MWNF system runs on mwnf-server (`virtual-office.museumwnf.org`), the production server of the legacy back-office and databases. The importer reads its data, and the panel links records to their legacy back-office pages. This application is not deployed there.

## Quick Start (Development)

```bash
git clone https://github.com/museumwithnofrontiers/inventory-app.git
cd inventory-app
docker compose up -d
```

The first start builds the image, installs the Composer dependencies, runs the migrations and starts the services. The back-office is at `http://localhost:8010/admin`. [Development Setup]({{ '/deployment/development-setup' | relative_url }}) has the details.

## Architecture Overview

```
                 ┌──────────────────────────┐
 browser ──────► │ Nginx (TLS, static files)│
                 └────────────┬─────────────┘
                              │ FastCGI
                 ┌────────────▼─────────────┐      ┌──────────────┐
                 │ PHP-FPM: Laravel         │◄────►│ MySQL        │
                 │  /admin  Filament panel  │      └──────────────┘
                 │  /pub    public pictures │      ┌──────────────┐
                 │  /doc    public PDFs     │◄────►│ Valkey       │
                 │  /api    REST (off)      │      │ cache,       │
                 └──────────────────────────┘      │ sessions,    │
                 ┌──────────────────────────┐      │ queue        │
                 │ queue worker (systemd)   │◄────►│              │
                 └──────────────────────────┘      └──────────────┘
```

The Filament panel at `/admin` is the application's only user interface; `/` redirects to it.

## Security

- The REST API answers 404 on every `/api` route unless `API_ENABLED=true`. When it is on, clients authenticate with OAuth 2.1 (Laravel Passport).
- Four roles, defined in code (`app/Enums/Role.php`), with permissions from Spatie Permission. A user holds one role or none.
- HTTPS, CSRF protection, a Content Security Policy on every page, and HSTS, `X-Frame-Options` and `X-Content-Type-Options` headers from Nginx.
- Account changes and console commands that touch accounts are written to the audit log.

---

## Next Steps

- [Development Setup]({{ '/deployment/development-setup' | relative_url }}): set up the local environment
- [Production Deployment]({{ '/deployment/production-deployment' | relative_url }}): how a merge reaches the VPS, and how the server is laid out
- [Server Configuration]({{ '/deployment/server-configuration' | relative_url }}): Nginx, PHP-FPM, MySQL, Valkey and the queue worker on the VPS
- [Configuration]({{ '/deployment/configuration' | relative_url }}): environment variables
- [Trusted Proxy Configuration]({{ '/deployment/trusted-proxies' | relative_url }}): running behind a reverse proxy
- [CORS Configuration]({{ '/deployment/cors-configuration' | relative_url }}): cross-origin access to the API
- [Command Line User Management]({{ '/deployment/command-line-user-management' | relative_url }}): manage users from the command line
- [Testing & Troubleshooting]({{ '/deployment/testing-troubleshooting' | relative_url }}): running the tests, and common problems
- [Release and Propagation]({{ '/deployment/release-and-propagation' | relative_url }}): how a change travels from this repository to the public websites
- [Data Export and Propagation]({{ '/deployment/data-export-and-propagation' | relative_url }}): the data packages exported on the server, released through a pull request and propagated to the websites, as workflows
- [New Website Recipe]({{ '/deployment/new-website' | relative_url }}): ordered procedure for creating and publishing a new gallery or exhibition website
- [New Exhibition Site from Inventory Data]({{ '/deployment/new-collection-site' | relative_url }}): role-based guide for an exhibition built from panel-made records only
