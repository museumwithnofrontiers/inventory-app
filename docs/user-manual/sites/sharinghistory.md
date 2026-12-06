---
layout: default
title: Sharing History
parent: Site families
grand_parent: User Manual
nav_order: 5
---

# Sharing History
{: .no_toc }

*Sharing History* and its 10 mini-sites (*Cities and Urban Spaces*, *Economy and Trade*, *Migrations*, *Travelling*…) are built by the **sharinghistory** exporter.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Correct an item's text

1. Open the item. On its **Content** tab, in **Translations**, take the row in your language and the **Sharing History** context.
2. Select **Edit translation** at the end of the row.
3. Correct the texts (**Basic Text**, **Object Details**, **Notices and rights**…), in Markdown, then **Save changes**.

### Fill the fields only Sharing History prints

In the item's translation (Sharing History context, **Edit translation**):

- **Basic Text → Alternate name** (the other name);
- **Notices and rights**: **Notice**, **External notice**, **External sources**, **Name in the original language**, **Holding institution (original language)**, **Archival reference**.

Then **Save changes**.

### Edit the curator's or the partner's justification

1. Open the exhibition's theme or chapter (**Inventory → Browse collection tree** → **Sharing History**).
2. On its **Items** tab, select **View appearance** on the item's row (scroll the table to the right).
3. In **Translations**, select **Edit** on the language's row, or **Add a language** and choose the **Language**.
4. Correct **Justifications** → **Curator** or **Partner**, then save.

### Set whether the curator selected an item

On the theme's **Items** tab, select **Edit** on the item's row, set **Curator selection** (*Selected*, *Not selected* or *Not given*), and save.

### Edit a National Context

1. Find the National Context: **Inventory → Collections**, filter on the purpose *National context*, or open it in the collection tree under its exhibition.
2. Its texts: **Translations** tab, **Edit translation** on the language's row, then **Save changes**.
3. An item's justification there: **Items** tab, **View appearance** on the item's row, **Edit** the language, **Justifications** → **National Context**, then save.

### Edit the texts of an exhibition, a theme or a section page

1. Open the collection in **Browse collection tree** → **Sharing History**.
2. **Translations** tab, **Edit translation** on the language's row.
3. Correct the **Title**, **Subtitle**, **Description** or **Introduction**, then **Save changes**.

### Add or correct a timeline event

1. **Inventory → Browse timeline tree**, filter on the country or the exhibition, and open the timeline.
2. **Edit** an event, or create one: its years **from** and **to** (AD and AH, leave **to** empty when there is no end year), its **display order**. Save.
3. On the event: **Translations** for its name, description (Markdown) and dates as written; **Images** for its picture (**Attach image**, from the **Available Images** pool); **Items** for the items that illustrate it.

### Correct a Historical Background caption

1. Open the Historical Background collection, **Images** tab, and select **Edit** on the image's row.
2. Under **Translations**, correct the language's lines: for a picture, **Name**, **Date**, **Museum** and **Location**; for a map of a Historical Profile, **Caption**.
3. Save.

