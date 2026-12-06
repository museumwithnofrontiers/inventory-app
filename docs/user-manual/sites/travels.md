---
layout: default
title: Travels
parent: Site families
grand_parent: User Manual
nav_order: 7
---

# Travels
{: .no_toc }

*MWNF Travel*, the Exhibition Trails, is built by the **travels** exporter. It is a collection tree, not a project: the site is made of the records under its root, whatever their project.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Edit the texts of a trail, an itinerary or a location

1. **Inventory → Browse collection tree** → **Travels** → the trail, then down to the itinerary and the location.
2. **Translations** tab, **Edit translation** on the language's row: **Title**, **Subtitle**, **Introduction**, and a trail's **Duration** (Title and Duration are one-line fields). Select **Save changes**.
3. The credits (curated by, local coordinator, photo by…): the **Contributors** tab.

### Edit a monument's Travels text

1. Open the monument. On its **Content** tab, in **Translations**, take the row in your language and the **Travels** context.
2. Select **Edit translation**, correct the **Name**, the **Description** or the other lines, in Markdown, then **Save changes**.

To add a language, select **Create** in **Translations**, choose the **Language** and the **Travels** **Context**, and write the texts. Turn **Draft** off when it is ready.

### Add a monument to a location, or reorder them

1. Open the location, **Items** tab.
2. **Add:** select **Attach**, pick the monument, set its **Display order**, then **Attach**. Then write the monument's Travels text ([above](#edit-a-monuments-travels-text)).
3. **Reorder:** select **⇅** at the top left of the table and drag the rows, or **Edit** a row and change its **Display order**.

### Change how to reach a location

Open the location, **Visit information** tab. Select **Edit** on the row of your language, or **New visit information** to add one (choose the **Language** and the **Context**). Correct **How to reach**, **Opening hours** or the contact lines, then save.

### Change the home page's introduction

1. **Inventory → Browse collection tree** → **Travels** (the root itself).
2. **Translations** tab, **Edit translation** on the language's row, write the **Introduction**, then **Save changes**.

In a language where the root has no Introduction, the home page shows the site's own built-in text.

### Change an itinerary's number of days

Open the itinerary, **Edit**, change **Days**, then **Save changes**.

### Edit a trail entry's text

A trail's entries are the items placed in the trail itself.

1. On the trail's **Items** tab, select **View appearance** on the entry's row (scroll the table to the right).
2. In **Translations**, select **Edit** on the language's row, or **Add a language** and choose the **Language**.
3. Correct its **Description**, then save.

### Link a book to a trail

Open the trail, **Publications** tab, **Attach** the publication. The site links to the book's page on the Books site.

### Change a trail's starting point

The starting point is the trail's partner at level *Partner*, on the trail's **Partners** tab.

1. **Attach** the partner with the **Level** *Partner*, or **Edit** an existing link and change its **Level**.
2. Give the other partners of the trail another level: every partner of the trail is listed, with its level.

## What makes up the site

Everything is under **Travels** (purpose *Travels root*) in the collection tree, in the Travels context:

```
Travels
└── trail                (type Exhibition trail, for example MUDEJAR ART)
    └── itinerary        (type Itinerary)
        └── location     (type Location)
            └── monuments placed in the location
```

![The itineraries of the MUDEJAR ART trail]({{ '/user-manual/images/travels-trail-itineraries.png' | relative_url }})

- **The monuments** are the items placed in the **locations**, with their details. The site shows them in the itineraries' galleries; there is no item page.
- **A trail's entries** are the objects and monuments placed in the **trail** itself. The site shows them as references only (their name, first picture, and links to the sites that show them).

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| An itinerary's page | Its **Introduction**, the short text legacy's page showed; without one, its **Description** (the full text). |
| A trail's, an itinerary's, a location's texts | Their **Translations**: **Title**, **Subtitle**, **Introduction**, **Duration** (a trail's), and their **Contributors** (curated by, local coordinator, photo by, author, prepared by). |
| The home page's introduction | The **Travels** root's **Introduction**, in the page's language. Without one, the site's built-in text. |
| A trail's country, in the lists and the breadcrumbs | The trail's **Country**, named in the page's language. |
| An itinerary's number of days | The itinerary's **Days** field. |
| The order of the trails, of a trail's itineraries and of an itinerary's locations | Their **Display order**. |
| An itinerary's main picture (its picture in the trail's list of itineraries) | The itinerary's **Cover picture**: one of its monuments' pictures. Without one, the itinerary's own first image, else the first picture of its gallery. |
| An itinerary's number (I, II, III…) | Its place among its trail's itineraries, by **Display order**. |
| A trail's curators and photographers | The trail's **Contributors** *curated by* and *photo by* that have **Visible** on, one person a line. The other categories (author, prepared by, local coordinator…) go in the package too, for each text. |
| A trail's theme, and the theme's name | The project of the trail's first monument, and that project's name in its **Translations**. |
| A monument's text | The monument's translation in the **Travels** context, whatever its project. Without one, its translation in its own project's context. |
| A monument text's credits (text by, copy editing, translation), in the package | The text's **Contributors** fields as printed: **Author, as printed**, **Text copy editor, as printed**, **Translator, as printed**, **Translation copy editor, as printed**. The linked authors are not shipped. The Travels site has no monument page and does not print them. |
| The order of a location's monuments | The location's placements, in display order. |
| How to reach a location | The location's **Visit information** tab. |
| A trail entry's text | The placement's **Description** on the trail ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). |
| A trail's partners and starting point | The trail's **Partners** tab: every partner, with its level. The starting point is the partner at level *Partner*. |
| The books that accompany a trail | The trail's **Publications** tab. The link points to the book's page on the Books site. |

## Things to know

- **Draft hides.** A trail, an itinerary or a location with **Draft** on is hidden, with everything under it. To hide one, open it, **Edit**, **Publishing**, turn **Draft** on, **Save changes**.
- **A missing language shows English.** Where a trail, an itinerary or a location has no text in the page's language, the site shows its whole English text; a picture with no caption in that language shows its English caption, else its alt text. Nothing is mixed within one text.
- **Partners are not filtered.** Every partner on the trail's **Partners** tab is listed, whatever its **Visible** switch. To take a partner off a trail, **Detach** it there.
- Travels locations can also appear on Explore, as the historical background of an Explore location ([Explore]({{ '/user-manual/sites/explore' | relative_url }})).

## Settings outside the panel

The instance file (`travels.json`) says which part of the tree is the site's, and holds the site's few settings (`site_settings`): the projects whose trails the lists leave out (as legacy left out the GPA trail), the colours a theme's pages are drawn in, and the countries the menu leaves out (Algeria, as legacy's menu did). The labels and the page layouts are in the website repository. The development team changes both on request.
