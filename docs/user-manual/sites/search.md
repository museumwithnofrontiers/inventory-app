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

- **Every object, monument and detail that some site shows.** An item no site shows is left out, and so is the Comics Library, a test that is no MWNF product. A detail without a page of its own opens its monument's page.
- A search result opens the item's page on the site that shows it, and the exhibition page of each Discover Islamic Art or Discover Baroque Art mini-site that shows it. Sharing History's exhibitions are not linked yet.

So there is nothing to place for the search: an item is searchable when it is on a site.

Sharing History's items that legacy used only to illustrate its Historical Background and timeline pages (legacy's "HB/HCR only" items) are searched too, also from Sharing History's own Database page once it uses the global search, although legacy's database search left them out (the user's decision of 2026-12-06).

## What is searched

Per language:

- the name the item's own site gives it, and its other names: its names in every context, the **Alternate name**, the **Name in the original language**;
- the descriptions of every context and the **Short description**;
- the type, holder and owner, dates (and the artist's period of activity), dynasty, history, keywords and materials lines;
- the lines a visitor can search one by one, as on the legacy Database search: **Location** (with the region), **Provenance**, **Place of production**, **Artist** (with the workshop, architects and scribe) and **Patrons**;
- the **tags** of the categories keyword, material, type, artist, dynasty, subject and theme;
- the partner's and the country's names;
- the reference numbers (MWNF reference, holder's inventory number) and the UUID, which must be typed exactly. The legacy code is not searched: the package carries it for comparison only.

The item's first picture is shown in the result, not searched: its first picture, or, when it has none, the first image on its own **Images** tab. Bibliographies, credits, copyright lines, dimensions, the method fields, the obtention and the initial owner are not searched.

## The search form

The search site and the Database page of each site that uses the global search show the same form, legacy's Database search: up to three rows, each a text and the field it searches (**Keyword(s)**, every field; or **Name**, **Location**, **Provenance**, **Period / Dynasty**, **Patron**, **Artist**, **Material** or **Other**), joined by **AND** or **OR**, then the filters below. A result shows the item's name as written, with its italics, its dates, partner and country, and a link to each site that shows it. On the search site a result also shows its type and first picture.

## Filters

On the search site, a visitor can also narrow a search to one **Type** (object, monument, detail) and one **Site** (the sites at least one result opens in). A site that links to the search can start it on its own items; the visitor widens it there.

A visitor can narrow a search by the item's **Country**, **Partner**, **Dynasty** (the Dynasty records linked to the item, not the dynasty line), its **tags** of any category, and a range of years. The names shown are those of the records in the panel, in the visitor's language when they have one. A tag is offered in the language it was written in; a category with no tag in the visitor's language offers the English ones. The **material** tags are the Thematic galleries vocabulary; the materials line of every record is searched by the **Material / Technique** field.

## Spellings from the glossary

Every spelling of a glossary term finds the term's other spellings, in every language: searching "Abbasiler" also finds "Abbasid". To add a spelling, add it to the glossary term's **Spellings**; it reaches the search with the next release.

## Things to know

- **Drafts are left out.** A draft item or a draft translation is not searched.
- **The search changes last.** A change reaches the search only after the team has published the packages and reloaded the search index from them ([From the panel to the website]({{ '/user-manual/master/publishing-cycle' | relative_url }})).

## Settings outside the panel

The instance file (`search.json`) lists in `excluded_sites` the sites the search leaves out (today the Comics Library). The search engine's settings (ranking, synonyms, filters) are in the search service's own code (`scripts/search/`), and the site's labels in its website repository. The development team changes them on request.
