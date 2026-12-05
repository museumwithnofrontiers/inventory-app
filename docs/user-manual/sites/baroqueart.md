---
layout: default
title: Discover Baroque Art
parent: Site families
grand_parent: User Manual
nav_order: 4
---

# Discover Baroque Art
{: .no_toc }

*Discover Baroque Art* and its 8 mini-sites (*Absolutism*, *Bourgeoisie*, *Devotion*, *Enlightenment*, *Ephemera*, *Languages of the Baroque*, *Reformation*, *Travelling and Exotism*) are built by the **baroqueart** exporter, from the *Discover Baroque Art* project. The site has no dynasty browser.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner, hide an item…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Add an object or a monument to the site

The site shows every object and monument of the *Discover Baroque Art* project, so there is nothing to place.

1. Open the item, select **Edit**, and set its **Project** to *Discover Baroque Art*. Select **Save changes**.
2. Check that it has a translation in the *Discover Baroque Art* context, and pictures.
3. Make sure neither the item nor its translation is a **Draft**.

### Change an item's text

1. Open the item. On its **Content** tab, in **Translations**, take the row in your language and the **Discover Baroque Art** context.
2. Select **Edit translation** at the end of the row.
3. Correct the texts (**Basic Text**, **Object Details**, **Artist**…), in Markdown, then **Save changes**.

### Add a special feature to a monument

A monument's special features are its **detail** items.

1. Open the monument. On its **Content** tab, in **Child items**, select **Create**.
2. Choose the type **Detail**, and the same partner, country and project as the monument. Select **Create**.
3. On the new detail's **Content** tab, in **Translations**, select **Create**: the **Language**, the *Discover Baroque Art* **Context**, the **Name** and the **Description**. Turn **Draft** off when it is ready, then **Create**.
4. Give it its picture: upload the image (**Available Images → Available Images → Upload image**), then on the detail's **Content** tab, in **Pictures**, **Create** a picture item, and on that picture's **Media** tab select **Attach image** ([Add or replace a picture]({{ '/user-manual/master/everyday-tasks' | relative_url }}#add-or-replace-a-picture-of-an-item)).

The site shows the detail inside the monument's sheet, never on its own.

### Add an object to an exhibition page (a mini-site)

1. **Inventory → Browse collection tree** → **Discover Baroque Art** → the exhibition → the theme.
2. On its **Items** tab, select **Attach**, pick the object, set its **Display order**, and choose the **Picture shown**. Then **Attach**.
3. Select **View appearance** on the new row and write its caption ([below](#correct-a-caption-on-an-exhibition-page)).

### Correct a caption on an exhibition page

1. On the theme's **Items** tab, select **View appearance** on the object's row (scroll the table to the right).
2. In **Translations**, select **Edit** on the language's row, or **Add a language** and choose the **Language**.
3. Correct the **Caption of the item** lines (**Name**, **Date**, **Dynasty**, **Location**, **Museum**, **Artist**, **Material**), or the **Title** and **Description**, then save.

The caption belongs to the placement: correcting the object's own translation doesn't change it.

### Show a detail view on an exhibition page

A detail view sits at the same place as the main view of an object: a detail of a monument, or a close-up picture of the object or the monument.

1. On the theme's **Items** tab, note the main view's **Display order** and **Variant**.
2. **Attach** the detail view's item with the **same Display order**, and set **Detail view of variant** to the main view's variant number.
3. **View appearance** on the new row: give it its **Title** and caption.

### Change an exhibition's or a theme's texts

1. Open the exhibition or the theme, **Translations** tab.
2. Select **Edit translation** on the language's row.
3. Correct the **Title**, **Subtitle**, **Description**, **Introduction** or **Quote**, then **Save changes**.

### Hide an exhibition

Open the exhibition collection, **Edit**, **Publishing**, turn **Draft** on, **Save changes**. Its themes are hidden with it, on the main site and on its mini-site.

## What makes up the site

- **The items**: every object and monument of the *Discover Baroque Art* project.
- **The collections**: the collections in that project's context, under **Discover Baroque Art** in the collection tree: the virtual exhibitions and their themes.
- **The partners**: the partners taking part in the project (participations of type **Project**, read-only in the panel), with a level and **Visible** on.
- **Mini-sites**: one exhibition collection each, named in the mini-site's instance file, with everything under it.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The item sheet | The item's translation in the *Discover Baroque Art* context ([Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text)). |
| The short text on the item sheet and in search | The translation's **Short description**. Until the next re-import, records imported before still hold theirs in a second translation in the *Explore Islamic Art Collections* context, used when **Short description** is empty. |
| A monument's special features | Its **detail** items, with their translations and pictures. |
| An exhibition's or a theme's texts | The collection's **Translations**; its visible **Contributors** as credits. |
| The objects of an exhibition page, in order | The theme's **Items** tab (placements). |
| The caption of an object on an exhibition page | The placement's **Caption of the item**, **Title** and **Description** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). |
| The picture shown, and detail views | The placement's **Picture shown**, **Variant** and **Detail view of variant**. |
| Related exhibition trails | The Travels trails the item is placed in ([Travels]({{ '/user-manual/sites/travels' | relative_url }})). |
| The Partners lists | The partners of level **Partner** with an English name, by English country name; a group of their own for those whose translation has a **Region**; the associated partners (a **Parent** partner set) under them. |
| The Province list of the Permanent Collection | Each item's **Province** in its English translation. |
| The citation's writers | The **Author** of the item's English translation. |
| An exhibition home page's curators | The partners named in the mini-site's instance file; each links to its partner page on the main site. |

## Things to know

- **Special features.** A monument's **detail** items are shown inside its sheet, never as items of their own. A detail without a **Parent item** is not shown: set it on the detail.
- **Exhibition captions** also print the **Artist** and the **Material** of the placement's **Caption of the item**.
- **Related exhibition trails.** An item sheet lists the Travels trails the item is an entry of.
- **Hiding an exhibition.** **Draft** on an exhibition hides it and everything under it.
- **Place lines** print the location, the province and the country's name, without ending periods.
- **"As Word" files** are named after the record's type and id and the page language (`object_<id>_en.doc`).
- **Placeholder titles.** A theme or page title such as "Theme 5", written by the importer where legacy had none, is not shown: give it a real title in its translation.
- **Drafts are left out.** Every object and monument of the project is shown, except a draft one; a draft translation is left out ([Draft]({{ '/user-manual/master/items' | relative_url }}#draft)).

## Settings outside the panel

The mini-sites' instance files (`scripts/exporters/instances/baroqueart-<name>.json`) and the main site's file hold the exhibition settings that came from the legacy databases; the website repositories hold the labels, menus and pages. The development team changes them on request.
