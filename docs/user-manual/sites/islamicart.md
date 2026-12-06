---
layout: default
title: Discover Islamic Art
parent: Site families
grand_parent: User Manual
nav_order: 3
---

# Discover Islamic Art
{: .no_toc }

*Discover Islamic Art* and its 19 mini-sites (*Water*, *The Mamluks*, *The Ottomans*, *Pilgrimage*, *Artistic Introduction*…) are built by the **islamicart** exporter.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner, hide an item…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Add an object or a monument to the site

The site shows every object and monument of its two projects, so there is nothing to place.

1. Open the item, select **Edit**, and set its **Project** to *Discover Islamic Art* (or *Explore Islamic Art Collections*). Select **Save changes**.
2. Check that it has a translation in its project's context, and pictures.
3. Make sure neither the item nor its translation is a **Draft**.

### Change an item's text

1. Open the item. On its **Content** tab, in **Translations**, take the row in your language and the context of the item's **Project**: *Discover Islamic Art* for most items, *Explore Islamic Art Collections* for the items of that project.
2. Select **Edit translation** at the end of the row.
3. Correct the texts (**Basic Text**, **Object Details**, **Artist**…), in Markdown, then **Save changes**.

The short description on the sheet is the row's **Short description**: the collapsible "View Short Description" text under the **Description**. A row with a **Short description** and no **Description** (most *Explore Islamic Art Collections* items) shows its short text as the Description, with no toggle, as the legacy site did. No other row of the item is read.

### Add an object to an exhibition page (a mini-site)

