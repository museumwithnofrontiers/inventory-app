---
layout: default
title: Legacy Import
parent: Understanding the Inventory
nav_order: 3
---

# Legacy Import

{: .no_toc }

The importer builds the Inventory database from the legacy MWNF databases. It reads selected legacy content, transforms it, and writes it into the Inventory model. It does not copy legacy databases table by table, and it does not import website configuration as content.

1. TOC
   {:toc}

---

## What the importer does

- It reads content from the legacy databases and from reference files.
- It groups legacy rows that describe the same real-world record.
- It writes Inventory records: Items, Partners, Collections, Translations, Images, Links, Tags, Glossary entries, Timelines, Publications and the records around them.
- It records each source in `backward_compatibility`, so every imported record can be compared with its legacy row.

The importer is a Node.js tool in `scripts/importer/` (source in `src/`). It writes with SQL into the Inventory database. Its own commands:

- `import` runs the importers in dependency order; `--list-importers` prints the current list, and `--only`, `--start-at`, `--stop-at` and `--dry-run` run a part of it.
- `image-sync` copies or links the legacy image files into the application's image storage.
- `validate` tests the database connections.
- `site-config` writes the websites' configuration from legacy into the exporters' instance files. It is not part of `import`.

`scripts/import-tool/` runs the whole pipeline: it builds a complete copy locally (`stage`), then sends it to the deployed server (`ship`). After the import, `php artisan glossary:bulk-resync` links glossary spellings to the imported texts.

## Source areas

| Source | What it contributes |
|---|---|
| JSON reference files (`database/seeders/data/`) | Languages (ISO 639-3) and Countries (ISO 3166-1 alpha-3). |
| `mwnf3` | Projects, museums, institutions, schools, objects, monuments, monument details, pictures, item links, authors, dynasties, exhibitions and artistic introductions, glossary, HCR timelines, item media, books. |
| `mwnf3_sharing_history` | Sharing History projects, partners, objects, monuments, details, images, exhibitions, National Context, Historical Background, bibliography, chronology, item documents and media. |
| `mwnf3_explore` | Explore themes (thematic cycles), countries, regions, locations, monuments, itineraries, filters, images, translations and cross-references. |
| `mwnf3_travels` | Travels trails, itineraries, locations, monuments, images and translations. |
| `mwnf3_thematic_gallery` | Thematic galleries and exhibitions, their contexts, themes, item placements and texts, related items, tags, contributors and timelines. |

The legacy SQL dumps and table definitions are kept under `.legacy-database/`.

## Import sequence

The importers run in dependency order, grouped in phases. Later phases need records that earlier ones created.

| Phase | Source | What lands in the Inventory |
|---|---|---|
| 0 | JSON files, `mwnf3` | Default Context, Languages and their names, Countries and their names. |
| 1 | `mwnf3` | Projects (with their Context and root Collection), Partners from museums, institutions and schools, objects, monuments and details as Items with translations, Authors, Dynasties, Item Links, the exhibition and artistic introduction trees. |
| 2 | `mwnf3` | Object, monument and detail pictures (Item Images and picture Items), partner pictures and logos. |
| 3 | `mwnf3_sharing_history` | Sharing History projects, partners, Items, images, exhibitions, National Context, Historical Background and bibliography. |
| 4 | `mwnf3`, `mwnf3_thematic_gallery` | Glossary entries, definitions and spellings; gallery Contributors. |
| 5 | `mwnf3`, `mwnf3_sharing_history` | Timelines and Timeline Events from the HCR chronologies, and the Sharing History project chronology. |
| 6 | `mwnf3_explore` | Explore Collections, monuments, translations, images, Tags and cross-references. |
| 7 | `mwnf3_travels` | Travels Collections, monuments, translations and images. |
| 8 | `mwnf3`, `mwnf3_sharing_history` | Item media as Links, and Item Documents. |
| 10 | `mwnf3_thematic_gallery` | Galleries and exhibitions as Collections, themes, placements of Items from every other source (each gallery's placements numbered in legacy's record order as their Display order), each gallery's and exhibition's cover item (its banner item), placement texts, related Items, Tags and timelines. |
| 11 | Inventory | Post-import steps: partner-to-monument links, collection purposes, placement columns and translations, Explore monuments (and their positions, museums and museum buildings on Items and Partners, and links between the records of one Explore monument), Visit Information, Links, partner columns, image texts and picture credits, collection credits as Contributors, and cleanup of projects with neither Items nor Publications and of the records only they used. |
| 12 | `mwnf3` | Publications from the books: editions, images, documents, and their Collections, Items and Tags. |

Most phase 11 steps read nothing from legacy. They move data that earlier importers wrote into `extra` to its own column or model, once every importer that writes it has run.

## Transformation rules

### Language rows become translations

Many legacy tables store one row per language. The importer groups the rows of one source record, creates one Inventory record, and writes one translation per usable language row. The language column is not part of the record's `backward_compatibility`.

