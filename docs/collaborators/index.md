---
layout: default
title: Collaborator Guide
nav_order: 3
has_children: true
permalink: /collaborators/
---

# Collaborator Guide

This section orients developers and technical collaborators in the codebase. The business concepts (items, partners, collections, translations, legacy keys) are explained in [Understanding the Inventory]({{ '/understanding/' | relative_url }}); read [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) and [Core Model]({{ '/understanding/core-model' | relative_url }}) first, because code and tests use their terms.

## Pages by task

- [Codebase Map](codebase-map): where each part of the repository lives.
- [Filament Back-Office](filament-admin): `/admin` work, authorization and authentication.
- [Importer Orientation](importer): legacy data import.
- [APIs and Documentation](apis-and-docs): the management API, the MCP server, the OpenAPI document and this site.
- [Development Workflow](development-workflow): the Docker environment and the checks.
- [Data Packages MCP](data-packages-mcp): assessing what the published data packages contain, and how versions differ.

## The system in brief

- The Filament 5 panel at `/admin` is the application's only UI, and `/` redirects to it. Back-office work, including sign-in, registration and account pages, belongs there.
- The policies in `app/Policies/` are the only authorization mechanism, on the panel, the management API and the MCP server alike.
- The management API is an authenticated REST API, switched off unless `API_ENABLED` is set. The inventory MCP server gives AI assistants read-only access.
- The importer under `scripts/importer/` fills the inventory from the legacy databases.
- The exporters under `scripts/exporters/` write one static data package per public website, published as `@museumwnf/*-data` on npm. The websites install their package at build time and never call the inventory.
