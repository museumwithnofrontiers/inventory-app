---
layout: default
title: Filament Admin Frontend
nav_order: 40
has_children: true
permalink: /frontend-filament/
---

# Filament Admin Frontend

The Filament 5 panel at `/admin` is the application's only UI, and `/` redirects to it. Its code lives in `app/Filament/`, its tests in `tests/Filament/`, and every action in it is authorized by the model policies in `app/Policies/`. This section holds feature-level notes on the panel: how a part is built, the rules it follows, and why. [Filament Back-Office]({{ '/collaborators/filament-admin' | relative_url }}) covers the authorization model, authentication and the panel defaults.

## Pages

- [Document Upload Pipeline]({{ '/frontend-filament/document-upload' | relative_url }}): how item and publication PDFs are uploaded, validated on the queue, stored privately, downloaded and cleaned up.
- [Relation Managers]({{ '/frontend-filament/relation-managers' | relative_url }}): the has-many and pivot conventions, the authorization and select rules, and a checklist for adding a relation manager.