Some tables also have a base row with no language beside their language rows. Where legacy showed the language row and fell back to the base row only when there was none, a base row that repeats a language row is not imported a second time. An exhibition's related content is the case: a base link or document whose entry has a translation carrying a link or document of its own is left out, and the entry is imported once, as that translation. A base row with no translation is imported with no language.

### Projects create three records

Each legacy project creates a Project, a Context and a root Collection. All three keep the same `backward_compatibility`, such as `mwnf3:projects:WAL`. A project left with neither Items nor Publications is removed after the import, with its root Collection and Context when nothing else uses them.

Explore is the one project legacy lacks: `mwnf3_explore` has no project row, and its monuments and their pictures belonged to no project. The importer creates it (pass 11): a synthetic Project keyed `mwnf3_explore:project`, named "Explore", on the Explore Context (`mwnf3_explore:context`), so its root Collection is the Explore site's root (`mwnf3_explore:root`). Its name per language is legacy's own dictionary word for the site, "EXPLORE with MWNF". It is the project of the Explore monuments (`mwnf3_explore:monument:*`) and their pictures (`mwnf3_explore:monument_picture:*`).

### Codes are standardized

Legacy two-letter language and country codes are mapped to ISO 639-3 and ISO 3166-1 alpha-3. A legacy code that is not a country (`ww`, `fx`, `yu`) leaves the country empty and keeps the legacy label in `extra`; `px` maps to `pse`. Validate the meaning, not the literal legacy code.

### Text is kept as written

The importer converts legacy HTML to Markdown and refuses a result that still holds an HTML tag. It never merges two legacy fields into one: each legacy column keeps a field of its own, and a site composes the line its legacy page composed. The few accepted exceptions are listed in `scripts/importer/MERGE.md`. The same register lists the legacy rows filed under a mistyped key that the importer takes as the record they were meant for, each by an explicit decision (one Travels location so far).

Each legacy column goes to the field that means the same thing, which is not always the field of the same name. A Travels itinerary's full text is its `description2` (legacy Explore read it as the "long" introduction) and the shorter `description` is the text legacy's itinerary page showed: the importer stores the full text as the Description and the shorter one as the Introduction. A text legacy kept twice is stored once: an introduction that repeats the full text, up to markup, spacing and damaged characters, is not stored (12 of the 14 GPA itinerary texts, 2 IAM ones).

An mwnf3 object's or monument's `description2`, the field legacy's editor labels "Short description", is the Short description of the row's one translation, in its own project's context, next to its Description. A row with only `description2` (every EPM row and a few others) has a Short description and no Description; a site that has no long text to show shows the short one in its place, as legacy did. The text is never filed as a second translation in another context.

### Residual data goes to `extra`

A legacy field with no Inventory field is kept in the record's `extra`, under its own name, so nothing is lost. `scripts/importer/EXTRA.md` registers every key. `extra` is a holding area, not the place for regular content.

### Pictures become Items

For each object, monument and detail picture, the importer creates a child Item of type `picture` with its Item Image; its captions become the picture's translations. The parent Item's own image, its main picture, is the picture legacy showed first: the record's lowest-numbered picture of type `''`, which is not always number 1 (legacy listed the pictures with `ORDER BY image_number`). A plan is never the main picture. A picture's photographer and credit line are on its image.

Gaps in the source: 161 objects and monuments have no picture in legacy and get no main picture: 128 Travels monuments, 28 Explore monuments, 2 `mwnf3` objects and 2 Sharing History objects (staging, 2026-12-05). Legacy showed them without a picture. A main picture for them is editorial work in the panel. The Explore picture importer still takes number 1 as the main picture; no Explore record with pictures lacks it.

Per-language files (M4, pass 10): Travels keeps a trail's cover and map and an itinerary's sketch as one file per language (`trails/iam/it/1/covers/de/1.jpg`, `.../covers/en/1.jpg`), and legacy shows the page language's. The importer makes one collection image per file, with its `language_id`; a file every language row shares is one image with no language. The legacy dumps hold 18 such sets on 9 trails (a cover and a map each, 84 files) and 96 sketch sets on 82 itineraries (431 files); no other imported picture table repeats a picture with a different file per language (Explore's itinerary pictures have no language; Books' covers and pages are imported one per row already, a cover naming its edition, which has the language). An itinerary whose main picture is one of its locations' pictures (5) references that location's image as its `cover_image_id` instead of a copy among its own images; one whose main picture is a monument picture already points at that picture item (`cover_item_id`, pass 8).

### Images: records first, files second

The import creates the image records with a placeholder size. `image-sync` then copies or links the legacy files into the image storage and sets each record's path and size. Check physical files only after `image-sync`.

### Relationships by meaning

