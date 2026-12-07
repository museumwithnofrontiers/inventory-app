---
layout: default
title: Item types and their translation columns
parent: Database Models
nav_order: 2
---

# Item types and their translation columns

`items` holds four kinds of record, told apart by `items.type`:

| Type | Legacy source | What it is |
|---|---|---|
| `object` | museum objects (`mwnf3` objects, `sh_objects`) | A movable work held by a museum. |
| `monument` | monuments (`mwnf3` monuments, `sh_monuments`, Explore, Travels) | A building or a site. |
| `detail` | monument details | A part of a monument shown on its own: a portal, a mihrab, a ceiling. |
| `picture` | pictures of an object, monument or detail | One picture with its own caption, as a child Item. |

One `item_translations` table serves all four, per language and context. A column a type does not use stays empty for that type. Nothing is copied between columns to fill them: each column holds one legacy field, as written.

## Which columns each type uses

The imported data fills these columns:

| Column | Object | Monument | Detail | Picture |
|---|:---:|:---:|:---:|:---:|
| `name` | yes | yes | yes | yes |
| `description` | yes | yes | yes | yes |
| `dates`, `location` | yes | yes | yes | yes |
| `dynasty` | yes | yes | | yes |
| `holder` | yes | yes | | yes |
| `alternate_name`, `type` | yes | yes | | |
| `short_description`, `materials`, `history`, `region` | yes | yes | | |
| `method_for_datation`, `bibliography` | yes | yes | | |
| `keywords`, `catalogue_references` | yes | yes | | |
| `image_rights` (the sheet's rights line) | yes | yes | | |
| artist lines: `artist`, `artist_period_of_activity`, `artist_birth_date`, `artist_birth_place`, `artist_death_date`, `artist_death_place`, `workshop`, `scribe`, `patrons`, `architects` | yes | yes | | |
| credits: the credits list (Author records per role), `author_credit`, `copy_editor_credit`, `translator_credit`, `translation_copy_editor_credit` | yes | yes | | |
| `owner`, `initial_owner`, `dimensions`, `binding_desc` (the binding, M5), `place_of_production` | yes | | | |
| `method_for_provenance`, `provenance`, `obtention` | yes | | | |
| `external_sources` | | yes | | |
| `original_name` | Sharing History | Sharing History | | |
| `notice`, `external_notice` | Sharing History | Sharing History | | |
| `archival_reference`, `holder_original_name` | Sharing History | | | |

So:

- **objects** use nearly every column;
- **monuments** use the descriptive columns; how to visit them is Visit Information, a model of its own;
- **details** and **pictures** use the name, description, dates and location: a picture's caption is its translation.

A picture's photographer and credit line are on its image (`photographer`, `credit`), not on the translation; `copyright` on the image is the text burned on it.

## Related reference

- [Core Model]({{ '/understanding/core-model' | relative_url }}) describes Items, their translations and Visit Information.
- [ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }}) records why display texts are columns kept as written.
