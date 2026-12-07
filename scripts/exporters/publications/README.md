# Publications Exporter

Reads the inventory database (read-only) and writes the static JSON files of
the Publications website, which replaces books.museumwnf.org: no API server,
no auth, no database at runtime. The output is published as the npm package
`@museumwnf/publications-data` in
[data-packages](https://github.com/museumwithnofrontiers/data-packages).

The package is specified in
[`../docs/publications-data-package.md`](../docs/publications-data-package.md);
the site's note is [`../instances/publications.md`](../instances/publications.md).

## What is particular to Publications

- **No project and no tree.** The scope is every publication, the exhibition
  trails they accompany and the items they cite (`src/core/scope.ts`).
- **References, never sheets.** The items a publication catalogues and its
  trail's entries ship as references (`references.json`): id, name, first
  picture and the sites that show the item, from the shared rule in
  [`../shared/sites.mjs`](../shared/sites.mjs), each linked to the page that
  opens it there ([`../shared/pages.mjs`](../shared/pages.mjs)). The item's
  own site keeps its sheet.
- **Documents.** The sample and credits PDFs ship at their public `/doc`
  URL (ADR 004); the covers and sample pages as `/pub` renditions, like every
  picture.
- **Hidden editions.** A version legacy hides (`visible` false) ships
  nowhere, nor do its cover, pages and PDFs.
- **Shop links.** A version's "Get It From" links (its `shop` links) ship
  on the edition as `shop_links`, in their Display order (pass 10, S1,
  replacing D-P8). No availability is shipped.
- **Ready to display.** The website applies no business rule of its own: a
  book's languages and versions in order, a version's texts, its tiles, the
  categories with their books and the search's choices and values are worked
  out here (`src/core/site-view.ts`) and added to the package by the last
  step of the export (`src/exporters/site-view-exporter.ts`).
- **No legacy data.** Projects are named from their root collection,
  countries carry the ISO code derived from their ISO-3 id, and a linked
  collection is a trail only if it is an exhibition trail of the Travels
  tree. No legacy key or legacy code drives the package. Records still
  carry `backward_compatibility`, only to compare with legacy; nothing
  reads it. An edition carries its `display` texts, not its raw `texts`;
  a book its `book_views` where it has no version.

It started as a copy of the `explore` exporter's skeleton (database, logger,
publishing); its exporters are its own (see *Why forked per dataset* in
[`../README.md`](../README.md)).

## Run (TL;DR)

```powershell
docker compose --profile jobs run --rm exporter publications --force
```

```powershell
docker compose --profile jobs run --rm exporter publications --force --publish --base-url https://inventory.metanull.eu
```

The dataset scope is hardcoded: the exporter takes no scope arguments and
always writes `output/publications/` as `@museumwnf/publications-data`.
Image and document URLs are built from `BASE_URL` (or `--base-url`).
`--publish` stages the export, with the next version, into the data-packages
checkout, and merging the pull request that carries it publishes the
version; see [`NPM_PUBLISH.md`](NPM_PUBLISH.md).

## Tests

```powershell
docker compose --profile jobs run --rm --no-deps --entrypoint sh exporter -c "cd /var/www/app/scripts/exporters/publications && npm test"
```

The tests of the shared modules (`../shared/`) run here too.