- A relationship between two content records becomes an Item Link.
- Placement in an exhibition, gallery, theme, trail, itinerary, region or location becomes Collection structure or a placement.
- An Explore monument that stands for records of other databases is placed through them. When one stands for both a Virtual Museum or Sharing History record and a Travels record, a gallery listing it holds the Virtual Museum or Sharing History record only: legacy's galleries listed those and Explore monuments, never a Travels record beside them. Explore's own locations and thematic cycles hold every record, since Explore's pages show the Travels description beside the Virtual Museum one; Explore itineraries, legacy's Travels trails, take the Travels record.
- An Explore monument whose records are distinct parts of one place (a complex, such as 840 Haram al-Sharif) becomes a monument Item of its own, from legacy Explore's monument as written: its name, position, period and texts. Its records become that Item's children, and it is placed, tagged and listed in thematic cycles beside them. The other groups, one monument recorded several times, are linked as one monument in the Explore context. The rule and the 11 complexes are in the [Core Model]({{ '/understanding/core-model' | relative_url }}#items-in-a-collection) (pass 10, M2).
- A classification label becomes a Tag.
- A line that legacy printed and searched as text stays text. The `mwnf3` objects' Material(s) / Technique(s) line is the translation's `materials` field and makes no Tag: Discover Islamic Art and Discover Baroque Art printed it as written and searched it with `LIKE`. The `material` Tags are the galleries' own material labels (`thg:tags`), the ones the gallery and exhibition filters offered.
- An audio, video, catalogue, website or shop reference becomes a Link. A partner's link to MWNF's own legacy page of that partner (`pm_partner.php` on a museumwnf.org site, Explore's `museum.php`) is left out: legacy never showed it, and the page goes with the legacy sites.
- A chronology belongs to the Collection whose pages printed it. The 18 `mwnf3` HCR country timelines belong to the Discover Islamic Art root collection (`mwnf3:projects:ISL`). The Baroque Art country timelines belong to Discover Baroque Art (`mwnf3:projects:BAR`), and each Sharing History timeline to its exhibition.

### Visibility

Records are imported as legacy shows them. A hidden legacy exhibition or an inactive Explore theme becomes a draft Collection. Sharing History's "illustration only" flag is not a draft: it stays in the Sharing History texts' `extra` as `sh_display_status`, and the Sharing History exporter reads it.

### Creators and credits

Legacy has no artist table. The artist, workshop, scribe, patron and architect lines stay on the item translations as written; the importer creates no Artist. Credits are kept twice: as links to Author records where legacy has them, and as the credit lines as written. A credit the importer turns into an Author link keeps its line as written too: a Travels or Explore monument text whose `prepared_by` is a plain name links that author and keeps the name in **Author, as printed** (`author_credit`), as legacy printed it (pass 6).

### Glossary spellings

The importer keeps glossary spellings as legacy has them, including variants that legacy used for synonyms. Sorting out true variants from synonyms is editorial work.

## Traceability

Every imported record keeps its source in `backward_compatibility`:

```text
{legacy_schema}:{legacy_table}:{legacy_primary_key_parts}
```

| New record | Pattern |
|---|---|
| Project, its Context and root Collection | `mwnf3:projects:{project_id}` |
| The Explore Project (synthetic; legacy has none) | `mwnf3_explore:project` |
| `mwnf3` object Item | `mwnf3:objects:{project_id}:{country}:{museum_id}:{number}` |
| `mwnf3` monument Item | `mwnf3:monuments:{project_id}:{country}:{institution_id}:{number}` |
| `mwnf3` monument detail Item | `mwnf3:monument_details:{project_id}:{country_id}:{institution_id}:{monument_id}:{detail_id}` |
| Partner from a museum | `mwnf3:museums:{museum_id}:{country}` |
| Partner from an institution | `mwnf3:institutions:{institution_id}:{country}` |
| Partner from a school | `mwnf3:schools:{school_id}:{country}` |
| Sharing History object Item | `mwnf3_sharing_history:sh_objects:{project_id}:{country}:{number}` |
| Sharing History monument Item | `mwnf3_sharing_history:sh_monuments:{project_id}:{country}:{number}` |
| Glossary entry | `mwnf3:glossary:{word_id}` |
| `mwnf3` HCR country timeline | `mwnf3:hcr:country:{country_id}` |
| Publication | `mwnf3:bookbase:{id}` |

Sharing History keys are in lower case. The [Legacy URL Mapping]({{ '/understanding/legacy-url-mapping' | relative_url }}) turns these keys into links to the legacy pages.

## Logs

Each run writes a timestamped log in `scripts/importer/logs/`: per importer, the records imported, skipped and failed, with warnings and errors. A skip is not always a failure:

- a skipped duplicate means the importer did not create the same record twice;
- a warning means the record was imported but the source has a data quality issue;
- an error means that record or step was not imported.

The importer exits with code 1 when any single row failed, even if the run as a whole completed.

## Further reading

- [Validation Guide]({{ '/understanding/validation-guide' | relative_url }}) gives the checks for comparing imported records with legacy.
- [Core Model]({{ '/understanding/core-model' | relative_url }}) describes the records the import produces.
- [Importer Orientation]({{ '/collaborators/importer' | relative_url }}) gives developer-level file locations.
