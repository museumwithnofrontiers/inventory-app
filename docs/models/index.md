---
layout: default
title: Database Models
nav_order: 30
has_children: true
permalink: /models/
---

# Database Models

The model reference is generated from the Laravel models and the database schema by `php artisan docs:models`. It is one page, [Generated Model Documentation]({{ '/_model/' | relative_url }}), with a section per model.

## What it includes

For each model:

- **Database table** and **schema**: columns, types and constraints;
- **Fillable** and **guarded** fields;
- **Attribute casting**;
- **Model constants**;
- **Relationships**: belongs to, has many, belongs to many and the others;
- **Query scopes**.

## Regenerating it

After a change to a model or the schema, regenerate the page from the project root:

```bash
php artisan docs:models --force
```

It writes `docs/_model/index.md`. Do not edit that file by hand.

## Pages in this section

- [Item types and their translation columns]({{ '/models/item-types' | relative_url }}): which item translation columns each item type uses.
- [Extra census]({{ '/models/extra-census' | relative_url }}): how much legacy data is still held in `extra` columns, and the check that keeps it from growing.

For what each record means, see [Core Model]({{ '/understanding/core-model' | relative_url }}).
