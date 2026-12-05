#!/usr/bin/env node
/**
 * A new Sharing History virtual exhibition website: its exporter instance in
 * this repository, and what is its own in a copy of
 * sharinghistory-minisite-template.
 *
 * Every Sharing History mini-site runs on the same pages, inside the Sharing
 * History frame. The template carries the frame (its pictures, the default
 * tokens and backgrounds); what is a site's own is its look (theme/tokens.css,
 * theme/assets/), its partners' logos (src/minisite.json `logos`, files under
 * theme/assets/) and its texts, which its webdesigner and translator edit in
 * the site. Nothing here reads legacy: the exhibition is an Inventory
 * collection, named by its id. It writes:
 *
 *   <instances>/<slug>.json           the exporter instance of its data package
 *   <site>/src/minisite.json          the family and an empty logo list
 *   <site>/README.md                  the site's own
 *
 * Usage (Docker, no Node on the host):
 *   node scripts/minisites/sharinghistory-minisite.mjs <collection id> --name "<English title>" \
 *     [--site <dir>] [--instances <dir>]
 */
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')

export const FAMILY = {
  key: 'SH',
  parent: 'sharinghistory',
  labels: 'minisiteSharingHistory',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The kebab-case slug of a title: "Economy and Trade" → "economy-and-trade". */
export function slugOf(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** The exporter instance of the exhibition's data package. */
export function instanceOf({ collectionId, name }) {
  if (!UUID.test(collectionId ?? '')) throw new Error(`Not a collection id: ${collectionId}`)
  const slug = `${FAMILY.parent}-${slugOf(name)}`
  return {
    kind: 'minisite',
    slug,
    name,
    exporter: FAMILY.parent,
    parent: FAMILY.parent,
    collection_id: collectionId,
    partner_ids: [],
    package_name: `@museumwnf/${slug}-data`,
  }
}

/** src/minisite.json: the site's own settings, as a new site starts. */
export function settingsOf() {
  return { family: FAMILY.key, logos: [] }
}

function option(args, name) {
  const at = args.indexOf(name)
  return at >= 0 ? args[at + 1] : undefined
}

async function main(args) {
  const collectionId = args[0]
  const name = option(args, '--name')
  if (!UUID.test(collectionId ?? '') || !name) {
    console.error('usage: node sharinghistory-minisite.mjs <collection id> --name "<English title>" [--site <dir>] [--instances <dir>]')
    process.exit(64)
  }
  const instance = instanceOf({ collectionId, name })
  const instances = resolve(option(args, '--instances') ?? join(REPO, 'scripts/exporters/instances'))
  writeFileSync(join(instances, `${instance.slug}.json`), `${JSON.stringify(instance, null, 2)}\n`)
  console.log(`instance  ${join(instances, `${instance.slug}.json`)} (collection ${collectionId})`)

  const site = option(args, '--site')
  if (!site) return
  writeFileSync(join(site, 'src/minisite.json'), `${JSON.stringify(settingsOf(), null, 2)}\n`)
  writeFileSync(join(site, 'README.md'), siteReadme({ slug: instance.slug, name }))
  console.log(`site      ${resolve(site)}: minisite.json, README.md`)
}

/** The mini-site's own README: what it is, and how each role works on it. */
export function siteReadme({ slug, name }) {
  return `# ${slug}

**${name}**, a virtual exhibition of Sharing History, as a website of its
own. Sharing History links to it.

It shows the exhibition's home page, its introduction, each theme's overview
and subthemes, its further reading, and the windows those pages open — the
curators, the cover image and the zoom — inside the Sharing History frame.
Nothing on it is written for it: every record comes from the data package,
every text from viewer-i18n or \`locales/\`.

Its pages are every Sharing History mini-site's, from
[\`sharinghistory-minisite-template\`](https://github.com/museumwithnofrontiers/sharinghistory-minisite-template)
and the Sharing History pages of the mini-site layer: a change to how a page
is drawn is made once, in \`@museumwnf/viewer-layout/minisite\`, for every
Sharing History mini-site.

| Package | Role |
| --- | --- |
| \`@museumwnf/${slug}-data\` | the exhibition: its collection, its themes and subthemes, the items they place |
| \`@museumwnf/viewer-core\` | application engine (routing, data access, texts, language) |
| \`@museumwnf/viewer-layout\` | the mini-site pages and frame (\`./minisite\`) |
| \`@museumwnf/viewer-i18n\` | the texts every Sharing History mini-site shows (\`./${FAMILY.labels}\`) |

---

## Translator — editing the website's texts

The texts every Sharing History mini-site shows — the frame, the menu, the
navigation, the windows' headings — are shared, in
[\`viewer-i18n\`](https://github.com/museumwithnofrontiers/viewer-i18n)'s
\`${FAMILY.labels}/\` folder, and are edited there. The exhibition's own
texts — its titles, quotes, essays and captions — arrive in the data package
and are not edited anywhere. \`locales/\` holds this website's own texts, one
file per language; it starts empty, and an entry written there overrides the
shared one of the same name for this website alone. See
\`sharinghistory-minisite-template\`'s README, "Translator", for the steps in the browser.

---

## Webdesigner — theming the website

The website's look is its own:

- \`theme/tokens.css\` — its colours, as \`--sh-*\` tokens (the template's
  defaults until changed);
- \`theme/assets/legacy/\` — the frame's pictures and the three pictures
  behind the exhibition's title (\`home_bg.jpg\`, \`intro_bg.jpg\`,
  \`exhibition_bg.jpg\`); \`SOURCES.json\` names where each file was taken
  from and its hash, and \`tests/assets.test.js\` checks every file against it;
- the partners' logos on the home page: each file under
  \`theme/assets/legacy/logos/\`, listed in \`src/minisite.json\` \`logos\`
  (\`{ image, link, tip }\`: the file, the page it leads to — a partner's page
  on Sharing History is \`https://museumwithnofrontiers.github.io/sharinghistory/#/partner/<partner id>\`
  — and the tooltip);
- \`theme/overrides.css\` — the escape hatch, empty until a need cannot be
  expressed with a token.

A change to the pages' layout itself is a change to every Sharing History
mini-site: a request for
[\`viewer-layout\`](https://github.com/museumwithnofrontiers/viewer-layout)'s
\`./minisite\`. To preview, run \`docker compose up\` and open
**http://localhost:5173**.

---

## Developer notes

- \`src/dataset.config.js\` is the whole declaration and needs no edit;
  \`src/minisite.json\` holds what is this exhibition's own: its family and
  its partners' logos. The menu's Historical Profiles come from the data
  package (\`manifest.site.parent.profiles\`).

\`\`\`bash
docker run --rm -v "\${PWD}:/app" -w /app node:24-alpine sh -c "npm ci && npm test && npm run lint && npm run build"
\`\`\`

## Licence

See [LICENSE.md](LICENSE.md).
`
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2))
}
