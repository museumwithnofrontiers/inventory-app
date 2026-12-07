---
layout: default
title: Explore
parent: Site families
grand_parent: User Manual
nav_order: 6
---

# Explore
{: .no_toc }

*Explore with MWNF* is built by the **explore** exporter. Explore belongs to no project: it is a **collection tree**, and the records the tree holds, whatever their project.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, link two items…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Edit a monument's Explore text

A monument on Explore shows two texts: its own project's text, and the text written for Explore.

1. Open the monument. On its **Content** tab, in **Translations**, take the row in your language and the **explore** context, then **Edit translation**.
2. Correct the **Name**, the **Description**, or the credit line **Author, as printed** ("prepared by"), in Markdown. Select **Save changes**.

The other row (Islamic Art, Baroque Art, Sharing History or Travels) belongs to its own site: change it only if that text is wrong there too.

### Change how to reach a monument, or its opening hours

1. Open the monument, **Visit** tab.
2. Select **Edit** on the row in your language and the **explore** context, or **New visit information** to add one (choose the **Language** and the *explore* **Context**).
3. Correct **How to reach**, **Opening hours**, **Practical information** or the contact lines, then save.

### Add a monument to a location

1. Open the location (**Inventory → Browse collection tree** → **EXPLORE with MWNF** → its country → the location).
2. On its **Items** tab, select **Attach**, pick the monument, set its **Display order**, then **Attach**.
The site groups a location's items into monuments:

- A complex, such as the Haram al-Sharif in Jerusalem, is a monument of its own whose parts (the Dome of the Rock, the Aqsa Mosque…) are its children: open it and see its **Child items** tab. Only the complex is attached to the location. A part keeps its own record in its own project.
- Records of one monument from different projects (an Islamic Art monument and its Exhibition Trails record) are linked: the item's **Outgoing links** in the *explore* context. Attach each to the location; the site shows them as one monument, led by the Exhibition Trails record, then the Virtual Museum, Sharing History and Explore ones.
- A museum whose building is a monument names it as its **Monument item**. Its texts and pictures show on that monument.

A monument's position on the map is its item's own **Latitude** and **Longitude**.

### Reorder the locations of an itinerary

1. Open the itinerary, **Related collections** tab.
2. **Edit** a location's link and change its **order**, then save.

Don't link a collection created in the panel: the export would fail. Ask the team first ([Things to know](#things-to-know)).

### Edit a museum shown on Explore

Explore shows the partners that hold the items, and the museums named on the placements.

1. Find the partner: on the item's **Core Information**, select the **Partner**.
2. **Translations** tab, **Edit translation** in your language: the **Name** (a one-line field), **Also known as**, the **Description**. Select **Save changes**.
3. **Visit information** tab: **Edit** the row for its opening hours and how to reach it.

### Edit the texts of a theme, a country, a location or an itinerary

1. Open the collection in **Browse collection tree** → **EXPLORE with MWNF**.
2. **Translations** tab, **Edit translation** on the language's row (in the *explore* context).
3. Correct the **Title**, **Subtitle**, **Description** or **Introduction**, then **Save changes**.

### Hide a theme, a location or an itinerary

Open the collection, **Edit**, **Publishing**, turn **Draft** on, **Save changes**. Everything under it is hidden.

### Add an item to a filter

On the item's **Content** tab, in **Tags**, select **Attach** and pick the tag of category *filter*.

## What makes up the site

Everything is under **EXPLORE with MWNF** (purpose *Explore root*) in the collection tree, in the *explore* context:

| Section | Collections |
|---|---|
| **Themes** | collections of type **Theme** |
| **Countries** | collections of type **Collection** |
| **Territories** | collections of type **Region** |
| **Locations** | collections of type **Location** |
| **Itineraries** | collections of type **Itinerary**, and their sub-itineraries of type **Exhibition trail** |

- **The items**: the monuments, objects and details placed in those collections, their details, and the items they link to.
- **The Travels locations** that an Explore location names as its historical background come too.

