---
layout: default
title: Thematic galleries
parent: Site families
grand_parent: User Manual
nav_order: 1
---

# Thematic galleries
{: .no_toc }

The 37 thematic galleries (Amulets, Carpets, Ceramics, Calligraphy, Woodwork…) are built by the **dxa-gallery** exporter, one site per gallery.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Add an object to a gallery

1. Open the gallery: **Inventory → Browse collection tree** → **Galleries** → the gallery, or type its name in the **Search** box.
2. On its **Items** tab, select **Attach**, pick the object or monument, set its **Display order**, then **Attach**. The objects with a Display order come first on the site, in that order; the others follow in their usual order.
3. Check that the object has a translation in its own project's context, is not a **Draft**, and has at least one picture item: the gallery prints them as they are.

To add several objects at once, select them in **Inventory → Items** and use the bulk action **Attach to collection**.

### Remove an object from a gallery

On the gallery's **Items** tab, select **Detach** on the object's row. The object stays in the inventory and on its other sites.

### Correct an object's text on a gallery

The gallery prints the object's text **in the context of its own project**, not the gallery's: an Islamic Art object lent to *Amulets* prints its *Discover Islamic Art* text.

1. Open the object. On its **Content** tab, in **Translations**, take the row in your language and the context of the object's **Project** (shown in its **Core Information**).
2. Select **Edit translation** at the end of the row.
3. Unfold the section that holds the text (**Basic Text** for the name and description, **Object Details** for the date, materials and dynasty lines, **Artist**, **Contributors** for the credits) and correct it, in Markdown.
4. Select **Save changes**.

This text is the object's text on every site of its project too, not only on the gallery.

To give the object a text for **this gallery only**, create its translation in the **gallery's own context** (the **Context** of the gallery collection, e.g. *gallery_amulets_and_talismans*) instead: the gallery prints that text first, and the other sites keep the project's text.

### Rename a gallery in one language

1. Open the gallery, **Translations** tab.
2. Select **Edit translation** on the language's row, correct the **Title** (a one-line field), then **Save changes**.
3. To add a language, select **Create**, choose the **Language** and the gallery's **Context**, write the **Title**, then **Create**. The site offers the languages in which the gallery has a title.

### Link two related objects

1. Open the first object, **Links** tab. Above **Outgoing links**, select **New item item link**, pick the **Target item**, and select **Create**.
2. Select **View link** on the new row. In its **Translations**, select **New item item link translation**, choose the **Language**, write the **Description (source → target)** and the **Reciprocal description (target → source)**, and save.

The sheet shows the related object with that justification.

## What makes up a gallery

A gallery site is built from **one collection of type Gallery**, under **Galleries** in the collection tree.

- **Its items** are the objects and monuments **placed** in that collection, or in any collection under it that is not a draft ([Placements]({{ '/user-manual/master/collections' | relative_url }}#placements-the-items-of-a-collection)). A picture or detail placed there brings its object. Their pictures come with them, and a monument brings its details.
- **Their order** is the placements' **Display order** for the items that have one, then the others in their usual order. The import numbers every placement of a gallery in legacy's order, so after an import every item has one.
- Many members belong to other projects: Amulets owns none of its objects, it borrows them from Islamic Art, Sharing History and others. A borrowed object keeps its own texts: the sheet prints its translation in the gallery's own context if it has one, else in the context of **its own project**. When the object has no text in either context in a language, the sheet takes its text of another context in that language.

So, to add an object to a gallery, place it in the gallery's collection (**Attach** on the collection's **Items** tab). To take it out, **Detach** it there.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The gallery's name, in each language | The gallery collection's **Translations**: **Title**. The site offers the languages in which the gallery has a title. |
| The item sheet | The item's translation in the gallery's context, else in its own project's context ([Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text)), including the artist, dynasty and credit lines as printed and the linked authors. |
| A second, short text on some sheets | The **Short description** of the item's own translation. An *Exhibitions on the Map* object often has a Short description and no Description, as in legacy. |
| The pictures of a sheet | The item's **picture items**, in their order ([Pictures]({{ '/user-manual/master/items' | relative_url }}#pictures)). A draft picture is left out; a picture of another project than the item's is shown. |
| Audio and video | The item's **Links** of type Video or Audio (**Media** tab), the ones added in the panel included. |
| Related objects | The item's **Links** tab ([Related items]({{ '/user-manual/master/items' | relative_url }}#related-items)), with their justifications, in the order of the related items' names. The links added in the panel are shown. |
| "On display in" | Every gallery and exhibition the item is placed in, if it is a site of its own and not a draft, with its title in the visitor's language. |
| The other galleries at the bottom of the home page | The galleries under **Galleries** in the collection tree that have a site, picked at random; each links to its site. |
| The search facets (artist, dynasty, material, subject, type) | The **tags** of those five categories linked to the item. |
| The search box | Also searches the item's **Materials** and **Keywords** lines, as text. |
| The banner object on the home page | The gallery collection's **Cover picture** (**Core Information**): for a gallery, the object or monument the banner shows. |
| The timeline and its countries | The country timelines of *Discover Islamic Art* and of *Sharing History*'s exhibition 2 (*Political Context*), the same on every gallery: the collections the instance file names. |
| Partners | The partners holding the gallery's items, and the museums of the gallery's own project. |
| Dynasties | The **Dynasties** linked to the gallery's items (**Origin** tab). |
| The "Source" link on a sheet, and a related object's link outside the gallery | The site of the item's **Project**, when that project has one (Discover Islamic Art, Carpets, Glass, the online exhibitions…): the link opens the item there. No link for the galleries' common project. |
| The default order of the results | Country name, then partner name (in English), then the **Display order** of the item's placement in the gallery. |
| The Exhibitions on the Map notice under a sheet | Items of the *Exhibitions on the Map* project, in every gallery but Wall Paintings (the instance file's notice projects). |
| Featured and live date | Not in the panel: the gallery's instance file. Ask the team. |

## Things to know

- **Facets are tags of five categories.** A tag of category *artist*, *dynasty*, *material*, *subject* or *type* linked to a gallery item is a facet value of that gallery, a tag created in the panel included. The Materials line of a sheet makes no tag: it is searched as text.
- **Drafts are left out.** A draft object or monument, or a draft translation, is not shown ([Draft]({{ '/user-manual/master/items' | relative_url }}#draft)).
- **A draft gallery has no site.** With **Draft** on the gallery collection, the gallery's export stops, and the gallery leaves the galleries hub and the "On display in" lists. Turn Draft on only to take the whole gallery off line, and tell the team.
- A gallery has a site when it has an instance file; the team creates it.
- The home page shows galleries picked at random, so **Featured** doesn't decide what the home page shows.

## Settings outside the panel

In the gallery's instance file (`scripts/exporters/instances/<gallery>.json`), which came from the legacy databases:

- the gallery's address and slug, its legacy project and its legacy label groups;
- the gallery's **featured** flag and **live date**;
- the gallery's **image**, its **banner** image and the home page image (the **banner object** is the collection's **Cover picture**, in the panel);
- whether the gallery has a timeline and a country timeline, and the collections whose timelines it shows;
- the gallery's own **project**, if it has one (Carpets, Glass), and the projects whose items get the notice under the sheet.

In the website repository: the labels, the About and Credits pages, the layout. The development team changes them on request.