Only the captions of the images that came with the import reach the site; a caption added in the panel, on a new image or as a new language, does not ([Things to know](#things-to-know)).

## What makes up the site

Everything belongs to the *Sharing History* project and its context, under **Sharing History** in the collection tree:

- **The items**: the project's objects and monuments.
- **The exhibitions**: collections of type **Exhibition**, with **themes** (type **Theme**) and **chapters** (type **Subtheme**).
- **The sections** found by their purpose:

| Section | Collection |
|---|---|
| **Historical Background** | under the collection with purpose *Historical background root* |
| **Topics** | under the collection with purpose *Topics root* |
| **Historical Profiles** | under the collection with purpose *Historical profiles root* |
| **National Contexts** | the collections with purpose *National context*: one per country and exhibition |

- **Timelines**: the timelines of each country and exhibition, with their events.
- **Partners**: the partners taking part in the project (the **Partners** tab of the project's top collection, *Sharing History*), with a level and **Visible** on. Their **City** is printed in the partner list.

## Mini-sites

A mini-site is one exhibition published as a site of its own: the exhibition collection and its themes and chapters, **without its national contexts**. Its partners are the holders of the items it places, plus those its instance file names.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The item sheet | The item's translation in the Sharing History context. Sharing History uses more fields than any other site: **Alternate name** (other name), **Name in the original language**, **Archival reference**, **Holding institution (original language)**, **External sources**, **Notice** and **External notice** ([Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text)). |
| An item's place in an exhibition, with the curator's and the partner's justification | The placement's texts: **Justifications** → **Curator** and **Partner** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). |
| The single justification of a National Context | The placement's **Justifications** → **National Context**. |
| Whether the curator selected the item | The placement's **Curator selection**. |
| The picture captions of Historical Background pages | The collection's **Images** → **Edit** → **Translations**: **Name**, **Date**, **Museum**, **Location** ([The image's own fields]({{ '/user-manual/master/images' | relative_url }}#the-images-own-fields)). |
| The map captions of Historical Profiles | The same **Translations**: **Caption**. |
| The Database page | The global database search, on this site's items by default and every MWNF site's with **Search Overall MWNF Database** ([Search]({{ '/user-manual/sites/search' | relative_url }})). |
| Related items on an item sheet | The item's links made in the Sharing History context, in the default context, or with no context. A link made for another site (an Explore monument's records, a gallery's related items) is not shown here. |
| The timelines | **Timelines** and **Timeline Events** of each country and exhibition ([Timelines]({{ '/user-manual/master/reference-data' | relative_url }}#timelines)). |
| The partner list | The partner's **name** (its translation) and **City**. A partner is listed only when it has an English name and a **Country**. |
| "On display in" on an item sheet | The item's placements in published exhibitions, themes and chapters whose **Curator selection** is not *Not selected*. A placement in a National Context links to the exhibition's introduction. |
| A National Context's title | The country's name in each language, shown by the site (a National Context has no title of its own). |
| A country's timeline bibliography | The **Bibliography** of each of the country's timelines, merged, each entry once. |
| The Historical Profiles in a mini-site's menu | The collections under *Historical profiles* that have a **Country**, by **display order**, each leading to its first page; named by the country in each language. |

## Things to know

- **The order of lists.** Countries, partners and exhibitions are listed by their name in the page's language, accents and case ignored. A partner's items, and the items of a timeline's gallery when their dates are equal, are ordered by the item's country, then by its MWNF reference, which came with the import and is not in the panel. Timeline events are ordered by their **from** year, then by their date. Exhibitions, themes and chapters keep their **display order**.
- **Draft works differently here.** A Draft collection, and everything under it, is not removed from the site: it keeps its titles and placements, marked unpublished, and its national contexts are left out. A timeline bound to a Draft exhibition becomes a Permanent Collection timeline. This holds for any collection under **Sharing History**, an exhibition created in the panel included. Ask the team if a collection must leave the site entirely.
- **A picture's languages.** A picture of an item is shown in every language it has a text in (its **Translations**). Its photographer and credit are the image's (**Images** → **Edit**), or the ones in the image's own translations where it has them.
- **Illustration-only items.** Some items are marked "Historical Background illustration only": they are left out of the Permanent Collection, but the exhibition, National Context, Historical Background and timeline pages that use them still show them, and the Database search finds them (legacy's search did not). The mark came with the import (`sh_display_status` in the item's Sharing History texts) and is not in the panel. Ask the team to change it.
- **Timeline extras.** A timeline's title, subtitle and bibliography, and a chronology activity's subtitle, organisers, co-organisers, sponsors, remarks, cities and countries reach the site. Other keys in a timeline's or an event's extra data (an event's "ongoing", the captions of an event's items) do not: neither legacy nor the site shows them.
- **Old addresses.** Once sharinghistory.museumwnf.org points at the new site, an old link (an item, a partner, a timeline or Permanent Collection selection, a profile, a bibliography, a search, an exhibition page) opens the page that replaces it. The list of old addresses is kept in the website repository.
- **Historical Background captions added in the panel.** The captions are read only from the image texts that came with the import. A caption added in the panel doesn't reach the site. Ask the team.

## Settings outside the panel

The instance files (`sharinghistory.json` and `sharinghistory-<name>.json`) name each website's package and the collection it shows. The website repositories hold the labels, menus, pages, partners' logos and look: each mini-site keeps its own logos and the pages they lead to. The development team changes them on request.
