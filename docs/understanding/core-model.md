---
layout: default
title: Core Model
parent: Understanding the Inventory
nav_order: 2
---

# Core Model

{: .no_toc }

This page explains the main Inventory concepts: what each record represents, what it holds, and how records relate. It is written for content owners, validators and developers alike.

1. TOC
   {:toc}

---

## Principles

- **One record, many uses.** An object is one Item. It can appear in a project collection, an exhibition, a gallery theme, an itinerary and a related-content link without being copied.
- **Text lives in translations.** A record keeps shared facts (type, owner, dates, coordinates, relations). Its readable text lives in translation records, one per language and, for the main entities, per context.
- **Content, not presentation.** The Inventory holds content and its structure. How a website shows it is decided by that website's exporter and viewer, and a site's own settings live in its instance file under `scripts/exporters/instances/`.
- **Legacy identity is kept.** An imported record keeps its legacy key in `backward_compatibility`, for comparison with legacy; no exporter or website logic reads it.

[Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) explains what belongs in the Inventory, and what the importer, the exporters and the websites are each for.

## Item

An Item is the central content unit: something that can be described, illustrated, grouped, linked and published.

| Type | Meaning |
|---|---|
| `object` | A movable work held by a museum. |
| `monument` | A building, an archaeological site or an architectural location. |
| `detail` | A part of another Item shown on its own, usually of a monument: a portal, a mihrab, a ceiling. |
| `picture` | One picture of an Item, with its own caption, as a child Item. |

An Item holds:

