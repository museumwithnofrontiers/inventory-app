# The Comics Library (instance comics-library)

An exhibition made from the inventory's own records, with no legacy record
behind it, following
[`docs/deployment/new-collection-site.md`](../../../docs/deployment/new-collection-site.md).
Its package `@museumwnf/comics-library-data` is written by
[`collection-site`](../collection-site/README.md) in the exhibition contract,
and rendered by a site made from `exhibition-template`
(museumwithnofrontiers/comics-library).

**Not online.** The pictures belong to their publishers and may not be
published, so the site is hosted only in a local Docker image
(`E:\inventory\comics-library-local`, served at <http://localhost:8096/>,
built from a package exported with `--base-url http://localhost:8096`). Its
GitHub Pages site is turned off, its Deploy workflow disabled, and the
organization site does not list it.

## Where the data comes from

A private comics library, catalogued in BDGest' and loaded into a separate
inventory instance (bd.metanull.eu, an experiment on the OVH server). On
2026-12-01 its records were copied into the OVH inventory
(inventory.metanull.eu) as **new records** made with the model's own concepts:
no `backward_compatibility`, no `extra`. The purchase data that instance kept
in `extra` (price, purchase date, condition) was left behind.

| Model record | From |
|---|---|
| Context `comics_library`, Project `comics_library` | the library itself; every text is in this context |
| 49 partners (`institution`), names in English and French | the publishers; an album's partner is its publisher |
| 847 artists, linked to their albums | the authors (script, art, colours) |
| 42 tags, category `subject`, English | the genres; they feed the site's *Subject* filter |
| 1,103 items `object` | the albums: ISBN as `owner_reference`, the year as start and end date |
| 3,191 items `picture` under them, 3,191 images | cover, a sample page and the back cover, uploaded through the image pipeline |
| French and English texts | French as catalogued; English written for the site (sheet fields converted, synopses translated) |

## Decisions (step 0)

- **Title** *The Comics Library*; slug `comics-library`; namespace
  `comicsLibrary`.
- **Languages:** English only. The French texts are in the inventory and
  ride along in the package, but a French site needs the shared texts in
  French first: viewer-i18n's exhibition bundle covers `en` only.
- **Root** `01a2320a-8121-7cb0-adb4-d37aac9dfe87` (`comics-library`, type
  `exhibition`), context `comics_library`. Its introduction is the About page.
- **Tree:** seven themes, one per family of genres; under each, one
  sub-theme per series (220), in alphabetical order. A series goes to the
  theme of its most frequent genre.
- **Placements:** the cover picture of each owned album (1,081), in the
  series' volume order. The 22 albums of the wish list are in the inventory
  but not placed.
- **Pages:** no timeline, no hidden partner, a welcome notice.
- **Home and banner:** the cover of *Lanfeust de Troy* 1.

## Known gaps in the data

The readiness check has no error. It lists what the source lacks:

- 312 albums and 17 series have no synopsis in the source;
- no album or publisher has a country.

## Where its data lives

The records are on the OVH server's database only, and so are their pictures. The next re-import from legacy (`ship`)
removes both: from then on the published package's picture URLs answer 404
and the site shows empty frames, until the records are made again. The copy
is scripted with the app's own models and image pipeline; the script, its
input and the source pictures are kept on the OVH server in
`/home/deploy/comics` (`import.php`, run with `php artisan tinker`), and it
takes about two minutes to redo. The new root then has a new id: update
`comics-library.json` and the site's `src/exhibition.json`.
