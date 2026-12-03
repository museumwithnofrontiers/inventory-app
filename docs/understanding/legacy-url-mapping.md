---
layout: default
title: Legacy URL Mapping
parent: Understanding the Inventory
nav_order: 5
---

# Legacy URL Mapping

{: .no_toc }

The Legacy Link Resolver turns an imported record's `backward_compatibility` value into links to the legacy MWNF websites and to the legacy back-office. The panel shows these links on the Item, Collection and Partner pages, to help compare a record with its source.

1. TOC
   {:toc}

---

## How it works

The resolver (`App\Services\LegacyUrlResolver`) parses `backward_compatibility` into a schema, a table and key parts (`{schema}:{table}:{key parts}`). It then tries one rule per legacy source family, in this order: `mwnf3` items, `mwnf3` partners, `mwnf3` collections, Sharing History, Explore, Travels, Thematic Galleries. The first rule that supports the record type and the source pattern returns its links.

- A rule uses the record's Inventory context (its project, parent Collection, parent Item, country or placements) only where the URL needs it.
- A record with no valid `backward_compatibility` gets one diagnostic: legacy links unavailable.
- A pattern no rule supports gets one diagnostic: legacy rule missing.

Hosts, the back-office host, the language map, exhibition folders and gallery hosts are configuration, in `config/legacy.php`, not code.

## Result types

Each link carries a confidence:

| Confidence | Meaning |
|---|---|
| `exact` | `backward_compatibility` holds every part the URL needs. |
| `inferred` | The URL also uses Inventory context, or points to the parent page that shows the record. |
| `requires_lookup` | The URL needs data that is missing: a configured host or folder, a parent record, a country. |
| `unsupported` | Legacy has no page for this record. |

The panel shows the confidence and the rule's note with each link, so a reviewer sees the uncertainty.

## Link types

| Type | Use |
|---|---|
| `public` | Opens the legacy public website. |
| `backoffice` | Opens the record in the legacy back-office. |
| `source` | Opens a related legacy source page. |
| `diagnostic` | Explains why no URL can be built. |

A record can have several public links. An `mwnf3` object placed in thematic galleries has its project page and one page per gallery or exhibition it appears in.

## Back-office links

The back-office host is `https://virtual-office.museumwnf.org`. It is private and needs VPN access. Back-office links take the form `?section={section}&edit={level};{key parts}&`, the parameters of the Virtual Office router, for example `?section=database/dba_objects&edit=1;ISL;eg;Mus01;1&`.

## Language

Inventory languages are ISO 639-3 codes (`eng`, `fra`, `spa`). Legacy URLs use two-letter codes (`en`, `fr`, `es`). The resolver takes the language asked for and:

1. keeps a two-letter code as given;
2. otherwise maps it through `config/legacy.php` (`eng`, `fra`, `deu`, `spa`, `ita`, `por`, `ara`);
3. otherwise uses the language's `backward_compatibility`;
4. otherwise uses `en`, which is also the default.

## Public hosts

| Source | Host |
|---|---|
| `mwnf3` projects `ISL`, `IAM`, `EPM`, `DCA`, `DGA`, `AMU`, the gallery projects and the exhibition projects | `https://islamicart.museumwnf.org` |
| `mwnf3` projects `BAR`, `AMA`, `AMT` | `https://baroqueart.museumwnf.org` |
| Sharing History | `https://sharinghistory.museumwnf.org` |
| Explore | `https://explore.museumwnf.org` |
| Travels | `https://travels.museumwnf.org` |
| MWNF Portal | `https://museumwnf.org` |
| Thematic exhibitions | `https://exhibitions.museumwnf.org`, one folder per exhibition |
| Thematic galleries | One host per gallery, such as `https://amulets.museumwnf.org` |

A project with no configured host gives a `requires_lookup` diagnostic.

## Rules

### `mwnf3` items

| Source table | Public link |
|---|---|
| `objects`, `monuments` | `exact`: `database_item.php?id={type};{project};{country};{holder};{number};{lang}` on the project's host, plus a page per thematic gallery or exhibition that places the Item. |
| `objects_pictures`, `monuments_pictures` | `inferred`: the parent object or monument page. |
| `monument_details`, `monument_detail_pictures` | `inferred`: the parent monument page, which shows the details. |
| `exhibition_custom_pictures`, `exhibition_page_image_details` | `inferred`: the exhibition pages that place the picture; `unsupported` when nothing places it. |

### `mwnf3` partners

| Source table | Public link |
|---|---|
| `museums`, `institutions` | `inferred`: `pm_partner.php?id={code};{country}&type={museum or institution}&theme={project}`. The project comes from the Partner, or from one of its Items; without one, `requires_lookup`. |
| `schools` | `unsupported`: the legacy sites have no school pages. The back-office link is exact. |

### `mwnf3` collections

| Source table | Public link |
|---|---|
| `projects` | `exact`: the project's landing page, for the projects that had a site of their own; otherwise `unsupported`. |
| `exhibitions` (root) | `exact`: the project's list of virtual exhibitions, when configured. |
| `exhibitions` | `exact`: the exhibition's entrance, when its folder is configured. |
| `exhibition_themes`, `exhibition_pages` | `exact`: `exhibition.php?theme={position}&page={position}`; legacy addresses themes and pages by position. `requires_lookup` without the parent records. |
| `artintro`, `artintros`, `artintro_themes`, `artintro_pages` | The artistic introduction and its pages (`page.php?theme=…&page=…`), in the same way. |

### Sharing History

