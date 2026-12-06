---
layout: default
title: Everyday tasks
parent: Master manual
grand_parent: User Manual
nav_order: 0.5
---

# Everyday tasks
{: .no_toc }

Short recipes for the tasks that work the same on every site. Each one gives the steps, then points to the chapter that explains the background. Your [site family manual]({{ '/user-manual/sites/' | relative_url }}) has the tasks that are specific to your sites.

{: .note }
Every text is Markdown: `*italic*`, `**bold**`, `[text](https://…)` for a link. HTML such as `<i>` is not applied. See [Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text).

1. TOC
{:toc}

## Find a record

1. Type its name, or its legacy code (for example `mwnf3:objects:ISL:de:Mus01:39`), in the **Search** box at the top of any page.
2. Select the result in the right group: **Items**, **Collections**, **Partners**…
3. If several records share the name, open the list page instead (for example **Inventory → Items**) and narrow it with the **filters**: project, partner, collection, country.

To find an exhibition's theme or an Explore location, **Inventory → Browse collection tree** is often quicker: open the site's root and follow the arrows down.

Background: [Finding records]({{ '/user-manual/master/getting-started' | relative_url }}#finding-records).

## Correct an item's text

1. Open the item.
2. On its **Content** tab, find the **Translations** table. Pick the row with the **language** you want **and the context of your site** (for example *Discover Islamic Art*, *explore*, *Travels*). Your site family page says which context your site prints.
3. Select **Edit translation** at the end of the row.
4. Unfold the section that holds the text (**Basic Text** for the name and description, **Object Details** for the date, materials and dynasty lines…) and correct it. Write Markdown, not HTML: `*italic*`, `**bold**` ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)).
5. Select **Save changes**.

{: .important }
The same object can have a different text in each context. Edit only the row of your site's context, otherwise you change another site.

