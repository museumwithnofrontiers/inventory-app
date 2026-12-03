---
layout: default
title: Validation Guide
parent: Understanding the Inventory
nav_order: 4
---

# Validation Guide

Use this guide to compare imported Inventory records with legacy data. The aim is to check meaning, traceability and relationships, not to find the legacy table shapes again: the Inventory holds the same content in a simpler structure.

## General method

1. Start from the Inventory record, in the panel at `/admin`.
2. Read its `backward_compatibility` value: the legacy schema, table and key parts it comes from.
3. Open the legacy page or back-office record. The item, collection and partner pages of the panel show legacy links built from that value (see [Legacy URL Mapping]({{ '/understanding/legacy-url-mapping' | relative_url }})).
4. Compare the record with the source rows.
5. Check translations by language and context.
6. Check images after `image-sync` has run.
7. Check relationships through Collections, placements, Item Links, Tags and parent-child Items.
8. Check the import log for the warnings and errors of that area.

## Items

Confirm that:

- the type matches the source: `object`, `monument`, `detail` or `picture`;
- object and monument identity matches the legacy composite key;
- details are children of the right monument, and pictures children of the right object, monument or detail;
- dates, owner reference, MWNF reference, country, project and partner are right after code mapping;
- each language with usable text in the source has a translation;
- the sheet lines (materials, dynasty, artist, credits, keywords, notices) are in their translation columns, as written;
- a field with no column is in `extra`, under its legacy name;
- a record legacy hides is a draft, and Sharing History's "illustration only" items carry `sh_display_status` in their Sharing History texts' `extra`.

## Partners

Confirm that:

- museums, institutions and schools are Partners of the right type;
- names, other names and descriptions are Partner Translations;
- country, city and coordinates match the source;
- contact persons are Partner Contacts, in legacy's order;
- images and logos are attached to the right Partner;
- the partner's monument link exists when the legacy museum record names a monument;
- the partner's participation in each Collection has the right level (`partner`, `associated_partner`, `minor_contributor`, `material_provider`).

## Collections

Confirm that:

- projects, exhibitions, galleries, themes, trails, itineraries, countries, regions and locations are Collections, not duplicated Items;
- the tree follows the editorial structure of the source;
- the marker collections that anchor a site section carry the right `purpose`;
- Items are placed in the right Collections, in the right order, with the placement texts (descriptions, justifications, captions) in the right language;
- contextual descriptions are translations in the expected context;
- credits are Contributors with the right category;
- visit details are Visit Information, per language and context.

## Images

Confirm that:

- each imported object, monument or detail picture is a child Item of type `picture` with its image, and the first picture is also on the parent;
- photographer and credit are on the image, and captions per language are Image Translations where the source has them;
- partner, collection, contributor, timeline and publication images are attached to the right record;
- missing files are judged only after `image-sync`.

## Links and tags

Confirm that:

- direct related-content relationships are Item Links, with their explanation in translations when the source has one;
- placement in exhibitions, galleries, themes, itineraries, regions and locations is Collection structure;
- keywords, materials, filters and gallery labels are Tags;
- audio, video, catalogue, website and shop references are Links of the right type.

## Glossary and timelines

Confirm that:

- glossary words, definitions and spellings are present, the spellings as legacy wrote them;
- HCR events are grouped under the expected Timeline;
- event translations, item links, bibliography and images are present where the source has them.

## Publications

Confirm that:

- each legacy book is one Publication with its translations, editions, covers and sample pages;
- editions carry their language, format, year and ISBN;
- the Publication is linked to the trails or collections it accompanies and to the Items it cites.

## Log review

The importer log lists, per importer, what it imported, skipped and failed.

- A skipped duplicate means the importer did not create the same record twice.
- A warning means the record was imported, but the source has a data quality issue.
- An error means that record or step was not imported.

Use the record and the log together: the record shows what landed, the log explains what was accepted, skipped or rejected.

## Further reading

- [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}) explains the sources, the phases and the `backward_compatibility` patterns.
- [Core Model]({{ '/understanding/core-model' | relative_url }}) describes each Inventory record.
