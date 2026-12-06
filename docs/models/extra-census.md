---
layout: default
title: Extra census
parent: Database Models
nav_order: 90
---

# Extra census

Several tables keep legacy content the model has no column for in an `extra` JSON column. The rule is that `extra` holds only true one-offs: display text belongs in translation columns, structure in relations, the legacy key in `backward_compatibility`, and site configuration in the exporters' instance files. The census measures what is left in `extra`, and its expectation file keeps it from growing unnoticed.

```bash
php artisan inventory:extra-census            # a table per table, keys by count
php artisan inventory:extra-census --json     # the same as JSON
php artisan inventory:extra-census --expect docs/models/extra-census.json --strict
```

- The tables come from the schema: every table with an `extra` column is measured.
- A row counts when its `extra` holds something. `null`, `{}` and `[]` don't count.
- Keys are the top-level keys of the JSON object. An `extra` that is a JSON list counts under `(list)`, and a bare value under `(scalar)`.
- `item_translations` is also counted per item type (object, monument, detail, picture), under `by_item_type`.
- The command only reads.

## Expectations

`--expect <file>` takes a JSON file of the same shape as `--json` and treats every key it lists as a ceiling. The command fails when a key is on more rows than that, and `0` means the key must be absent:

```json
{
  "tables": {
    "collection_item": { "keys": { "mn_order": 0 } }
  }
}
```

Keys the file doesn't list are not checked, unless `--strict` is given: then a key the census finds and the file doesn't list fails too.

## The running expectation

[`extra-census.json`](extra-census.json) is the expectation for every reimport and for production, used with `--strict`:

- **Every key still in `extra` is listed, at its count.** That is 41 keys over 14 tables. Each comes from legacy data, so a count that rises means a legacy edit or an importer change.
- **Every key that moved to a column or a model is listed at 0.**
- **A key the file doesn't list fails the check**, including one typed into the panel's `extra` editor. A new key, or a higher ceiling, is a decision under [ADR 006]({{ '/adr/006-what-goes-in-extra' | relative_url }}), and the file changes in its own pull request.

A reimport runs the check on the staged copy, and read-only on the deployed server, before shipping. Shipping replaces production, so a key an editor typed into `extra` in the panel would otherwise be lost unseen.

## What stays in `extra`

The keys with a ceiling above 0 are kept on purpose. Examples:

- `sh_display_status` on Sharing History item texts: Sharing History's "illustration only" flag (legacy `display_status = 'N'`). It is how one site lists an item, not a draft, and `items` has no `extra` column, so it sits on the Sharing History texts. The Sharing History exporter reads it.
- `bibliography` on timeline texts: lists of entries per language (timelines are a separate change). On collection texts, `bibliography` and the collections' `further_readings` moved to the `bibliography` column in pass 10 (M3): each language's entries as written, a blank line between two, which the exporters split back.
- `further_readings` on Explore monument texts: PDFs that are missing on the legacy file share, so there is no file to make an Item Document from. They are listed in [`m16-f3-further-readings-missing-on-legacy.csv`](m16-f3-further-readings-missing-on-legacy.csv).
- `structured_bibliography` on item texts: the items' bibliography as a list of entries.

`scripts/importer/EXTRA.md` registers every key the importer writes and where each moved key went.

## Reference snapshots

These files are earlier census outputs and expectations, kept for comparison:

- [`extra-census-2026-11-18.json`](extra-census-2026-11-18.json): the census before the content moved out of `extra` (72,145 rows).
- [`extra-census-2026-11-20.json`](extra-census-2026-11-20.json): the census after the full reimport that moved it (962 rows).
- [`extra-census-m16-epic-i.json`](extra-census-m16-epic-i.json) and [`extra-census-m16.json`](extra-census-m16.json): the expectations used while the keys moved.
- [`m16-f1-picture-texts-by-language.csv`](m16-f1-picture-texts-by-language.csv): the pictures whose photographer or copyright text differed between languages when picture credits moved to the image rows.

Compare a later `--json` run with a snapshot to see what a change added.