On an exhibition page, the caption and text next to an item usually belong to the **placement**, not to the item: see [Correct the text next to an item in a collection](#correct-the-text-next-to-an-item-in-a-collection).

Background: [Translations]({{ '/user-manual/master/items' | relative_url }}#translations-the-texts-of-an-item), [Which field is which text]({{ '/user-manual/master/items' | relative_url }}#which-field-is-which-text).

## Add a text in a missing language

1. Open the item. On its **Content** tab, in **Translations**, select **Create**.
2. Choose the **Language** and your site's **Context**.
3. Fill in at least the **Name** and the **Description**, and the other lines your site prints (copy the layout of an existing language). Write Markdown, not HTML.
4. Turn **Draft** off when the text is ready, then select **Create**.

A new translation starts as a draft, and a draft is left out of the sites. Leave it on while the text is unfinished.

Background: [Draft]({{ '/user-manual/master/items' | relative_url }}#draft).

## Add or replace a picture of an item

An item's pictures are **picture items** under it, each with one image. The image goes through the pool of **Available Images** first.

**To replace the image of a picture:**

1. **Available Images → Available Images → Upload image**: drop the new file, then **Submit**.
2. Open the object, **Content** tab, **Pictures** table, and open the picture.
3. On the picture's **Media** tab, in **Images**, select **Detach** on the old image. It goes back to the pool, unchanged.
4. Select **Attach image**, pick the new file, then **Submit**.

**To add a new picture:** on the object's **Content** tab, in **Pictures**, select **Create** (same partner, country and project as the object), give it a translation with its name and caption, attach its image as above, and set its **display order**.

**To reorder the pictures:** change each picture item's **display order** (its **Edit** button). The site shows them in that order.

**To fix a picture credit:** on the picture's **Media** tab, select **Edit** on the image row, and correct **Picture credit** or **Photographer**. Leave **Burned on the picture** empty unless this picture needs a copyright line different from its project's.

**To change a picture's caption:** edit the **picture item's** translation, not the object's.

Background: [Pictures]({{ '/user-manual/master/items' | relative_url }}#pictures), [Images and documents]({{ '/user-manual/master/images' | relative_url }}).

## Correct the text next to an item in a collection

On exhibition pages, Explore itineraries and Travels trails, the text and caption next to an item belong to its **placement** in that collection.

1. Open the collection (the exhibition theme, the itinerary, the trail).
2. On its **Items** tab, find the item's row and select **View appearance** (scroll the table to the right).
3. In **Translations**, select **Edit** on the language's row, or **Add a language**.
4. Correct the **Description**, the **Caption** or the **Caption of the item** lines (Markdown, not HTML), then save.

![The texts of a placement in one language]({{ '/user-manual/images/placement-texts.png' | relative_url }})

Background: [The placement's texts]({{ '/user-manual/master/collections' | relative_url }}#the-placements-texts).

## Add an item to a collection, remove it, reorder

1. Open the collection, **Items** tab.
2. **Add:** select **Attach**, pick the item, set its **Display order**, then **Attach**. To place several items at once, select them in **Inventory → Items** and use the bulk action **Attach to collection**.
3. **Reorder:** select **⇅** at the top left of the table and drag the rows, or **Edit** a row and change its **Display order**.
4. **Remove:** select **Detach** on the row. The item itself is kept.

Background: [Placements]({{ '/user-manual/master/collections' | relative_url }}#placements-the-items-of-a-collection).

## Hide something from the sites

Ask first what makes it appear on your site:

| To hide… | Do this |
|---|---|
| an item from one gallery, exhibition or location | **Detach** its placement in that collection. |
| an item from every site | Open the item, **Edit**, turn **Draft** on, **Save changes**. Its pictures and details go with it. |
| one language of an item | Turn **Draft** on in that translation. |
| an exhibition, a theme, a trail | Open the collection, **Edit**, **Publishing** section, turn **Draft** on, **Save changes**. Everything under it is hidden too. Sharing History is the exception: there, Draft hides nothing and marks only its exhibitions as unpublished ([Sharing History]({{ '/user-manual/sites/sharinghistory' | relative_url }}#things-to-know)). |
| a partner from a site's partner list | Its participation: **Visible** off ([Show or hide a partner on a site](#show-or-hide-a-partner-on-a-site)). |

Draft is not a takedown: the images stay reachable at their public address. Ask the team if a picture must be withdrawn.

Background: [Draft for items]({{ '/user-manual/master/items' | relative_url }}#draft), [Draft for collections]({{ '/user-manual/master/collections' | relative_url }}#draft).

## Edit a partner

1. Find the partner. The same museum can exist once per project: in **Inventory → Partners**, check the **Project** column and open the record of your site's project.
2. **Name, description, address, contact lines:** **Translations** tab, the row in your language (most partners have one context, *Default Context*), **Edit translation**, correct the texts (Markdown, not HTML; the name, city, address and contact lines are one-line fields), then **Save changes**.
3. **Type, country, city, map position:** **Edit** at the top of the page.
4. **Website, shop, virtual visit:** **Links** tab: **Edit** a link, or **New link**.
5. **Opening hours and directions:** see [Change visit information](#change-visit-information).
6. **Pictures of the building:** **Images** tab, as for an item ([Images]({{ '/user-manual/master/images' | relative_url }}#attaching-an-image-to-a-record)).
7. **A new logo:** upload the file to the **Available Images** pool, then **Logos** tab, **Attach logo** ([Partner logos]({{ '/user-manual/master/images' | relative_url }}#partner-logos)).

Background: [Partners]({{ '/user-manual/master/partners' | relative_url }}).

## Show or hide a partner on a site

A site lists a partner through its participations. The partner's **Collection participations** tab lists them all, each with a **Type**:

| Type | Where it came from | Can you change it? |
|---|---|---|
| **Collection** | The partner takes part in a collection. A project's partners (Discover Islamic Art, MWNF Galleries…) are these links on the project's top collection, the one named like the project: most sites' partner lists come from them. | Yes, as below. |
| **Exhibition**, **Gallery** | The import: a thematic exhibition's or gallery's partners. | No: shown, not editable. Ask the team. |

For a link of type **Collection**:

1. Open the collection's **Partners** tab, or the partner's **Collection participations** tab.
2. **Attach** adds the partner, with its **Level** (*Partner*, *Associated Partner*, *Minor Contributor*, *Material provider*).
3. **Edit** changes the level, the **Visible** switch, or the **Parent partner**. **Detach** removes the link.

A partner that isn't visible is left out of the list; its items still show. To hide or re-level a partner whose link is of type Exhibition or Gallery, tell the team which partner and which site.

Background: [Participations]({{ '/user-manual/master/partners' | relative_url }}#participations-whether-a-site-lists-the-partner).

## Change visit information

1. Open the record: a monument (its **Visit** tab), an Explore or Travels location (its **Visit information** tab), or a partner (its **Visit information** tab).
2. Select **Edit** on the row of your language and context, or **New visit information** to add a row (choose its **Language** and **Context**).
3. Correct **How to reach**, **Address**, **Opening hours**, **Practical information** or the contact lines (Markdown, not HTML; **Phone**, **Fax**, **E-mail** and **Website** are one-line fields), then save.

Background: [Visit information]({{ '/user-manual/master/partners' | relative_url }}#visit-information).

## Link two related items

1. Open the first item, **Links** tab.
2. Above **Outgoing links**, select **New item item link**, pick the **Target item**, and leave the **Context** as the item's other links have it (the imported ones use *Default Context*). Select **Create**.
3. On the new link's row, select **View link**. In its **Translations**, select **New item item link translation** for each language and choose the **Language**.
4. Write the justification in Markdown: **Description (source → target)** and, for the way back, **Reciprocal description (target → source)**. Save.

The link shows on the target's **Incoming links** too.

Background: [Related items]({{ '/user-manual/master/items' | relative_url }}#related-items).

## Correct an artist, a dynasty or a credit

Each of these exists twice: the **line** the site prints, and the **link** that indexes and browse pages use. Correct the one that is wrong.

| What is wrong | Where to correct it |
|---|---|
| The artist or dynasty line on the item sheet | The item's translation, **Artist** or **Object Details → Dynasty** ([Correct an item's text](#correct-an-items-text)). |
| The item is missing from an artist's or a dynasty's page | The item's **Origin** tab: **Attach** the artist or the dynasty. |
| The artist's own record (name, period of activity, birth and death) | **Shared Data → Artists**, open the artist, **Edit**. |
| The dynasty's own text | **Shared Data → Dynasties**, open the dynasty, **Translations** tab, **Edit** on the language's row. |
| The "text by" or "translated by" line | The item's translation, **Contributors**, the **…, as printed** field. |
| An exhibition's curator or photographer credit | The collection's **Contributors** tab. |

Background: [Texts and links stay apart]({{ '/user-manual/master/items' | relative_url }}#texts-and-links-stay-apart), [Reference data]({{ '/user-manual/master/reference-data' | relative_url }}).

## Know when your change will show

Your change is saved in the inventory at once, but a website shows it only after the team has exported, published and propagated its data. So:

1. Open the record again: the view page shows what was saved.
2. Tell the team which sites your edits concern, and when they are ready to go out.
3. After the next release, check the page on the site. If the change is missing, send the team the record's legacy code or UUID (in its folded **System Information** section) and the page where you expected it.

A changed copyright line on a picture is the one change that shows without waiting.

Background: [From the panel to the website]({{ '/user-manual/master/publishing-cycle' | relative_url }}).
