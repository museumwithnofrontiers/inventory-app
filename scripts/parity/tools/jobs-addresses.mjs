// node tools/jobs-addresses.mjs [--only slug,slug] — the sites the address crawl opens (inventory-app
// M19 story R3, #3063): every site of this run's sitemap that answers, the deployed sites that
// have no export instance, and each one's redirect cases (addresses-redirects.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { OUT, TOOLS } from './lib/paths.mjs';
import { NEW_SITES_PARENT, SITES_WITHOUT_INSTANCE } from './lib/addresses.mjs';

const at = process.argv.indexOf('--only');
const only = at < 0 ? null : process.argv[at + 1].split(',');
const sitemap = JSON.parse(readFileSync(`${OUT}/sitemap.json`, 'utf8')).sites;
const { cases } = JSON.parse(readFileSync(`${TOOLS}/addresses-redirects.json`, 'utf8'));

const sites = [
  ...sitemap.map((s) => ({ slug: s.slug, kind: s.kind, url: s.newUrl, status: s.newStatus })),
  ...SITES_WITHOUT_INSTANCE.map((s) => ({ ...s, url: `${NEW_SITES_PARENT}${s.slug}/`, status: null })),
].filter((s) => !only || only.includes(s.slug));

const jobs = [];
const skipped = [];
for (const s of sites) {
  // A sitemap row whose site answered other than 200: reported, not crawled (comics-library has no
  // Pages site yet). One the sitemap could not reach (0, the network) is crawled: the crawl retries.
  if (s.status && s.status !== 200) {
    skipped.push({ slug: s.slug, reason: `the site answers ${s.status}` });
    continue;
  }
  const base = s.url.endsWith('/') ? s.url : `${s.url}/`;
  const redirects = cases.filter((c) => c.site === s.slug).map((c) => ({ family: c.family, from: `${base}${c.from}`, expect: c.expect }));
  jobs.push({ slug: s.slug, kind: s.kind, url: base, redirects });
}
const unknown = cases.filter((c) => !sites.some((s) => s.slug === c.site)).map((c) => c.site);
if (unknown.length && !only) {
  console.error(`redirect cases for unknown sites: ${[...new Set(unknown)].join(', ')}`);
  process.exit(1);
}
writeFileSync(`${OUT}/jobs-addresses.json`, JSON.stringify(jobs, null, 1));
writeFileSync(`${OUT}/jobs-addresses-skipped.json`, JSON.stringify(skipped, null, 1));
console.log(`${jobs.length} sites, ${jobs.reduce((n, j) => n + j.redirects.length, 0)} redirect cases${skipped.length ? `; skipped ${skipped.map((s) => s.slug).join(', ')}` : ''}`);
