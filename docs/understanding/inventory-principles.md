---
layout: default
title: Inventory Principles
parent: Understanding the Inventory
nav_order: 1
---

# Inventory Principles

MWNF Inventory is one content base for several MWNF websites that each had their own legacy database. It keeps museum content in a stable model that every MWNF application uses, instead of reproducing each legacy application.

## Content, not application concerns

The Inventory stores content:

- objects and monuments, their details and pictures;
- partners and contributors;
- collections: projects, exhibitions, galleries, themes, trails, itineraries, regions and locations;
- translations, glossary entries, timelines, item links, links, tags, images, documents and publications.

It does not store what belongs to an application: website layout and navigation, a site's own settings, server configuration or temporary operational data. A site's settings live in its instance file under `scripts/exporters/instances/`.

## One content base, many applications

The same record serves the back-office, the management API, the MCP server and the public websites. Each website is built from a data package that its exporter produces from the Inventory.

When you validate the import, check whether the content is right in the Inventory model, not whether the legacy tables were copied one by one.

## One record, many places

An object can belong to a project collection and also appear in a gallery, an itinerary, an Explore theme or a related-content list. The Inventory keeps one Item and connects it to those places through Collections, placements, Item Links, Tags and parent-child relationships. This removes duplication and keeps the editorial structure.

## Text depends on language and context

The same content can have different texts for different languages and editorial uses. Language answers "which language is this?". Context answers "for which use is this text written?": the default context, a project's context, Explore, Travels or a gallery's context.

## Ready or not

A record that is not ready for any website is a draft. No exporter publishes a draft Item, a draft Item text, or a draft Collection and what is under it. Each website decides what else it shows.

## Legacy identity stays visible

An imported record keeps a `backward_compatibility` value naming the source database, table and key values. It is the bridge between the Inventory and the legacy systems during validation, and the panel turns it into links to the legacy pages.

## The back-office is Filament

The back-office is the Filament panel at `/admin`. It is the application's only user interface, and `/` redirects to it. The management API is for programmatic access; it is switched off unless the deployment enables it. See [ADR 003]({{ '/adr/003-filament-only-admin' | relative_url }}) for the reasons.
