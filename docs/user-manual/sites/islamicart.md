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

For the tasks every site shares (replace a picture, edit a partner, hide something…), see [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Add an object or a monument to the site

The site shows every object and monument of its projects, so there is nothing to place.

1. Open the item, select **Edit**, and set its **Project** to *Discover Islamic Art* (or *Explore Islamic Art Collections*). Save.
2. Check that it has a translation in the *Discover Islamic Art* context, and pictures.
3. Make sure neither the item nor its translation is a **Draft**.

### Change an item's text

1. On the item's **Content** tab, in **Translations**, take the row in your language and the **Discover Islamic Art** context, then **Edit translation**.
2. Correct the texts (**Basic Text**, **Object Details**, **Artist**…), then **Save changes**.

The short description on the sheet is a second translation, in the **Explore Islamic Art Collections** context: edit that row to change it.

### Add an object to an exhibition page (a mini-site)

1. **Browse collection tree** → **Discover Islamic Art** → **Virtual Exhibitions** → the exhibition → the theme or page.
2. On its **Items** tab, select **Attach**, pick the object, set its **Display order**, and choose the **Picture shown**: which of the object's pictures the page shows.
3. Select **View appearance** on the new row and write its caption ([below](#correct-a-caption-on-an-exhibition-page)).

### Correct a caption on an exhibition page

1. On the theme's **Items** tab, select **View appearance** on the object's row.
2. In **Translations**, **Edit** the language.
3. Correct the **Caption of the item** lines (**Name**, **Date**, **Dynasty**, **Location**, **Museum**), or the **Title** and **Description**, then save.

The caption belongs to the placement: correcting the object's own translation doesn't change it.

### Edit a dynasty page

1. **Shared Data → Dynasties**, search for the dynasty and open it.
2. **Translations** tab: **Edit** the language (name, dates as written, area, history), or **New dynasty translation** to add one.
3. **Items** tab: **Attach** or **Detach** the items the dynasty page lists.

### Make a word open the glossary

1. **Shared Data → Glossaries**, open the term (or create it, with its **Translations**: the definition per language).
2. On its **Spellings** tab, select **New glossary spelling** and enter the form of the word as the texts write it, in the right language.

The inventory finds the word in the texts by itself, in the background. To stop a wrong match, delete or correct the spelling.

### Hide an exhibition

Open the exhibition collection, **Edit**, **Publishing**, turn **Draft** on, **Save changes**. Its themes and pages are hidden with it.

## What makes up the site

- **The items**: every object and monument of the two Discover Islamic Art projects, *Discover Islamic Art* and *Explore Islamic Art Collections*. Adding an object to the site means giving it one of these projects; there is no collection to place it in.
- **The collections**: every collection in those projects' context, under **Discover Islamic Art** in the collection tree:
  - **Virtual Exhibitions** (purpose *Exhibitions root*): each exhibition is a collection of type **Exhibition**, its themes and pages are child collections of type **Theme**;
  - **Artistic Introduction** (purpose *Artistic introduction root*): a collection with its chapters as **Theme** children.
- **The partners**: the partners taking part in the projects, with a level and **Visible** on ([Participations]({{ '/user-manual/master/partners' | relative_url }}#participations-whether-a-site-lists-the-partner)).
- **The dynasty browser**: every **Dynasty**, with its translations and its linked items.
- **The glossary**: the terms whose spellings appear in the site's texts ([Glossary]({{ '/user-manual/master/reference-data' | relative_url }}#glossary)).

## Mini-sites

A mini-site is one virtual exhibition published as a site of its own. It is built from **one exhibition collection** (named in its instance file) and everything under it: its themes, the items they place, and the curators the instance file names.

The main site keeps only the mini-site's exhibition and theme titles, and its placements for "on display in": the exhibition's pages are on the mini-site. So to edit the *Water* exhibition, open the *Water* exhibition collection under **Virtual Exhibitions** and work on its themes and placements.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The item sheet | The item's translation in the *Discover Islamic Art* context; the *Explore Islamic Art Collections* text gives the short description ([Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text)). |
| The travel book on a sheet | The first Islamic Art in the Mediterranean publication of the item's country. It is chosen by a rule, not linked by hand. |
| An exhibition's or a theme's texts | The collection's **Translations**: **Title**, **Subtitle**, **Description**, **Introduction**, **Quote**; its **Contributors** as credits. |
| The objects of an exhibition page, in order | The theme's **Items** tab (placements). |
| The caption of an object on an exhibition page | The placement's texts: **Caption of the item** (**Name**, **Date**, **Dynasty**, **Location**, **Museum**), **Title** and **Description** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). |
| The picture shown on an exhibition page | The placement's **Picture shown**; alternatives at the same place are **variants**. |
| Dynasty pages | **Shared Data → Dynasties**. |

## Things to know

- **Hiding an exhibition.** Turning **Draft** on for an exhibition hides it and everything under it, for the exhibitions whose settings came with a mini-site.
- **Exhibition captions are the placement's.** Correct a caption on the placement, not on the item.
- **Drafts are left out.** Every object and monument of the projects is shown, except a draft one; a draft translation is left out ([Draft]({{ '/user-manual/master/items' | relative_url }}#draft)).

## Settings outside the panel

- In the mini-site's instance file (`scripts/exporters/instances/islamicart-<name>.json`): the exhibition collection, the partners credited as curators, the legacy address, and the legacy exhibition settings (portal picture, link, display order).
- The languages of the main site's language switcher are fixed in the exporter (Arabic, German, Greek, English, Spanish, French, Italian, Portuguese, Swedish, Turkish), each kept only if some item is translated in it. A mini-site offers the languages its exhibition has a title in.
- The labels, menus and pages of the sites are in their website repositories.

The development team changes them on request.
