---
layout: default
title: Thematic exhibitions
parent: Site families
grand_parent: User Manual
nav_order: 2
---

# Thematic exhibitions
{: .no_toc }

The six thematic exhibitions (*Arts in Dialogue*, *The Hijaz Railway*, *The Table is Set*, *The Use of Colours in Art*, *Water in Islam* and *With Brush and Qalam*) are built by the **dxa-exhibition** exporter. An exhibition is a gallery plus a curated tour: themes and sub-themes, each with hand-picked pictures and their own texts. Everything in the [galleries manual]({{ '/user-manual/sites/dxa-gallery' | relative_url }}) applies; this page adds the curated part.

1. TOC
{:toc}

## Common tasks

For the tasks every site shares, see [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}). Adding or removing an exhibition's objects works as for a [gallery]({{ '/user-manual/sites/dxa-gallery' | relative_url }}#common-tasks).

### Add a picture to a theme

1. Open the exhibition (**Browse collection tree** → **Exhibitions**), then the theme on its **Child collections** tab.
2. On the theme's **Items** tab, select **Attach** and pick the **picture** item, not the object. Its name usually ends in *(1)*, *(2)*…: the object's pictures are listed on its **Content** tab, under **Pictures**.
3. Set its **Display order**, then **Attach**.
4. Write the text next to it: **View appearance** on its row ([below](#change-the-text-or-the-caption-next-to-a-picture)).

If the object has no picture item for that image yet, create one first ([Add or replace a picture]({{ '/user-manual/master/everyday-tasks' | relative_url }}#add-or-replace-a-picture-of-an-item)).

### Change the text or the caption next to a picture

1. On the theme's **Items** tab, select **View appearance** on the picture's row.
2. In **Translations**, **Edit** the language, or **Add a language**.
3. Correct the **Description** (the text next to the picture) or the **Caption**, then save.

This changes the theme page only. The picture's own caption, elsewhere, is its item translation.

### Reorder a theme's pictures

On the theme's **Items** tab, select **⇅** and drag the rows, or **Edit** a row and change its **Display order**.

### Reorder the themes

On the exhibition's **Child collections** tab, select **⇅** and drag the themes into their new order. A sub-theme is reordered the same way, on its theme's **Child collections** tab.

### Add a theme or a sub-theme

1. On the exhibition's (or the theme's) **Child collections** tab, select **Create**.
2. Give it the type **Theme**, the same context as the other themes, and its **Order among its siblings**.
3. On the new theme, **Translations** → **Create**: its **Title**, **Quote** and **Description** (the presentation).
4. Place its pictures ([above](#add-a-picture-to-a-theme)) and choose its **Cover picture** (**Edit** on the theme).
5. When it is ready, **Edit** → **Publishing** → turn **Draft** off. A new theme starts as a draft, hidden from the site.

### Change a theme's title, quote, presentation or cover

- Texts: the theme's **Translations** tab, **Edit translation** on the language's row: **Title**, **Quote**, **Description**.
- Cover: **Edit** on the theme, **Cover picture**.

### Show or hide a partner in the partner strip

An exhibition's partners came with the import, as links of type **Exhibition**: the partner's **Collection participations** tab shows them, with their level, but they can't be edited in the panel ([Show or hide a partner]({{ '/user-manual/master/everyday-tasks' | relative_url }}#show-or-hide-a-partner-on-a-site)). Some exhibitions also hide partners through their site settings (below). Ask the team to add, hide or re-level a partner.

## What makes up an exhibition

- **The exhibition** is a collection of type **Exhibition**, under **Exhibitions** in the collection tree. Its placements are the exhibition's objects and monuments, as for a gallery.
- **The themes** are its **child collections**, of type **Theme**. A sub-theme is a theme placed under a theme. The tour follows the themes' display order.
- **A theme's selections** are its placements, and each one is a **picture** item, not the object. The site links the picture to its parent object's sheet.

![The themes of Water in Islam, on the exhibition's Child collections tab]({{ '/user-manual/images/exhibition-themes.png' | relative_url }})

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The exhibition's title | The exhibition collection's **Translations**: **Title**. |
| A theme's title, pull quote and presentation | The theme's **Translations**: **Title**, **Quote**, **Description**. |
| A theme's cover | The theme's **Cover picture**. |
| The pictures of a theme, in order | The theme's **Items** tab: its placements, in display order. |
| The text next to a picture, and its caption | The placement's texts (**View appearance**): **Description** and **Caption** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). The same picture can carry a different text in each theme. |
| "Related pictures" | The picture item's **Links** tab, with their **Description** and **Reciprocal description**. |
| The partner strip | The exhibition's partner links (type **Exhibition** on each partner's **Collection participations** tab): level and **Visible**. Read-only in the panel. |
| Audio and video | The theme's or the exhibition's **Links** of type Video or Audio. |
| The reading list | The exhibition's **Links**. |

![The placements of a theme, with their contextual text]({{ '/user-manual/images/theme-placements.png' | relative_url }})

## Things to know

- **Edit the placement, not the picture.** The text and caption a theme prints for a picture are on the placement. Editing the picture item's own translation changes its caption elsewhere, not on the theme page.
- **Theme order.** The themes follow their order on the exhibition's **Child collections** tab ([Reorder the themes](#reorder-the-themes)).
- **Links created in the panel.** The related content (audio, video, reading list) is read from the links imported from legacy. A link added in the panel doesn't reach the site yet. Ask the team.
- **Hidden partners.** Some exhibitions hide partners from their lists while still showing their objects. That list is a site setting (below).

## Settings outside the panel

In the exhibition's instance file, written from legacy:

- per language: the **subtitle**, the banner heading, the **About** text, the pop-up logo text and whether it shows, the banner caption, and whether the language is **enabled**;
- the partners hidden from the lists;
- the **logos** of the footer and their links;
- the banner and home page object and image;
- optionally, the list of languages the site offers.

In the website repository: the labels, the menus, the layout. The development team changes them on request.
