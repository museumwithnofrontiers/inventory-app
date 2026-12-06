---
layout: default
title: Inventory Principles
parent: Understanding the Inventory
nav_order: 1
---

# Inventory Principles

MWNF Inventory holds the curatorial content of Museum With No Frontiers: one content base, in one model, for every MWNF website. Four parts handle that content, and each has its own job:

| Part | Its job |
|---|---|
| **The Inventory** | Holds the curatorial content, for every product. |
| **The importer** | A development tool that fits the legacy content into the Inventory. |
| **The exporters** | Each serves one product or one family of products with the data it needs. |
| **The websites** | Each defines its own needs and shows the data its package gives it. |

The [Core Model]({{ '/understanding/core-model' | relative_url }}) describes the records, and the [System Architecture]({{ '/understanding/system-architecture' | relative_url }}) shows how the parts connect.

## The Inventory holds curatorial content

The Inventory stores content:

- objects and monuments, their details and pictures;
- partners and contributors;
- collections: projects, exhibitions, galleries, themes, trails, itineraries, regions and locations;
- translations, glossary entries, timelines, item links, links, tags, images, documents and publications.

It does not store what belongs to an application: website layout and navigation, a site's own settings or business rules, server configuration or temporary operational data.

### Global, not one site's

The Inventory serves every MWNF product, so it holds only what is true whatever the website. A value, setting or rule that matters to one site or to one family of sites belongs to that site: its instance file under `scripts/exporters/instances/` or its own repository ([ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }}), rule 4). This applies even when the panel then can't edit it.

A concern that most sites share can become part of the model. The structures the model already has come first: the collection tree, translation fields, tags, contributors, partners in a collection, item links and picture items. A new column or model comes only when none of them fits.

### One record, many places

An object can belong to a project collection and also appear in a gallery, an itinerary, an Explore theme or a related-content list. The Inventory keeps one Item and connects it to those places through Collections, placements, Item Links, Tags and parent-child relationships. This removes duplication and keeps the editorial structure.

Every structure of the legacy websites, whether themes, sub-themes, countries, regions, locations, trails or itineraries, is a tree of Collections, with Items placed in them in order.

### Text depends on language and context

The same content can have different texts for different languages and editorial uses. Language answers "which language is this?". Context answers "for which use is this text written?": the default context, a project's context, Explore, Travels or a gallery's context.

A link between two records (an Item Link) has a context too: the editorial use it was made for. A site's related items are the links made in its own projects' contexts, in the default context, or with no context. A link another family made, such as Explore's records of one monument or a thematic gallery's related items, is not another site's related item. Exporters apply this rule through `scripts/exporters/shared/link-context.mjs` (`ownLinkContext`).

### What a picture is

A picture's type is a global **Picture type** tag (tag category `image-type`, for example `plan`) on the picture item; a picture with no such tag is a photo. Exporters and sites read the tag, never the legacy key, to tell a plan from a photo. Legacy listed a record's photos first, then its plans, each by number.

### Ready or not

A record that is not ready for any website is a draft. No exporter publishes a draft Item, a draft Item text, or a draft Collection and what is under it. Each website decides what else it shows.

### Legacy identity stays visible

An imported record keeps a `backward_compatibility` value naming the source database, table and key values. It is the bridge between the Inventory and the legacy systems during validation, and the panel turns it into links to the legacy pages. The data packages carry it too, so a package can be compared with legacy. No exporter, viewer or website chooses, orders, filters or names anything by it.

## The importer is a development tool

The importer exists while the system is in development, to fit the legacy content into the Inventory model ([Legacy Import]({{ '/understanding/legacy-import' | relative_url }})). It serves the model; the model is not shaped after it or after legacy.

- Each legacy value goes where it fits best in the model. A field never holds data that doesn't belong to it, because that degrades the content.
- Text is kept as written: no legacy field is merged into another, and nothing is reworded on the way in.
- `extra` keeps only true one-offs ([ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }}), rule 5). Legacy data that is not rare and has no home in the model is a question for the whole Inventory: does it need a new field or model? If so, the importer and the exporters are reviewed to use it.
- Records are imported as legacy shows them; a hidden legacy record becomes a draft.

When you validate the import, check whether the content is right in the Inventory model, not whether the legacy tables were copied one by one.

## The exporters serve products

An exporter feeds one product, or one family of products, with the data that product needs, as a data package published on npm. One site's own settings come from its instance file.

- An exporter shapes the content for its product. It may reorganize, group, denormalize and resolve relations, and pick the context a text is read from. A package is not a copy of the model.
- It reads the Inventory model only: no legacy key, no legacy setting. The [collection site exporter](https://github.com/museumwithnofrontiers/inventory-app/blob/main/scripts/exporters/collection-site/README.md) works this way.
- It never invents content. It ships the texts that exist as they are: it doesn't fill a missing text from another language or another record.
- It leaves drafts out.

## The websites define their own needs

A website knows neither the Inventory's structure and rules nor legacy's. It defines what it needs, and its own logic where it needs some, and gets its data from its data package only. It never reads the Inventory, its API or a legacy database.

- **Its own settings** live in its own repository or its instance file.
- **A missing translation** falls back at runtime, and the whole record falls back together, so that one page never mixes two languages within a record.
- **Interface labels** are imported from legacy where legacy had them: in viewer-i18n when every site uses them, in the site's own translations otherwise. A site offers its interface in the languages its legacy site offered, and no translation is invented.
- **Old legacy addresses** are redirected from a fixed list kept in the site.
- **Special products**, such as the Galleries hub (the front page of the galleries) and the global search, keep their own logic in their own code and configuration. They do not drive changes to the model or the panel.

The goal is websites that run on the Inventory alone. Keeping a legacy behaviour "for now" is not a design option.

## The back-office is Filament

The back-office is the Filament panel at `/admin`. It is the application's only user interface, and `/` redirects to it. The management API is for programmatic access; it is switched off unless the deployment enables it. See [ADR 003]({{ '/adr/003-filament-only-admin' | relative_url }}) for the reasons.