- `type` and `internal_name`;
- `draft`: the Item is not ready for any site (see [Drafts](#drafts));
- `partner_id`: the Partner that owns or provides it (optional);
- `country_id` and `project_id` (optional);
- `collection_id`: its primary Collection (optional);
- `parent_id` and `display_order`: Items form a tree, such as a monument, its details and their pictures, ordered among siblings; a complex's parts are monuments under the complex's own monument Item (see Explore monuments below);
- `start_date` and `end_date`: the dating, as years;
- `latitude`, `longitude` and `map_zoom`;
- `owner_reference` and `mwnf_reference`: the holder's inventory number and the MWNF catalogue reference;
- `backward_compatibility`.

Related records: Item Translations, Item Images, Item Documents, Links, Tags, Artists, Dynasties, Timeline Events, Publications, Visit Information, the Collections it is placed in, and Item Links to other Items.

### Item Translation

An Item Translation holds the Item's text in one language and context. One table serves all four item types; a column a type does not use stays empty. Nothing is copied from one column to another to fill it.

- Names and description: `name`, `alternate_name`, `original_name`, `description`, `short_description`.
- Sheet fields: `type` (the kind of work, as written), `holder`, `holder_original_name`, `owner`, `initial_owner`, `dates`, `location`, `region`, `dimensions`, `binding_desc` (an object's binding, as written), `materials`, `dynasty`, `place_of_production`, `method_for_datation`, `method_for_provenance`, `provenance`, `obtention`, `bibliography`, `history`, `keywords`, `archival_reference`, `catalogue_references`, `image_rights`, `external_sources`, `notice`, `external_notice`.
- Creator lines, as the sheet prints them: `artist`, `artist_period_of_activity`, `artist_birth_date`, `artist_birth_place`, `artist_death_date`, `artist_death_place`, `workshop`, `scribe`, `patrons`, `architects`. They sit next to the Artist links; neither is derived from the other.
- Editorial credits, in two forms: the credits list, the Author records credited per role and in order (`item_translation_author`: `author`, `text_copy_editor`, `translator`, `translation_copy_editor`), and the credit lines as written (`author_credit`, `copy_editor_credit`, `translator_credit`, `translation_copy_editor_credit`). The credits list is the only link to Authors.
- `draft`: this text is not ready for any site, while the Item's other texts can be.
- `extra`: legacy data with no column (see [`extra`](#extra)).

[Item types and their translation columns]({{ '/models/item-types' | relative_url }}) shows which columns each type uses.

### Item Link

An Item Link is a directed relationship from a source Item to a target Item, in a Context. Its `display_order` places it among the source's related Items in that Context, from 1 (0: not ordered); the importer writes the order legacy listed them in. Every exporter lists related Items in that order, then by name, then id. Its translations carry the readable explanation in each language: `description`, and `reciprocal_description` for the opposite direction. The meaning of the relationship is carried by these texts; there is no fixed list of link kinds. Both Items reach the link: one as an outgoing link, the other as an incoming one.

## Partner

A Partner is an institution or person that owns or provides content.

| Type | Meaning |
|---|---|
| `museum` | A museum or gallery. |
| `institution` | A cultural or academic body other than a museum. |
| `individual` | A person. |
| `school` | A school. |

A Partner holds:

- `country_id`, `latitude`, `longitude`, `map_zoom`;
- `project_id`: the project the partner record belongs to (optional);
- `monument_item_id`: the monument Item that is the partner's building, when the source gives one;
- `category`: the Sharing History partner category, one of `museums`, `archives`, `culturalheritageauthorities`, `libraries`, `universities`, `others`; empty for other partners;
- `featured`: the Portal's own selection of partners;
- `city`: the city as one value for every language; each translation also has its own `city_display`.

Related records: Partner Translations (name, `also_known_as`, description, address and institutional contact fields, per language and context), Partner Contacts (contact persons with name, title, e-mail, phone and fax, in order, independent of language), Partner Images, Partner Logos, Links, Visit Information, the Items it owns, and its participations in Collections.

## Collection

A Collection is a virtual grouping. It represents an editorial structure, never physical ownership: a project's content, an exhibition, a gallery and its themes, a trail, an itinerary, a country, a region, a location.

| Type | Typical use |
|---|---|
| `collection` | A general grouping, such as a project's root collection. |
| `exhibition` | A curated exhibition. |
| `gallery` | A thematic gallery. |
| `theme` | A theme of an exhibition or gallery. |
| `subtheme` | A theme nested in a theme. |
| `exhibition trail` | A Travels trail. |
| `itinerary` | A route. |
| `location` | A city or place. |
| `region` | A region. |

A Collection holds:

- `type`, `internal_name`, `display_order`;
- `parent_id`: Collections form trees of any depth;
- `language_id` and `context_id`: the default language and context in which the collection is presented; they do not restrict which translations exist;
- `purpose`: the structural role of a marker collection (below);
- `draft`: the collection is not ready for any site (see [Drafts](#drafts));
- `country_id`, `latitude`, `longitude`, `map_zoom`;
- `cover_item_id`: the item the collection's cover shows: a theme's cover picture, or the object or monument a gallery's or exhibition's banner shows;
- `cover_image_id`: the collection image the cover shows, when the cover is not an item's picture: it can belong to another collection, as when a Travels itinerary shows one of its locations' pictures, which is referenced, not copied;
- `days`: an itinerary's number of days;
- `extra` and `backward_compatibility`.

Related records: Collection Translations (`title`, `subtitle`, `description`, `introduction`, `quote`, `bibliography` (the entries as written, a blank line between two), `duration`, `cover_caption`, `url`, per language and context), Collection Images, Contributors, Links, Visit Information, Publications, related countries (ordered), and related Collections. A related Collection has a kind: `location`, `territory`, `theme`, `additional_region` or `historical_background`.

Example trees:

- Explore: the Explore root, then its themes, countries and itineraries sections, then regions, locations and monuments.
- Travels: the Travels root, then trails, itineraries, locations and monuments.
- Thematic Galleries: the galleries root, then galleries, themes and the Items placed in them.

### Collection purpose

Most collections have no `purpose`. It is set only on the marker collections that anchor a section of a website, and on the National Context overlays. Exporters and websites find a section through its purpose; `backward_compatibility` is informational.

| Purpose | Role |
|---|---|
| `exhibitions-root` | Parent of a project's virtual exhibitions. |
| `artistic-introduction-root` | Parent of the Artistic Introduction tree (Islamic Art). |
| `historical-background-root` | Parent of the general Historical Background essays (Sharing History). |
| `topics-root` | Parent of the Historical Background "Read more" topics (Sharing History). |
| `historical-profiles-root` | Parent of the per-country Historical Profiles (Sharing History). |
| `galleries-root` | Parent of the thematic galleries. |
| `travels-root` | Parent of the Exhibition Trails (Travels). |
| `explore-root` | The Explore website: parent of its three section roots. |
| `explore-themes-root`, `explore-countries-root`, `explore-itineraries-root` | Parents of the Explore sections. |
| `national-context` | A National Context overlay. It can occur many times. |

A `*-root` purpose is unique per context. The importer sets the purpose when it creates a marker collection.

### Items in a collection

An Item relates to Collections in two ways, which can coexist:

1. **Primary collection**: the Item's `collection_id`. One Collection holds many Items directly.
2. **Placement**: a `collection_item` record (`CollectionItem`) that places the Item in another Collection. An Item has at most one placement per Collection.

A placement holds:

- `display_order`: its place in the collection; the panel reorders the list by dragging;
- `variant_order`: the variant number at that place, when the legacy page showed several images of one Item at one place;
- `parent_variant_order`: for a detail view shown under another image of the same Item, the variant it belongs to at the same `display_order`;
- `picture_item_id`: the picture the placement shows;
- `curator_selected`: the curator's flag; empty when the source does not say.

A placement has its own translations (`CollectionItemTranslation`), one per language, because the same Item can carry different texts on two themes: `title` (a detail view's name), `description`, `curator_justification`, `partner_justification`, `justification`, `caption`, and the caption fields `item_name`, `item_date`, `item_location`, `item_museum`, `item_dynasty`, `item_artist`, `item_material`. The panel edits them on the placement's page, opened from the collection's Items list with **View appearance**.

On Explore, legacy grouped a location's records under its own monument numbers. The model says the same with Items (pass 10, M2); the placement carries nothing more. The importer writes what legacy knows of each Explore monument into the model's own columns: its coordinates onto the Item when it has none and its Explore monuments agree, its museum as the Item's Partner when it has none, and the Item as the museum's building (`monument_item_id`) when the Partner has none. A group of records under one number is one of three things:

- **One monument recorded several times** (an Islamic Art monument and its Exhibition Trails record): the Items are linked to each other in the Explore context, both ways (Item links), as is an Explore Item with its museum's building when that is another Item.
- **A complex** (840 Haram al-Sharif, 1747 Yıldız Palace): the records are distinct parts of one place. The complex's own Explore record is a monument Item of its own (its name, position and period as legacy Explore has them), and its parts are that Item's children (`parent_id`, `display_order`), whichever family they come from. Only the complex's own Item is placed in its location, themes and filters. A part keeps its own texts, position and partner, and still ships in its own family. Only details and pictures follow a draft parent; a complex's parts do not, and a part whose complex is a draft ships without its `parent_id`.
- **The stops of a whole** (Fahs: the Virtual Museum record 34 and the Exhibition Trails stops III:2:a–d): several Explore monuments each list one record of their own beside a shared one. The shared record is the parent of the stops; each Explore monument stands for its own stop.

A group is a complex when one source lists two or more of its records in it: two Virtual Museum or two Sharing History monuments of one project, or two Exhibition Trails stops at one location of one itinerary. A record two candidate complexes both list is left out of that test, since legacy lists a neighbouring Travels stop under some monuments. A record is a whole when two or more Explore monuments list it beside exactly one record of their own, those own records being stops at one place. The rules find 11 complexes in legacy (303, 331, 529, 767, 774, 791, 840, 1081, 1264, 1425, 1747), with 53 parts, and 4 wholes (Fahs, the norias of Hama, Sidi Boumediène, Sidi Okba) with 14 stops (`scripts/importer/src/importers/phase-06/explore-complexes.ts`).

A monument of an Explore location is its main record, that record's parts, and the location's records linked to it directly in the Explore context (no transitive closure). The main record is the first record not yet grouped: parents first, then Exhibition Trails, Virtual Museum, Sharing History and Explore's own records, then in membership order (`scripts/exporters/shared/explore-monuments.mjs`). An itinerary's stop stands in the itinerary's location whose monuments hold its record.

Some groupings are legacy errors that the code does not fix; they are left for the curators (pass 10, M2):

- Jerusalem: Explore monuments 841, 847, 861 and 868 each list the next Travels stop of the Haram's location beside their own. Those stops stay records of their own monuments; the extra listing should go in legacy or be corrected in the panel.
- 1425 ("Dam"): legacy lists the Virtual Museum records of Beni Isguen (the town, ISL dz 27) and of the Beni Isguen dam (ISL dz 30) under one monument named "Dam", so the rule makes the town a part of the dam. A curator should rename the complex or move the town out of it.

### Partners in a collection

A Partner participates in a Collection through a `collection_partner` record. It holds:

- `collection_type`: the kind of link, `collection`, `gallery` or `exhibition`; a Partner can be linked to the same Collection in more than one way. A project's partners are the `collection` rows on its root collection, the collection of the project's context that has no parent, and the panel edits them. `project`, the importer's former link to a project's root, is no longer written (pass 10);
- `level`: `partner`, `associated_partner`, `minor_contributor` (a project's three tiers) or `material_provider` (a thematic gallery's "other contributor");
- `visible`: whether the collection's partner lists show this partner;
- `parent_partner_id`: the partner that an associated museum or institution belongs to.

### Contributor

A Contributor is a credit attached to a Collection, with translations per language and context (name, description, link), images, an order and a `visible` flag. Its `category` says what it did:

- the collection credits: `author`, `source_text_author`, `prepared_by`, `curated_by`, `exhibition_credits`, `local_coordinator`, `local_team`, `photo_by`;
- the thematic galleries' contributor categories: `in_cooperation_with`, `on_the_occasion_of`, `main_contributors`, `with_the_support_of`.

## Drafts

A draft is a record that is not ready for any website. Three flags exist:

- `items.draft`: no exporter ships the Item, its details or its pictures, nor any reference to it.
- `item_translations.draft`: the text does not ship; the Item ships with its other texts.
- `collections.draft`: the Collection and every Collection under it ship nowhere.

The API and the MCP server return drafts with their flag. The panel starts a new Item, Item text or Collection as a draft. The importer creates records as legacy shows them: a hidden legacy exhibition or an inactive Explore theme imports as a draft collection.

The Inventory does not decide whether a project or a partner appears on a site. Each site's exporter decides what it publishes from its own scope and instance file.

## Project

A Project is a content initiative under which Items and Collections are produced. It holds:

- `internal_name` and translated names;
- `launch_date`: the date MWNF started the work;
- `site_url`, `related_database_url`, `artistic_introduction_url`: the project's legacy public pages;
- `copyright`;
- `language_id` and `context_id`: the project's default language and its Context.

An imported legacy project creates three records with the same `backward_compatibility`: a Project, its Context and its root Collection.

## Context

A Context names the audience or editorial use a text is written for. It is not a language: language answers "which language?", context answers "for which use?". Examples are the default context, a project's context, Explore, Travels and a gallery's context.

One Context is the default (`is_default`). The default language and the default context together give the fallback translation; the panel shows and filters which records have it.

## Language and Country

A Language is identified by its ISO 639-3 code in lower case, used as its primary key (`eng`, `fra`, `ara`). A Country is identified by its ISO 3166-1 alpha-3 code in lower case (`egy`, `fra`, `mar`). Where a two-letter code is needed, such as in a website's URLs, it is derived from the ISO code. The legacy two-letter code kept in `backward_compatibility` is not used for that, since legacy codes are not all ISO.

Language names are Language Translations: a language's name as displayed in another language (`display_language_id`). Country names are Country Translations, per language. Neither has a context.

## Translations

The translated entities and their dimensions:

| Translation | Language | Context |
|---|---|---|
| Item, Partner, Collection, Contributor, Publication, Author | yes | yes |
| Collection placement, Item Link, Timeline, Timeline Event, Publication Edition, Glossary, Dynasty, Project, Image | yes | no |
| Language, Country | yes | no |

A record can have one translation per language (and context, where it applies). For example, an Item can have an English text in the default context, an English text in the Explore context and a French text in the default context.

## Publication

A Publication is a work MWNF or a partner published: an exhibition-trail guide, a virtual-museum catalogue, an educational guide, a gallery book.

- `category`: `exhibition-trail`, `virtual-museum`, `educational`, `gallery` or `other`.
- `status`: `published` or `in-preparation`.
- `project_id`, `country_id` (the country it is about), `language_id` (its main language), `backward_compatibility` (`mwnf3:bookbase:{id}`).
- **Translations**, per language and context: `title`, `subtitle`, `description`, `introduction`, the credit lines as printed (`author_credit`, `photography_credit`, `coordination_credit`) and a `note`. Credits are text, not Author records.
- **Editions**: each published version in one language, with `format` (`print`, `print-on-demand`, `ebook`), `edition`, `publish_year`, `isbn`, `publisher` (text, not a Partner), page, image and plan counts, `dimensions`, `binding` and `visible`. An edition's shop links are Links.
- **Edition texts**: an edition whose page prints texts of its own, not its publication's, has its own translation in its language (Publication Edition Translation), with the fields of a publication translation, `note` included, as written; a field it leaves empty is empty on that edition's page. The panel edits them in the edition's Texts tab.
- **Images**: covers and sample pages; a cover can name its edition.
- **Documents**: an edition's `sample` and `credits` PDFs, served publicly at `/doc/{uuid}.pdf`.
- **Relations**: the Collections it accompanies, the Items it cites outside those collections (an Item reached through a linked collection is not stored twice), and Tags for its subjects, themes and target readers.

Reading a publication needs `view data`; changing it needs the data permissions.

## Visit Information

Visit Information says how to visit a place. It belongs to exactly one owner, a monument Item, a Collection (a travel location) or a Partner, and exists per language and context. It holds how to reach the place, opening hours, contact, address and institution, practical information, phone, fax, e-mail and website, each as written. The panel edits it in a Visit information tab on the item, the collection and the partner.

## Links

A Link is a web resource owned by an Item, a Collection, a Partner or a Publication Edition. Its `type` is `video`, `audio`, `document`, `website`, `shop`, `catalogue`, `further_reading` or `virtual_visit`. It holds a URL, a title, a description, an optional language and order, and related-content fields (`authors`, `category`, `resource_type`, `location`, `country_code`, `further_reading`) as the source wrote them. Audio and video media are Links.

## Tag

A Tag is a label with an optional `category` (such as material or keyword) and an optional language. Tags are attached to Items, Item Images, Collection Images and Publications. A publication's region (legacy Books' Tyrol, Sicily) is a tag of category `region`. The API can select Items that have all of a set of tags or any of them.

## Images and documents

An image enters through an upload, becomes an Available Image (a pool of processed images not yet assigned), and is then attached to a record:

- Item Images;
- Partner Images, Partner Logos and Partner Translation Images (imagery for one partner translation);
- Collection Images;
- Contributor Images;
- Timeline Event Images;
- Publication Images.

Attached images are ordered by `display_order`. An image holds `alt_text`, `copyright` (the text burned on it), `photographer` and `credit`. An Item Image or a Collection Image can also name the `language` it is made for, such as a Travels trail's cover and map or an itinerary's sketch, which legacy keeps as one file per language; an image with no language, the common case, serves every language. A site shows a record's images in the page language, and falls back by whole record when the record has none there. The attach and detach swaps carry the language through the Available Image. Its captions per language are Image Translations (caption, name, date, museum, location, copyright, photographer). An attached image can be detached back to the pool.

Each imported picture of an object, monument or detail is also a child Item of type `picture`, so every picture has its own identity and caption; the first picture is also attached directly to the parent Item.

Item Documents are files attached to an Item, such as PDFs, with a language, title and order.

## Glossary

A Glossary entry is a specialised term. It has definitions per language (Glossary Translations), spellings per language (Glossary Spellings), and synonyms (links to other entries). A spelling is linked to the Item, Collection, Timeline Event and Dynasty translations whose text contains it, so a site can recognise and explain the term. `php artisan glossary:bulk-resync` recomputes these links.

## Timeline

A Timeline groups Timeline Events, for a country and optionally a Collection. Its translations (Timeline Translations, per language, no context) hold its display `title` and `subtitle` where it has them, and its `bibliography` as written, one entry after the other with a blank line between two. A Timeline Event holds its years (AD and AH), dates and order, translations (name, description, date texts), images, and links to the Items that illustrate it.

## Author, Artist, Dynasty

- **Author**: a person credited for a text (name parts, translated curriculum per language and context). Item and Dynasty translations link to Authors in four roles: author, text copy editor, translator, translation copy editor.
- **Artist**: a person who made an Item (name, places and dates of birth and death, period of activity), linked to Items. Artists are editorial records created in the panel.
- **Dynasty**: a historical period with AH and AD bounds and translations, linked to Items.

## `extra`

Several tables have an `extra` JSON column. It holds legacy data the model has no column for, so that nothing is lost: display text goes in translation columns, structure in relations, the legacy key in `backward_compatibility` and site configuration in the instance files, and `extra` keeps only what fits none of them. The keys are registered in `scripts/importer/EXTRA.md`, and the [Extra census]({{ '/models/extra-census' | relative_url }}) measures them.

## Identifiers

- Every record has a UUID primary key, except Language and Country (their ISO code) and User (an integer).
- `internal_name` is a stable label for editors in the panel. The public name lives in translations.
- `backward_compatibility` stores the legacy key of the row an imported record comes from, in the form `{schema}:{table}:{key parts}`. Records created in the panel usually leave it empty. See [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}) for the patterns.

Item, Glossary and several translation models delete their dependent rows in one transaction, so a deletion never leaves partial data behind.

## Legacy concepts

| Legacy concept | Inventory concept |
|---|---|
| Object rows | Item of type `object`, with Item Translations. |
| Monument rows | Item of type `monument`, with Item Translations. |
| Monument details | Item of type `detail`, child of the monument Item. |
| Object, monument and detail pictures | Child Items of type `picture` with their Item Images; the picture legacy showed first (the lowest-numbered) also on the parent. |
| Museums, institutions, schools | Partners. |
| Projects | Project, Context and root Collection. |
| Exhibitions, galleries, themes, subthemes | Collections in a tree, with placements. |
| Trails, itineraries, countries, regions, locations | Collections in a tree. |
| Related-item tables | Item Links or placements, depending on the meaning. |
| Keywords, filters, gallery labels (the galleries' material labels included) | Tags. |
| An object's Material(s) / Technique(s) line | The translation's `materials` field, not Tags. |
| Glossary words, definitions, spellings | Glossary entries, translations and spellings. |
| HCR chronology | Timelines and Timeline Events. |
| Audio, video, catalogue and shop links | Links. |
| PDFs | Item Documents, or Publication Documents for publications. |
| Books | Publications, with editions, images and documents. |

## Further reading

- [Database Models]({{ '/models/' | relative_url }}) gives the generated field and relationship reference.
- [Management API Reference]({{ '/api/' | relative_url }}) explains authentication and access to the management API.
- [ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }}) records what goes in `extra`.