| Source table | Public link |
|---|---|
| `sh_objects`, `sh_monuments` | `exact`: `database_item.php?id={type};{project};{country};{number};{lang}`. |
| `sh_object_images`, `sh_monument_images` | `inferred`: the parent page. |
| `sh_projects` | `exact`: the Sharing History landing page. |
| `sh_exhibitions`, `sh_exhibition_themes`, `sh_exhibition_subthemes` | `exact`: the exhibition, theme and subtheme pages; the root resolves to the virtual exhibitions page. |
| `sh_national_context_exhibitions` | `inferred`: the parent exhibition page. |
| `sh_project_about_historical_background`, `sh_project_about_topics` | The Historical Background and "Read more" pages; each root resolves to its list page. |
| `sh_countries_historicalbackground`, `sh_countries_historicalbackground_pages` | The historical profile of a country (`hb_result.php`) and its pages; a profile with no country is the general one. |
| `sh_partners` | `inferred`: `pm_partner.php?id={code};{country}&shpro=AWE&`, the country from the Partner. |

The legacy site shows the AWE project only. A collection of another Sharing History project gets an `unsupported` public link and keeps its back-office link.

### Explore

| Source table | Public link |
|---|---|
| `thematiccycle` | `exact`: `/themes/t-{id}`. |
| `country` | `exact`: `/countries/c-{country}`. |
| `location` | `inferred`: `/countries/c-{country}/l-{id}`, the country from the parent Collection. |
| `itinerary` | `inferred`: `/itineraries/c-{country}/i-{id}`. |
| `monument` (Item) | `inferred`: `/countries/c-{country}/l-{location}/m-{id}`, from the Item's location Collection and its country. |
| `monument_picture` (Item) | `inferred`: the parent monument page. |
| `root` | `inferred`: the Explore home page. |

### Travels

| Source table | Public link |
|---|---|
| `trail` | `exact`: `travel_et_trailDetail.php?id={theme};{country};{trail};{lang}&fl=its`. |
| `itinerary` | `exact`: `travel_et_itenary.php?id={theme};{country};{itinerary};{lang};{trail}&fl=des`. |
| `location`, `monument`, `monument_picture` | `inferred`: the itinerary page that lists them. |
| `root` | `inferred`: the Travels home page. |

### Thematic Galleries

| Source table | Public link |
|---|---|
| `thg_gallery` | `exact`: the gallery's or exhibition's landing page, when its host or folder is configured; otherwise `requires_lookup`. |
| `theme` | `exact`: `{landing}/theme/{theme}`. |
| `galleries_root`, `exhibitions_root` | `inferred`: the galleries and exhibitions home pages. |

## Examples

| `backward_compatibility` | Public result |
|---|---|
| `mwnf3:objects:ISL:eg:Mus01:1` | `https://islamicart.museumwnf.org/database_item.php?id=object;ISL;eg;Mus01;1;en` |
| `mwnf3:monuments:BAR:pt:Mon11:23` | `https://baroqueart.museumwnf.org/database_item.php?id=monument;BAR;pt;Mon11;23;en` |
| `mwnf3_sharing_history:sh_objects:awe:at:26` | `https://sharinghistory.museumwnf.org/database_item.php?id=object;awe;at;26;en` |
| `mwnf3_travels:trail:IAM:pt:1` | `https://travels.museumwnf.org/travel_et_trailDetail.php?id=IAM;pt;1;en&fl=its` |
| `mwnf3_travels:itinerary:IAM:pt:1:I` | `https://travels.museumwnf.org/travel_et_itenary.php?id=IAM;pt;I;en;1&fl=des` |
| `mwnf3_explore:country:eg` | `https://explore.museumwnf.org/countries/c-eg` |
| `mwnf3_thematic_gallery:thg_gallery:47` | `https://exhibitions.museumwnf.org/the_use_of_colours_in_art/en` |
| `mwnf3:museums:Mus01:eg`, project `ISL` | `https://islamicart.museumwnf.org/pm_partner.php?id=Mus01;eg&type=museum&theme=ISL` |
| `mwnf3_sharing_history:sh_partners:at_01`, country `at` | `https://sharinghistory.museumwnf.org/pm_partner.php?id=AT_01;at&shpro=AWE&` |

| `backward_compatibility` | Back-office result |
|---|---|
| `mwnf3:objects:ISL:eg:Mus01:1` | `https://virtual-office.museumwnf.org/?section=database/dba_objects&edit=1;ISL;eg;Mus01;1&` |
| `mwnf3:monuments:BAR:pt:Mon11:23` | `https://virtual-office.museumwnf.org/?section=database/dba_monuments&edit=1;BAR;pt;Mon11;23&` |
| `mwnf3_sharing_history:sh_objects:awe:at:26` | `https://virtual-office.museumwnf.org/?section=sh/sh_objects&edit=1;AWE;at;26&` |
| `mwnf3_travels:trail:IAM:pt:1` | `https://virtual-office.museumwnf.org/?section=travel/trails&edit=1;IAM;pt;1&` |
| `mwnf3_thematic_gallery:thg_gallery:47` | `https://virtual-office.museumwnf.org/?section=thg/thg_galleries&edit=1;47&` |
| `mwnf3:museums:Mus01:eg` | `https://virtual-office.museumwnf.org/?section=database/museum&edit=1;Mus01;eg&` |

## Further reading

- [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}) lists the `backward_compatibility` patterns the importer writes.
- [Validation Guide]({{ '/understanding/validation-guide' | relative_url }}) uses these links to compare records with legacy.
