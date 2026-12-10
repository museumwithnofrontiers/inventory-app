---
layout: default
title: Site families
parent: User Manual
nav_order: 2
has_children: true
permalink: /user-manual/sites/
---

# Site families

Each website is built by one **exporter**, and sites built by the same exporter form a **family**. Each page below gives the recipes for its family's sites, the panel records the sites are built from, and the settings that live outside the panel. The [master manual]({{ '/user-manual/master/' | relative_url }}) explains the background common to every site.

| Family | Sites | Built from |
|---|---|---|
| [Thematic galleries]({{ '/user-manual/sites/dxa-gallery' | relative_url }}) | 37 galleries (Carpets, Ceramics, Amulets…) | one **gallery** collection each |
| [Thematic exhibitions]({{ '/user-manual/sites/dxa-exhibition' | relative_url }}) | 6 exhibitions (Water in Islam, The Use of Colours in Art…) | one **exhibition** collection and its themes each |
| [Discover Islamic Art]({{ '/user-manual/sites/islamicart' | relative_url }}) | the site and 19 mini-sites | the Discover Islamic Art projects; an exhibition per mini-site |
| [Discover Baroque Art]({{ '/user-manual/sites/baroqueart' | relative_url }}) | the site and 8 mini-sites | the Discover Baroque Art project; an exhibition per mini-site |
| [Sharing History]({{ '/user-manual/sites/sharinghistory' | relative_url }}) | the site and 10 mini-sites | the Sharing History project; an exhibition per mini-site |
| [Explore]({{ '/user-manual/sites/explore' | relative_url }}) | Explore with MWNF | the Explore collection tree |
| [Travels]({{ '/user-manual/sites/travels' | relative_url }}) | the Exhibition Trails | the Travels collection tree |
| [Galleries hub]({{ '/user-manual/sites/galleries' | relative_url }}) | the list of all galleries | the Galleries root and the MWNF Galleries project |
| [Books]({{ '/user-manual/sites/publications' | relative_url }}) | MWNF Books | every publication |
| [Global search]({{ '/user-manual/sites/search' | relative_url }}) | the search site | the items every other site shows |

## Settings that are not in the panel

The inventory keeps content, and one flag on a collection: **Draft**, not ready for the sites ([Collections]({{ '/user-manual/master/collections' | relative_url }}#draft)). A site's own settings live elsewhere:

- **The instance files**, one per site, in the inventory repository (`scripts/exporters/instances/<site>.json`). They say which collection or project a site is built from, which partners a mini-site credits, and they keep the site configuration that came from the legacy databases: a gallery's banner and home picture, an exhibition's subtitle, About text and logos, Explore's home page and itinerary settings. Part of each file is written from legacy by the import and must not be edited by hand.
- **The website repositories**, one per site: the labels and menus, the About and Credits pages, the colours and layout.

The **development team** changes both, through a reviewed pull request. If you need one of these settings changed, ask the team and say which site and which setting. Each family page lists the settings an editor is most likely to look for.

## Page addresses

Every page of every site has an address you can copy and share. It reads the same way on every site:

`https://museumwithnofrontiers.github.io/islamicart/#/fr/item/ataifor-bowl-9b4f89d0`

- **The language** comes first (`fr`). Opened by someone else, the page shows in that language if the site offers it. Choosing another language changes this part only.
- **The page** follows: `item` for an object, `partner` for a museum or institution, `exhibition` for an exhibition, and so on.
- **A record** is named by its name in that language (`ataifor-bowl`) and a short code from its inventory id (`9b4f89d0`). Only the code finds the record. Renaming a record in the panel changes the name in its address, and the old address still opens it.
- **A filter** on a list (a partner, a period, a theme) is in the part after `?`. The periods are `from` and `to`.

Addresses copied before, from the sites or from legacy, keep working: the site opens the page they point to and shows its current address. The rules are in [ADR 009]({{ '/adr/009-site-addresses' | relative_url }}).
