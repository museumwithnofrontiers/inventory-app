---
layout: default
title: Global search
parent: Site families
grand_parent: User Manual
nav_order: 10
---

# Global search
{: .no_toc }

The global search site searches the items of every MWNF website at once. It is built by the **search** exporter, and its index is loaded into the search engine from the published package.

1. TOC
{:toc}

## Common tasks

There is nothing to maintain for the search itself.

### Make an item findable

Put the item on a site, as that site's family page says (for a gallery: place it in the gallery's collection; for Discover Islamic Art: give it the site's project). Make sure neither the item nor its translation is a **Draft**. The search takes it with the next release.

### Correct what a result says

A result shows the item's texts. Correct them in the item's translation:

1. Open the item. On its **Content** tab, in **Translations**, take the row in your language and the context of the item's **Project**.
2. Select **Edit translation**, correct the text (**Basic Text** for the name and description, **Object Details** for the other lines), in Markdown, not HTML.
3. Select **Save changes**.

### Remove an item from the search

- From every site and the search: open the item, **Edit**, turn **Draft** on, **Save changes**.
- One language only: turn **Draft** on in that translation.
- An item that no site shows is left out of the search too: detaching it from the collections that put it on a site also removes it ([Hide something from the sites]({{ '/user-manual/master/everyday-tasks' | relative_url }}#hide-something-from-the-sites)).

## What it contains

- **Every object, monument and detail that some site shows.** An item no site shows is left out. A detail without a page of its own opens its monument's page.
- A search result opens the item's page on the site that shows it.

So there is nothing to place for the search: an item is searchable when it is on a site.

## What is searched

Per language:

- the name the item's own site gives it, and its other names: its names in every context, the **Alternate name**, the **Name in the original language**;
- the descriptions of every context and the **Short description**;
- the type, holder and owner, dates (and the artist's period of activity), location (and place of production, provenance and region), dynasty, artist (and workshop, patrons, architects, scribe), history, keywords and materials lines;
- the **tags** of the categories keyword, material, type, artist, dynasty, subject and theme;
- the partner's and the country's names;
- the reference numbers (MWNF reference, holder's inventory number) and the UUID, which must be typed exactly. The legacy code is not searched: the package carries it for comparison only.

The item's first picture is shown in the result, not searched: its first picture, or, when it has none, the first image on its own **Images** tab. Bibliographies, credits, copyright lines, dimensions, the method fields, the obtention and the initial owner are not searched.

## Things to know

- **Drafts are left out.** A draft item or a draft translation is not searched.
- **The search changes last.** A change reaches the search only after the team has published the packages and reloaded the search index from them ([From the panel to the website]({{ '/user-manual/master/publishing-cycle' | relative_url }})).

## Settings outside the panel

The instance file (`search.json`) has no settings. The search engine's settings (ranking, synonyms, filters) are in the search service's own code (`scripts/search/`), and the site's labels in its website repository. The development team changes them on request.
