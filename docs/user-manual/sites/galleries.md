---
layout: default
title: Galleries hub
parent: Site families
grand_parent: User Manual
nav_order: 8
---

# Galleries hub
{: .no_toc }

The galleries hub, the site that lists every thematic gallery and the museums of the galleries, is built by the **galleries** exporter. Each gallery is a separate site ([Thematic galleries]({{ '/user-manual/sites/dxa-gallery' | relative_url }})); the hub shows the list of galleries, the partner directory, and the objects and monuments of the *MWNF Galleries* project that the directory's museums hold.

1. TOC
{:toc}

## Common tasks

Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)). Other tasks every site shares are in [Everyday tasks]({{ '/user-manual/master/everyday-tasks' | relative_url }}).

### Rename a gallery in the list

1. Open the gallery: **Inventory → Browse collection tree** → **Galleries** → the gallery.
2. **Translations** tab, **Edit translation** on the language's row, correct the **Title** (a one-line field), then **Save changes**.

The list is sorted by the English title, so changing it can move the gallery in the list.

### Correct a museum's texts or pictures

1. Find the museum in **Inventory → Partners**, and check its **Project** column: open the record of the *MWNF Galleries* project.
2. **Texts:** **Translations** tab, **Edit translation** on the row of your language. Correct the **Name**, **Also known as**, **Description** or the address and contact lines, then **Save changes**.
3. **Pictures:** **Images** tab. Upload the new picture to **Available Images** first, then select **Attach image** and pick it; **Detach** takes an old picture off.

A new logo can't be added in the panel: send the file to the team.

### Add a museum to the directory

1. **Inventory → Partners → New partner**. Set **Type** to *Museum*, **Project** to *MWNF Galleries*, the **Country**, the **City** and an **Internal name**, then **Create**.
2. **Translations** tab: add a translation for each language the museum is described in, with its **Name**, **Description** and address and contact lines.
3. **Images** tab: upload the museum's pictures to **Available Images** first, then **Attach image**.
4. Its objects: each object or monument the museum lends needs **Project** *MWNF Galleries* and the museum as its **Partner**.

The museum appears in the directory, as "Affiliate", the next time the hub's data is published. Two things can't be done in the panel yet: the logo (send the file to the team) and the "Partner" level (ask the team, see below).

### Change a museum's level in the directory

The level comes from the partner's visible participation in the *MWNF Galleries* project: *Partner* shows as "Partner"; no level, or a participation that is not visible, shows as "Affiliate". You can see it on the partner's **Collection participations** tab (type **Project**), but a project participation came with the import and can't be edited in the panel. Ask the team, and say which museum and which level.

## What makes up the site

- **The galleries**: the collections of type **Gallery** under **Galleries** (purpose *Galleries root*) that have a site of their own and are not drafts.
- **The partner directory**: the museums of the *MWNF Galleries* project.
- **The objects and monuments** of the *MWNF Galleries* project that those museums hold, each with its translation in the project's context.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| A gallery's name, in each language | The gallery collection's **Translations**: **Title**. |
| The featured galleries and partners | Picked at random by the site on each visit: four galleries and three museums. Nothing in the panel changes them. |
| A gallery's picture on the hub | The website's own file, kept under the gallery. Ask the team for a new one. |
| A partner's level | The partner's visible participation in the *MWNF Galleries* project: *Partner* shows as "Partner", anything else as "Affiliate". |
| A partner's texts, logos, pictures | The partner's **Translations** and **Images**; a new logo is added by the team ([Partners]({{ '/user-manual/master/partners' | relative_url }})). |
| A museum's objects | The *MWNF Galleries* project's items that the museum holds (their **Partner**). |

## Things to know

- **The order** of the gallery list is alphabetical, by English title; a gallery without an English title comes last.
- **Hiding a gallery** from the hub: a gallery is listed when it has its own site (an instance file) and is not a draft. **Draft** on a gallery also stops that gallery's own site, so ask the team instead.
- **Featured** galleries and partners are drawn at random by the site; the partner's **Featured** box has no effect on the hub.

## Settings outside the panel

The hub's instance file (`scripts/exporters/instances/galleries.json`) names the collections whose timelines the hub shows (`timeline_collections`): a timeline appears on the hub when it is attached to one of them. They are Discover Islamic Art's main collection (its country chronologies) and Sharing History's exhibition 2, "Political Context". The object the banner shows and captions is the hub collection's **Cover item** (the *Galleries* collection under **Galleries**). The hub has no home page object. The website repository holds the banner picture, each gallery's tile picture and grid icon, the "Other Virtual Museums" pictures, and the fixed list of the old galleries.museumwnf.org addresses it redirects. The development team changes them on request.
