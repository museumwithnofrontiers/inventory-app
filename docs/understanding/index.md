---
layout: default
title: Understanding the Inventory
nav_order: 2
has_children: true
permalink: /understanding/
---

# Understanding the Inventory

This section explains MWNF Inventory for content owners, validation teams and developers. It describes what the model means and how legacy content lands in it.

## Reading order

1. [Inventory Principles]({{ '/understanding/inventory-principles' | relative_url }}) explains what the Inventory is for and what belongs in it.
2. [Core Model]({{ '/understanding/core-model' | relative_url }}) explains each kind of record and how records relate.
3. [Legacy Import]({{ '/understanding/legacy-import' | relative_url }}) explains how legacy content moves into the model.
4. [Validation Guide]({{ '/understanding/validation-guide' | relative_url }}) gives the checks for comparing imported records with legacy.
5. [Legacy URL Mapping]({{ '/understanding/legacy-url-mapping' | relative_url }}) explains how imported records link back to the legacy websites and back-office.
6. [System Architecture]({{ '/understanding/system-architecture' | relative_url }}) explains how the back-office, APIs, importer, exporters and websites fit together.

## Validating imported content

Validation does not require the Inventory to look like the legacy databases. It checks that the imported content keeps its meaning, relationships, translations, images and traceability. The `backward_compatibility` value of an imported record is the bridge back to its legacy source row.
