---
layout: default
title: Thematic exhibitions
parent: Site families
grand_parent: User Manual
nav_order: 2
---

# Thematic exhibitions
{: .no_toc }

The six thematic exhibitions (*Arts in Dialogue*, *The Hijaz Railway*, *The Table is Set*, *The Use of Colours in Art*, *Water in Islam* and *With Brush and Qalam*) are built by the **dxa-exhibition** exporter. An exhibition site has the item sheets of a gallery plus a curated tour: themes and sub-themes, each with hand-picked pictures and their own texts.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares (replace a picture, edit a partner…) are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Add or remove an object of the exhibition

1. Open the exhibition: **Inventory → Browse collection tree** → **Exhibitions** → the exhibition.
2. **Add:** on its **Items** tab, select **Attach**, pick the object or monument, set its **Display order**, then **Attach**. Check that the object has a translation in its own project's context and at least one picture item.
3. **Remove:** select **Detach** on the object's row. The object stays in the inventory and on its other sites.

### Correct an object's text on its sheet

The sheet prints the object's text **in the context of its own project**, not the exhibition's.

1. Open the object. On its **Content** tab, in **Translations**, take the row in your language and the context of the object's **Project**.
2. Select **Edit translation**, correct the text in its section (**Basic Text**, **Object Details**, **Artist**…), then **Save changes**.

This changes the object's sheet on every site of its project too. The text next to a picture in a theme is not this one: see [Change the text or the caption next to a picture](#change-the-text-or-the-caption-next-to-a-picture).

### Add a picture to a theme

