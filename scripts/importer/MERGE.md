# Register of merged legacy fields

The importer never merges two legacy fields into one. Each legacy column keeps
a field of its own, and a site composes the line its legacy page composed. A
merge is allowed only by an explicit exception from the project owner, and every
merge is recorded here, like the `extra` keys in [EXTRA.md](EXTRA.md).

Paths are relative to `src/`; `T:` is `domain/transformers/`.

## Accepted exceptions

| Merge                                                                            | Legacy source                    | Written by                                                  | Exception                                                                                                                                          |
| -------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `monument_contact.address` (item_translations.extra) = street, then zip and city | mwnf3_explore.exploremonumentext | importers/phase-06/explore-monument-translation-importer.ts | 2026-10-29: Explore addresses. A monument contact has a single `address`, as mwnf3's and Sharing History's monuments have a single address column. |
| `contacts[].address` (collection_translations.extra) = street, then zip and city | mwnf3_explore.locations_contact  | importers/phase-06/explore-location-translation-importer.ts | The same Explore address, under the exception above.                                                                                               |

If the review of `extra` moves monument contacts into the model, note that
`partner_translations` keeps `address_line_1`, `postal_code` and `city_display`
apart.

## Composed, with every part kept

| Field                              | Composed from                                                                   | Written by              |
| ---------------------------------- | ------------------------------------------------------------------------------- | ----------------------- |
| `authors.name` and `internal_name` | firstname and lastname, else givenname. Each is also written to its own column. | T:author-transformer.ts |

## Mapped legacy keys

A legacy row filed under a mistyped key is taken as the record its key was meant to name, by an
explicit decision of the project owner, one key at a time. This is not a general rule: each mapping
is listed here and in the code that applies it. The texts are kept as written; only the key they
are filed under changes.

| Legacy key (as written)                                                                                                   | Taken as                                                  | Rows                                            | Written by                                                                                                       | Decision                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| mwnf3_travels `tr_locations` IAM / es / trail 1 / itinerary II / location `b`, and its `tr_monuments` `b:a`, `b:b`, `b:c` | location `2` (Guadalajara), monuments `2:a`, `2:b`, `2:c` | 1 location row and 3 monument rows, all Italian | `utils/travels-key-fixes.ts`, applied by the phase-07 location and monument importers (records, texts, pictures) | 2026-12-06 (pass 8, D6): legacy holds the Italian text of location 2 and its three monuments under the number `b`. Location 2 has every other language and no Italian row, and the titles are the same places. Location `b` and its monuments are not created; their Italian rows become the Italian texts of location 2 and of monuments `2:a`–`2:c`. |

## Merges to remove

No exception covers these. Each joins legacy columns into one description:

| Field                                                                | Joined legacy columns                                                                                                                                  | Written by                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `partner_translations.description`                                   | sh_partners description, department, how_to_reach, opening_hours (adding the labels "Department:", "How to reach:", "Opening hours:")                  | T:sh-partner-transformer.ts                     |
| English `collection_translations.description` of an Explore location | explorelocation description, how_to_reach, info, contact (adding "How to reach:", "Contact:"); replaced only when locationtranslated has a description | importers/phase-06/explore-location-importer.ts |
| `collection_translations.description` of a thematic gallery          | thg_gallery_lang long_title, short_text                                                                                                                | importers/phase-10/thg-gallery-lang-importer.ts |
| project `collection_translations.description`                        | thg_projects.name, " - ", thg_gallery.name or thg_gallery_lang.title                                                                                   | importers/phase-01/project-importer.ts          |
