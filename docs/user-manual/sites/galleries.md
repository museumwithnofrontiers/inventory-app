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
| A gallery's featured flag and live date | Not in the panel: the gallery's instance file. Ask the team. |
| The home page's featured partners | Three museums at random among those whose **Featured** box is ticked on the partner; while none is ticked, among all of them. |
| A partner's level | The partner's visible participation in the *MWNF Galleries* project: *Partner* shows as "Partner", anything else as "Affiliate". |
| A partner's texts, logos, pictures | The partner's **Translations**, **Logos** and **Images** ([Partners]({{ '/user-manual/master/partners' | relative_url }})). |
| A museum's objects | The *MWNF Galleries* project's items that the museum holds (their **Partner**). |

## Things to know

- **The order** of the gallery list is alphabetical, by English title; a gallery without an English title comes last.
- **Hiding a gallery** from the hub: a gallery is listed when it has its own site (an instance file) and is not a draft. **Draft** on a gallery also stops that gallery's own site, so ask the team instead.
- **Featured** on a gallery is shipped, but the hub's home page shows galleries picked at random. Its partners come from the museums marked **Featured** (see above).

## Settings outside the panel

`scripts/exporters/instances/galleries.json` holds the hub's own banner image and the images and other settings of the galleries without a site of their own. The object the banner shows and captions is set in the exporter's code. The hub has no home page object. The grid icons and the "Other Virtual Museums" pictures belong to the website repository. The development team changes them on request.
