---
layout: default
title: Architecture Decisions
nav_order: 80
has_children: true
permalink: /adr/
---

# Architecture Decisions

Each record states a decision that shapes the codebase, the context that led to it, and what follows from it. Read one before reversing what it decided.

| Record | Decision |
|---|---|
| [ADR 003 — The Filament panel is the only UI](003-filament-only-admin) | `/web` is retired; `/admin` is the application's only UI and `/` redirects to it. Fortify stays, Jetstream goes. |
| [ADR 004 — Publication PDFs on the document pipeline, served at /doc](004-public-publication-documents) | `PublicationDocument` reuses the document pipeline; `/doc/{filename}` serves publication PDFs only, unstamped; a document sync and `ship` carry the files. |
| [ADR 005 — Global search, fed by a pinned public package](005-global-search) | Meilisearch, loaded only from a pinned `@museumwnf/search-data` that the export batch releases; only the search route is public; links take whitelisted slugs, never addresses. Points 2, 3, 5 and 6 are replaced by ADR 008. |
| [ADR 006 — What goes in extra](006-what-goes-in-extra) | Display text as written in translation columns, structure in links, the legacy key in `backward_compatibility`, site configuration in the instance files; `extra` only for true one-offs. Records M16's seven decisions. |
| [ADR 007 — Authorization model](007-authorization-model) | Four roles in code, one per user; the policies decide on the panel, the API and the MCP server; a break-glass Manager of Users and one superadmin; account changes and commands logged; suspension revokes sessions and tokens. |
| [ADR 008 — Search data produced and loaded on the inventory server](008-search-data-on-the-server) | The search export runs on the inventory server and is loaded there; only `sites.json`, `manifest.json` and `filters/` go to the search site and My Collection, by pull request; My Collection reads its cards from the search route; search-data leaves npm. |
| [ADR 009 — One address grammar for every site](009-site-addresses) | `/<lang>/<section>/<slug>-<short id>` on every site: one grammar and one name per filter, readable record references, the language in the path; old shapes redirect; one builder for every address. Real paths and one host scheme wait for the OVH move. |
| [ADR 010 — Every server-side action is a workflow that runs one script](010-server-actions-as-workflows) | An operation on the server is a GitHub Actions workflow that can be started on demand and runs one script as `deploy`, which reports a JSON result; the server holds no GitHub credential; provisioning stays a one-time manual step. |

Numbers follow the plans that scheduled each record. 001 and 002 were never written.
