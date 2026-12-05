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

## Global and curatorial, never one site's rules

The Inventory is global and curatorial. It holds no configuration or business rule that matters to only one website or one family of websites.

- When a value or setting matters to one site or one family only, it goes in that site: its instance file, its own configuration, texts or assets. It never gets a column, a flag or a model in the Inventory, even if that means the panel can't edit it.
- Only a concern that most sites share is a candidate for the Inventory. Even then, use the structures that already exist before adding one: the collection tree, translation fields, tags and tag categories, contributors, collection partners, item links and picture children.
- "Featured" items or partners are a random pick made by the site, not an Inventory flag.
- A timeline belongs to a collection: a gallery's collection or the collection above it. The site config names which collections' timelines it shows. No site-specific timeline flag.
- Special products, such as the Galleries hub (a front page for the galleries) and the global Search, never drive a model or panel change. What they need on their own goes in their site config, with Inventory ids where needed.

## Structure is a tree of collections

Every legacy site's structure, whether themes, sub-themes, countries, regions, locations or itineraries, is reproduced as a tree of collections and child collections. Items sit in collections and are ordered there. No site family gets its own placement table or a record type of its own for its structure.

## Pictures

Every object, monument and detail carries its main picture directly, often legacy picture "1". Every picture, the main one included, is also a child Item of type `picture`, with its own caption and order. A book's covers belong to the book.

## Import: put legacy data where it fits

- The importer places each legacy value where it best fits in the model. A field never stores unrelated data, because that degrades the Inventory.
- `extra` is for rare data only (see [ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }})).
- Data that is not rare, and has no proper field or model, triggers an assessment: should the whole Inventory gain that field or model? If it should, the importer and the exporters are reviewed to use it.

## Never invent data

The importer and the exporters copy what exists; they never make up content. A text missing in a language is not filled in from another language: the website falls back at runtime, for the whole record.

## Interface labels

Legacy interface labels are imported where they existed. A global label goes to viewer-i18n, a site-specific one to the site's own translations. A site offers its interface only in the languages its legacy site offered; no translation is invented.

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

The data packages keep shipping it, because it makes comparison with legacy easier. No logic may read it: no exporter, viewer or site chooses, orders, filters or names anything from a legacy key. Old website addresses are kept as a frozen redirect list in each site, not rebuilt from legacy keys.

## The goal is the Inventory alone

The target is websites that run on the Inventory alone. "Keep the legacy behaviour for now" is not a valid option for a site's design.

`comics-library` and `pilot-stations-of-the-levant` are test instances, not MWNF products, and have no legacy site. Leave them out of legacy comparisons and readiness work. `comics-library` is always left out, of the global Search too, and its pictures never go online.

## The back-office is Filament

The back-office is the Filament panel at `/admin`. It is the application's only user interface, and `/` redirects to it. The management API is for programmatic access; it is switched off unless the deployment enables it. See [ADR 003]({{ '/adr/003-filament-only-admin' | relative_url }}) for the reasons.