1. Open the exhibition (**Browse collection tree** → **Exhibitions**), then the theme on its **Child collections** tab.
2. On the theme's **Items** tab, select **Attach** and pick the **picture** item, not the object. Its name usually ends in *(1)*, *(2)*…: the object's pictures are listed on its **Content** tab, under **Pictures**.
3. Set its **Display order**, then **Attach**.
4. Write the text next to it: **View appearance** on its row ([below](#change-the-text-or-the-caption-next-to-a-picture)).

If the object has no picture item for that image yet, create one first:

1. Upload the image: **Available Images → Available Images → Upload image**, drop the file, **Submit**.
2. On the object's **Content** tab, in **Pictures**, select **Create**. The form comes with the type **Picture**, the parent and the partner filled in. Give it the same country and project as the object, then **Create**.
3. On the new picture, add its translation (name and caption) in the object's context.
4. On the picture's **Media** tab, in **Images**, select **Attach image**, pick the file, then **Submit**.

### Change the text or the caption next to a picture

1. On the theme's **Items** tab, select **View appearance** on the picture's row (scroll the table to the right).
2. In **Translations**, select **Edit** on the language's row, or **Add a language** and choose the **Language**.
3. Correct the **Description** (the text next to the picture) or the **Caption**, in Markdown, then save.

This changes the theme page only. The picture's own caption, elsewhere, is its item translation.

### Reorder a theme's pictures

On the theme's **Items** tab, select **⇅** at the top left of the table and drag the rows, or **Edit** a row and change its **Display order**.

### Reorder the themes

On the exhibition's **Child collections** tab, select **⇅** and drag the themes into their new order. A sub-theme is reordered the same way, on its theme's **Child collections** tab.

### Add a theme or a sub-theme

1. On the exhibition's (or the theme's) **Child collections** tab, select **Create**.
2. Give it the type **Theme**, the same context as the other themes, and its **Order among its siblings**.
3. On the new theme's **Translations** tab, select **Create**: choose the **Language** and the **Context**, write its **Title**, **Quote** and **Description** (the presentation), then **Create**.
4. Place its pictures ([above](#add-a-picture-to-a-theme)) and choose its **Cover picture** (**Edit** on the theme).
5. When it is ready, **Edit** → **Publishing** → turn **Draft** off, then **Save changes**. A new theme starts as a draft, hidden from the site.

### Change a theme's title, quote, presentation or cover

- Texts: the theme's **Translations** tab, **Edit translation** on the language's row: **Title** (a one-line field), **Quote**, **Description**. Then **Save changes**.
- Cover: **Edit** on the theme, **Cover picture**, then **Save changes**.

### Show or hide a partner in the partner strip

The partner strip lists the exhibition's partner links, each with its level and its **Visible** switch. They came with the import, as links of type **Exhibition**: the partner's **Collection participations** tab shows them, but they can't be edited in the panel. Some exhibitions also hide partners through their site settings (below). Ask the team to add, hide or re-level a partner, and say which partner and which exhibition.

## What makes up an exhibition

- **The exhibition** is a collection of type **Exhibition**, under **Exhibitions** in the collection tree. Its placements are the exhibition's objects and monuments.
- **The themes** are its **child collections**, of type **Theme**. A sub-theme is a theme placed under a theme. The tour follows the themes' order.
- **A theme's selections** are its placements, and each one is a **picture** item, not the object. The site links the picture to its parent object's sheet.

![The themes of Water in Islam, on the exhibition's Child collections tab]({{ '/user-manual/images/exhibition-themes.png' | relative_url }})

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| The exhibition's title | The exhibition collection's **Translations**: **Title**. |
| An item sheet | The item's translation in its own project's context, as on a gallery; the short text is the **Description** of its *Explore Islamic Art Collections* translation. |
| A theme's title, pull quote and presentation | The theme's **Translations**: **Title**, **Quote**, **Description**. |
| A theme's cover | The theme's **Cover picture**. |
| The pictures of a theme, in order | The theme's **Items** tab: its placements, in display order. Draft items are left out. |
| The text next to a picture, and its caption | The placement's texts (**View appearance**): **Description** and **Caption** ([The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts)). The same picture can carry a different text in each theme. |
| "Related pictures" | The picture item's links (its **Links** tab) that came with the import, with their **Description (source → target)** and **Reciprocal description (target → source)**. |
| The partner strip | The exhibition's partner links: level and **Visible**. Read-only in the panel. |
| Audio, video and the reading list | The exhibition's and the themes' **Links** that came with the import. |

![The placements of a theme, with their contextual text]({{ '/user-manual/images/theme-placements.png' | relative_url }})

## Things to know

- **Edit the placement, not the picture.** The text and caption a theme prints for a picture are on the placement. Editing the picture item's own translation changes its caption elsewhere, not on the theme page.
- **Theme order.** The themes follow their order on the exhibition's **Child collections** tab ([Reorder the themes](#reorder-the-themes)).
- **Links added in the panel.** The related pictures, the audio, the video and the reading list are read only from the links that came with the import. A link added in the panel doesn't reach the exhibition's tour. Ask the team.
- **A draft theme** is hidden with its sub-themes. **A draft exhibition has no site**: its export stops until Draft is off.
- **Hidden partners.** Some exhibitions hide partners from their lists while still showing their objects. That list is a site setting (below).

## Settings outside the panel

In the panel, on the exhibition collection:

- per language, its **Subtitle**, its **Quote** (the home page headline under the title), its **Introduction** (the About text) and its **Cover caption** (the banner picture's caption);
- its **Cover item**: the object the banner picture belongs to.

In the exhibition's instance file, written once from the legacy databases and kept since by the development team (a re-import doesn't change them):

- the **languages the site offers**. A language is offered only when the exhibition collection also has a translation in it;
- per language, the pop-up text and whether it shows;
- the partners hidden from the lists;
- the banner and home page image, and the home page object when it is not the cover item;
- whether the site has its own timeline, or a country timeline;
- the timelines shown beside the exhibition's own: Discover Islamic Art's country chronologies and Sharing History's "Political Context";
- the project whose objects carry the Explore-partner notice under the sheet: Explore Islamic Art Collections.

In the website repository: the **logos** of the footer and their links, the labels, the menus, the layout. The development team changes them on request.