1. **Inventory → Browse collection tree** → **Discover Islamic Art** → **Virtual Exhibitions** → the exhibition → the theme or page.
2. On its **Items** tab, select **Attach**, pick the object, set its **Display order**, and choose the **Picture shown**: which of the object's pictures the page shows. Then **Attach**.
3. Select **View appearance** on the new row and write its caption ([below](#correct-a-caption-on-an-exhibition-page)).

### Correct a caption on an exhibition page

1. On the theme's **Items** tab, select **View appearance** on the object's row (scroll the table to the right).
2. In **Translations**, select **Edit** on the language's row, or **Add a language** and choose the **Language**.
3. Correct the **Caption of the item** lines (**Name**, **Date**, **Dynasty**, **Location**, **Museum**), or the **Title** and **Description**, then save.

The caption belongs to the placement: correcting the object's own translation doesn't change it.

### Change an exhibition's or a theme's texts

1. Open the exhibition or the theme, **Translations** tab.
2. Select **Edit translation** on the language's row.
3. Correct the **Title**, **Subtitle**, **Description**, **Introduction** or **Quote**, then **Save changes**.

The credits are on its **Contributors** tab.

### Edit a dynasty page

1. **Shared Data → Dynasties**, search for the dynasty and open it.
2. **Translations** tab: **Edit** the language (name, also known as and dates as written are one-line fields; area and history are Markdown text boxes), or **New dynasty translation** to add one.
3. **Items** tab: **Attach** or **Detach** the items the dynasty page lists.

### Make a word open the glossary

1. **Shared Data → Glossaries**, open the term (or create it, with its **Translations**: the definition per language).
2. On its **Spellings** tab, select **New glossary spelling** and enter the form of the word as the texts write it, in the right language.

The inventory finds the word in the texts by itself, in the background. To stop a wrong match, delete or correct the spelling.

### Hide an exhibition

Open the exhibition collection, **Edit**, **Publishing**, turn **Draft** on, **Save changes**. Its themes and pages are hidden with it, on the main site and on its mini-site.

## What makes up the site

- **The items**: every object and monument of the two Discover Islamic Art projects, *Discover Islamic Art* and *Explore Islamic Art Collections*. Adding an object to the site means giving it one of these projects; there is no collection to place it in.
- **The collections**: every collection under the two projects' root collections in the collection tree, **Discover Islamic Art** and **Explore Islamic Art Collections**, whatever its context. A new theme belongs to the site once it is placed under them:
  - **Virtual Exhibitions** (purpose *Exhibitions root*): each exhibition is a collection of type **Exhibition**, its themes and pages are child collections of type **Theme**;
  - **Artistic Introduction** (purpose *Artistic introduction root*): a collection with its chapters as **Theme** children.
- **The partners**: the partners taking part in the projects (participations of type **Project**), with a level and **Visible** on ([Participations]({{ '/user-manual/master/partners' | relative_url }}#participations-whether-a-site-lists-the-partner)). These came with the import and are read-only in the panel: ask the team to change one.
- **The dynasty browser**: every **Dynasty**, with its translations and its linked items.
- **The glossary**: the terms whose spellings appear in the site's texts ([Glossary]({{ '/user-manual/master/reference-data' | relative_url }}#glossary)).

## Mini-sites

A mini-site is one virtual exhibition published as a site of its own. It is built from **one exhibition collection** (named in its instance file) and everything under it: its themes, the items they place, and the partners the instance file credits as curators.

The main site keeps only the mini-site's exhibition and theme titles, and its placements for "on display in": the exhibition's pages are on the mini-site. So to edit the *Water* exhibition, open the *Water* exhibition collection under **Virtual Exhibitions** and work on its themes and placements.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The item sheet | The item's translation in its project's context, its **Short description** included; with no **Description**, the short text is shown as the Description ([Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text)). |
| The *Period / Dynasty* line on a sheet | The item's **Dynasty** text; where it is empty, the names of the item's linked **Dynasties** in the sheet's language. |
| The *Patrons* line on a monument's sheet | The item's **Patrons**; where it is empty, its **Original owner**. |
| The holding museum's link on an object's sheet | The item's **Partner**, unless the partner takes part as an *associated partner*: then the holder text has no link. |
| The related objects on a sheet, in order | The item's **Links**: monuments first, then objects, each by country, holding partner and name. Only links with no context, in the projects' context or in the default context are shown; a link made for another site (Explore, a thematic gallery) is not. |
| The pictures on a sheet, in order | The item's picture children: the photos by **Display order**, then the plans by **Display order**, as legacy listed them. The first photo is the item's main picture. A picture is a plan when it carries the **Picture type** tag *plan* (tag category `image-type`). |
| The travel book on a sheet (main site) | The first *Islamic Art in the Mediterranean* publication of the item's country. It is chosen by a rule, not linked by hand. |
| An exhibition's or a theme's texts | The collection's **Translations**: **Title**, **Subtitle**, **Description**, **Introduction**, **Quote**; its visible **Contributors** as credits. |
| The objects of an exhibition page, in order | The theme's **Items** tab (placements). |
| The caption of an object on an exhibition page | The placement's texts: **Caption of the item** (**Name**, **Date**, **Dynasty**, **Location**, **Museum**), **Title** and **Description** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). |
| The picture shown on an exhibition page | The placement's **Picture shown**; alternatives at the same place are **variants**. |
| Dynasty pages | **Shared Data → Dynasties**: name, also known as, area, history, dates as written, linked items (the page counts the linked objects and monuments). The dynasty lists run in the order the dynasties rose (**From (AD)**; one without it comes last). |
| "On display in" on a sheet, and the links to the exhibitions | The placements on the exhibitions' pages; each exhibition's address is its mini-site's instance file. |
| The timelines | The timelines of the site's collections: the 18 country timelines belong to the **Discover Islamic Art** root collection (the timeline's **Collection**). A timeline with no collection is not shown. |
| The timeline's events, in order | **Shared Data → Timelines**: each event's first year, then its order in the timeline. |
| Partners | The projects' participations with a level and **Visible** on. A partner's **Featured** flag and its **Contacts** tab (in their order) are what the site shows. A mini-site credits the partners its instance file names. A partner whose English name starts with "Further Associated" is listed last under its parent and shows no About tab. |

## Things to know

- **Hiding an exhibition.** Turning **Draft** on for any collection hides it and everything under it.
- **Exhibition captions are the placement's.** Correct a caption on the placement, not on the item.
- **Drafts are left out.** Every object and monument of the projects is shown, except a draft one; a draft translation is left out ([Draft]({{ '/user-manual/master/items' | relative_url }}#draft)).
- **Only the site's languages.** A text in a language the site doesn't offer (Hebrew, Czech, Croatian…) is not published.
- **The Database page is the global search.** It searches the MWNF database through the search service, on *Discover Islamic Art*'s records, with *Explore Islamic Art Collections* as an option. What it finds depends on the search package, not on this site's package.
- **Old addresses.** Once islamicart.museumwnf.org points at the new site, an old item sheet (`database_item.php?id=…`), partner page (`pm_partner.php?id=…`), search (`database_results.php?…`) or page opens its new page, from the site's own list (`src/legacyPaths.js`, regenerated by the development team from the data package).

## Settings outside the panel

- In the main site's instance file (`scripts/exporters/instances/islamicart.json`): the two projects and their root collections, the Thematic Galleries' root collections, the travel books' project, and the languages of the language switcher (Arabic, German, Greek, English, Spanish, French, Italian, Portuguese, Swedish, Turkish), each kept only if some item is translated in it.
- In the mini-site's instance file (`scripts/exporters/instances/islamicart-<name>.json`): the exhibition collection and the partners credited as curators. A mini-site offers the languages its exhibition has a title in.
- In the website repository: the labels, menus and pages, the home page's *Today's highlight* list (`src/home-items.json`, the items' ids, one shown per day of the year), the countries the timeline entrance always lists (France, as legacy did; `src/dataset.config.js`), and the list of old addresses (`src/legacyPaths.js`).

The development team changes them on request.
