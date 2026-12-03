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

For the tasks every site shares, see [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Edit a monument's Explore text

A monument on Explore shows two texts: its own project's text, and the text written for Explore.

1. Open the monument. On its **Content** tab, in **Translations**, take the row in your language and the **explore** context, then **Edit translation**.
2. Correct the **Name**, the **Description**, or the credit line **Author, as printed** ("prepared by"). Save.

The other row (Islamic Art, Baroque Art, Sharing History or Travels) belongs to its own site: change it only if that text is wrong there too.

### Change how to reach a monument, or its opening hours

The monument's **Visit** tab: **Edit** the row in your language and the **explore** context ([Change visit information]({{ '/user-manual/master/everyday-tasks' | relative_url }}#change-visit-information)).

### Add a monument to a location

1. Open the location (**Browse collection tree** → **EXPLORE with MWNF** → its country → the location).
2. On its **Items** tab, select **Attach**, pick the monument, set its **Display order**. Save.
3. If the placement stands for several Explore monuments, **View appearance** → **Explore monuments** lists them, with their position on the map and their museums.

### Reorder the locations of an itinerary

1. Open the itinerary, **Related collections** tab.
2. **Edit** a location's link and change its **order**.

Don't link a location created in the panel: the export would fail. Ask the team first ([Things to know](#things-to-know)).

### Edit a museum shown on Explore

Explore shows the partners that hold the items, and the museums named on the placements.

1. Find the partner: on the item's **Core Information**, select the **Partner**.
2. **Translations** tab, **Edit translation** in your language: the name, **Also known as**, the description.
3. **Visit information** tab: its opening hours and how to reach it.

More in [Edit a partner]({{ '/user-manual/master/everyday-tasks' | relative_url }}#edit-a-partner).

### Hide a theme

Open the theme, **Edit**, **Publishing**, turn **Draft** on. Everything under it is hidden.

### Add an item to a filter

On the item's **Content** tab, **Tags**, **Attach** the tag of category *filter*.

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

An itinerary doesn't hold its locations as child collections: it **links** them, in order, on its **Related collections** tab ([Related collections]({{ '/user-manual/master/collections' | relative_url }}#related-collections)).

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
| How to reach a monument, opening hours | The monument's **Visit** tab, in the *explore* context ([Visit information]({{ '/user-manual/master/partners' | relative_url }}#visit-information)). |
| The monuments of a location | The location's **Items** tab. A placement can stand for several Explore monuments: the appearance page's **Explore monuments** button lists them, with their position on the map and their museums. |
| The order of an itinerary's monuments, and their texts | The itinerary's placements and their texts. |
| The filters | The **tags** of category *filter*. |
| Museums | The partners holding the items, and the museums named on the placements. A museum's **Also known as** and its visit information are shown. |
| A collection's texts | Its **Translations** in the *explore* context. |

## Things to know

- **A draft theme isn't shown.** A theme is shown only when **Draft** is off. A collection that isn't shown hides everything under it.
- **Itineraries need their settings.** An itinerary is shown only if it has Explore's itinerary settings in the instance file (below).
- **Linking a new collection breaks the export.** The related-collection links still travel under the linked collection's legacy code. Linking a collection that has none, for example one created in the panel, makes the export fail. Ask the team before linking a new collection.

## Settings outside the panel

In `scripts/exporters/instances/explore.json`, written from legacy:

- the **home page**: banners and featured partnerships;
- the **travel** page: travel books, tours, accommodation, guided visits, websites;
- each **itinerary's** type, order, countries and home link.

The six text pages of the site are in its website repository, with the labels and menus. The development team changes them on request.
