# Pilot: Stations of the Levant (instance pilot-stations-of-the-levant)

The first exhibition made in the inventory's panel, with no legacy record
behind it ([#2727](https://github.com/museumwithnofrontiers/inventory-app/issues/2727)).
Its package `@museumwnf/pilot-stations-of-the-levant-data` is written by
[`collection-site`](../collection-site/README.md), in the exhibition contract
([`../docs/dxa-exhibition-data-package.md`](../docs/dxa-exhibition-data-package.md),
"Legacy-free producer"), and rendered by a site made from `exhibition-template`:
<https://museumwithnofrontiers.github.io/pilot-stations-of-the-levant/>.
The recipe it proves is
[`docs/deployment/new-collection-site.md`](../../../docs/deployment/new-collection-site.md).

## What it holds

Entered in the staging panel on 2026-11-29 (root collection
`01a2295b-0ee8-7c18-92f2-4489abb1553b`): a root with two themes, the second
with one sub-theme; four members: two new items made in the panel (a station
clock and a station building) and two borrowed from The Hijaz Railway (*The
Arrival of the Mahmal* and a Hijaz Railway locomotive); one new partner; a
timeline of one event.

## Known gaps in the data

They are the pilot's, not the exporter's, and the readiness check lists them:

- The station building has no picture: its placement shows an empty tile.
- The station clock reuses the Mahmal's picture file, so the theme gallery
  shows one tile for the two (it shows a picture once).
- The timeline's one event has a name and no description.
- The new partner has no coordinates: its page has no map.

## Where its data lives

The panel data is on the staging database only (working note A of the
recipe): the next re-import from legacy removes it. Until the panel is the
source of truth, `docker-entrypoint.sh all` fails on this instance after a
re-import; re-enter the pilot, or remove this file and the site, then.
The published package stays on npm either way.