## How an itinerary is put together

An itinerary doesn't hold its locations as child collections: it **links** them, in order, on its **Related collections** tab ([Related collections]({{ '/user-manual/master/collections' | relative_url }}#related-collections)). **Attach** adds a link with its **kind** and **order**, **Edit** changes them, **Detach** removes the link.

![The locations of an itinerary, as related collections]({{ '/user-manual/images/related-collections.png' | relative_url }})

| Kind of link | On |
|---|---|
| **Location** | an itinerary: its locations, in order |
| **Territory** | an itinerary: its territories |
| **Theme** | a region: its themes |
| **Additional region** | a region: further regions |
| **Historical background** | a location: the Travels locations it draws its history from |

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| A monument's page | The monument's own text (its Islamic Art, Baroque Art, Sharing History or Travels translation) **and** its *explore* translation, which Explore shows apart: name, description, how to reach, information, "prepared by" (the **Author, as printed** line). |
| A Sharing History record with no description | Its **Short description**, shown as the description, as legacy did. |
| An author's CV over a credit line | On a Sharing History record: the linked **Author**'s curriculum, in the text's language, when the credit line is exactly the author's name. |
| How to reach a monument, opening hours | The monument's **Visit** tab, in the *explore* context ([Visit information]({{ '/user-manual/master/partners' | relative_url }}#visit-information)). |
| The monuments of a location | The location's **Items** tab: each item, with its **Child items** (a complex's parts) and the items it is linked to in the *explore* context (records of one monument). The position is the item's own. |
| The order of an itinerary's monuments | The placements' **Display order**. |
| A monument's text in an itinerary | The text its Explore monument points to (an Explore, Travels or museum text of the monument). The placement's own texts (**View appearance** → **Translations**) are not used on Explore. |
| The filters | The **tags** of category *filter*. |
| Museums | The partners holding the items, and the museums whose **Monument item** is one of the monuments. A museum's **Also known as** and its visit information are shown. |
| A collection's texts | Its **Translations**. A field left empty in a language shows the English one. |
| The glossary terms marked in an itinerary's text | The glossary spellings found in that translation when it is saved, in its language ([Glossary]({{ '/user-manual/master/reference-data' | relative_url }}#glossary)). |
| Links in a text | A link to an old MWNF site page that has moved is shown as a link to the new site's page. |
| A monument's source (Virtual Museum, Sharing History, Trails or Explore) | The sites that show its record: Trails for a record the Travels site shows, Sharing History for a record of that project, Explore for a record of no project, otherwise Virtual Museum. |
| The travel books of the travel page | Not in the panel: the instance file (below). A book that names its publication opens its page on the Publications site; another book opens its "read more" link, if it has one. |
| The pictures of the travel page (book covers, tours, accommodation) | Not in the panel: the site keeps its own copy of each picture. A new or replaced picture needs a site change by the development team. |

## Things to know

- **A draft collection isn't shown.** A theme, a country, a territory, a location or an itinerary with **Draft** on is hidden, with everything under it.
- **Itineraries need their settings.** An itinerary or a sub-itinerary is shown only if it has Explore's itinerary settings in the instance file (below). An itinerary that isn't thematic also needs at least one linked **Location**.
- **Linking a new collection breaks the export.** The related-collection links are read through the linked collection's legacy code. Linking a collection that has none, for example one created in the panel, or one of the wrong kind, makes the export fail, even on a draft collection. Ask the team before linking a new collection.
- **A banner or a travel record names a monument by its item.** The instance file (below) names the item that leads the monument; the site opens the monument holding it.

## Settings outside the panel

In `scripts/exporters/instances/explore.json`, which came from the legacy databases:

- the **home page**: banners and featured partnerships;
- the **travel** page: travel books, tours, accommodation, guided visits, websites;
- each **itinerary's** type, order, countries and home link.

The six text pages of the site are in its website repository, with the labels and menus. The development team changes them on request.
