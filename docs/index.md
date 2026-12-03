---
layout: default
title: Home
nav_order: 1
---

[![github](https://img.shields.io/badge/Source-github-151013.svg?logo=github&logoColor=white&labelColor=555555)](https://github.com/museumwithnofrontiers/inventory-app)
[![LICENSE](https://img.shields.io/badge/license-MIT-428f7e.svg?logo=open%20source%20initiative&logoColor=white&labelColor=555555)](https://github.com/museumwithnofrontiers/inventory-app/blob/main/LICENSE)
[![Continuous Integration](https://github.com/museumwithnofrontiers/inventory-app/actions/workflows/continuous-integration.yml/badge.svg)](https://github.com/museumwithnofrontiers/inventory-app/actions/workflows/continuous-integration.yml)
[![Build](https://github.com/museumwithnofrontiers/inventory-app/actions/workflows/build.yml/badge.svg)](https://github.com/museumwithnofrontiers/inventory-app/actions/workflows/build.yml)
[![Documentation](https://github.com/museumwithnofrontiers/inventory-app/actions/workflows/continuous-deployment_github-pages.yml/badge.svg)](https://museumwithnofrontiers.github.io/inventory-app)

# MWNF Inventory Documentation

MWNF Inventory is the single content store of Museum With No Frontiers. It holds the content imported from the legacy databases, organised in one rationalized model, and is maintained through a Filament back-office. The public websites are built from data packages exported from it.

## Start here

| Audience | Start with | Purpose |
|---|---|---|
| Customers, content owners and validators | [Understanding the Inventory]({{ '/understanding/' | relative_url }}) | What the model means and how legacy content lands in it. |
| Editors of the websites | [User Manual]({{ '/user-manual/' | relative_url }}) | Maintaining the content of every site in the `/admin` panel. |
| Collaborators and developers | [Collaborator Guide]({{ '/collaborators/' | relative_url }}) | Where the code lives and how the main parts fit together. |
| API consumers | [Management API Reference]({{ '/api/' | relative_url }}) | The authenticated management API: Swagger UI and the OpenAPI document. |
| AI assistant users | [Inventory MCP Server]({{ '/mcp' | relative_url }}) | Browsing the inventory, read-only, from an AI assistant. |
| Data model reviewers | [Database Models]({{ '/models/' | relative_url }}) | Model, field and relationship reference. |

## What this system does

- It stores reusable MWNF content only: objects, monuments, pictures, partners, collections, publications, images, documents, translations, glossary entries, timelines, links, tags, artists, dynasties and contributors.
- It keeps website configuration outside the Inventory model.
- Its only user interface is the `/admin` back-office, built with Filament; `/` redirects to it.
- It offers an authenticated management API, switched off unless enabled, and a read-only MCP server for AI assistants. Both act as the signed-in user, through the same policies as the panel.
- Exporters turn its content into the published `@museumwnf/*-data` npm packages. The public websites install those packages at build time and never call the inventory.

## Validating imported content

To compare legacy records with what the import produced, read in this order:

1. [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}): what belongs in the Inventory.
2. [Core Model]({{ '/understanding/core-model' | relative_url }}): how legacy ideas map to the new concepts.
3. [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}): the source-to-target flow.
4. [Validation Guide]({{ '/understanding/validation-guide' | relative_url }}): how to check imported records against their legacy source.

## Technical orientation

Collaborators start with the [Codebase Map]({{ '/collaborators/codebase-map' | relative_url }}), then follow the page that matches the task:

- [Filament Back-Office]({{ '/collaborators/filament-admin' | relative_url }}) for `/admin` work, and [Filament Admin Frontend]({{ '/frontend-filament/' | relative_url }}) for its relation manager and document upload conventions.
- [Importer Orientation]({{ '/collaborators/importer' | relative_url }}) for legacy data import work.
- [APIs and Documentation]({{ '/collaborators/apis-and-docs' | relative_url }}) for the management API, the OpenAPI document and this site.
- [Development Workflow]({{ '/collaborators/development-workflow' | relative_url }}) for the development environment and the checks.

## Reference material

- [Deployment Guide]({{ '/deployment/' | relative_url }}): setup, configuration, deployment and operations.
- [Development]({{ '/development/' | relative_url }}): contributing, testing, scripts, GitHub workflows, this site and the commit history.
- [Backend Guidelines]({{ '/guidelines/' | relative_url }}): coding conventions.
- [Architecture Decisions]({{ '/adr/' | relative_url }}): the decisions that shape the code, and why.

_Last updated: {{ site.time | date: "%B %d, %Y" }}_
