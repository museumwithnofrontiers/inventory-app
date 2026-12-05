# Explore (instance explore)

The package `@museumwnf/explore-data` is produced by the standalone exporter
[`explore`](../explore/README.md). The package specification is
[`../docs/explore-data-package.md`](../docs/explore-data-package.md), and the
legacy analysis behind it
`../docs/explore-legacy-analysis.md` (local research file, not in git).
This note keeps what is specific to this site.

It replaces <https://explore.museumwnf.org>, a Vue client on its own API
(`/api/…`). The old PHP site under `.legacy-code/explore/` served
explorewithmwnf.net, a domain that now serves an unrelated gambling site:
never link it. Epic [#1745](https://github.com/museumwithnofrontiers/inventory-app/issues/1745).

## Numbers

From the staging export of 2026-09-28, against the live API crawled the same
day:
- **6 themes, 23 countries, 18 territories, 649 locations** — as live.
- **12 itineraries and 114 sub-itineraries** (109 exhibition trails and 5
  location routes) — as live.
- **1,691 of the 1,693 live monument ids**, on the location memberships.
  1682 (no name in legacy) and 1801 (its target was never imported) are left
  for the comparison story.
- **3,191 items**: 1,982 monuments, 878 details, 331 linked objects.
- **Determinism:** two exports were byte-identical, apart from `generatedAt`.

## Decisions

- **D1 (Pascal, 2026-09-28):** the whole travel layer ships.
- **D2:** the six text pages go to the site's locales (`site-i18n`
  `extract:explore`); the home banners and the featured partnerships go in the
  package.
- **D3:** the package ships the records Explore's monuments resolve to,
  Travels "Exhibition Trails" included.
- **Site records (Pascal, 2026-09-28):** on a new root collection,
  `mwnf3_explore:root`, parent of the three section roots.
- **Maps:** Leaflet and OpenStreetMap, with no key; legacy's Google Maps key
  is not reused.

## Site configuration ids (pass 6)

`collections` names everything by model id, so the exporter resolves no
legacy key for it: a site record's `scope` lists and a banner's `country` and
`location` are Explore collection ids (deterministic, from
`mwnf3_explore:{kind}:{legacy id}`), an itinerary's `countries` ISO-3 country
ids. Only Explore monument ids (`scope.monuments`, a banner's `monument`)
stay legacy until the monuments are items of their own (D1, G2). The old
addresses' ids are the site's own fixed list (explore
`src/config/legacy-paths.json`), not the package's.

## Known gaps

- Travel Book covers are not carried: no rule in the data explains legacy's
  pick among the Books database's covers.
- Sub-itinerary 3 shows book 31 in the package's rule but not on live (see
  the analysis doc).
