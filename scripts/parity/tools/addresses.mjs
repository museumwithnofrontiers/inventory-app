// Runs in the parity service (playwright):
//   node tools/addresses.mjs <jobs.json> [--per-pattern N] [--max-pages N] [--concurrency N]
// jobs.json: [{ slug, url, redirects: [{ family, from, expect }] }] (jobs-addresses.mjs).
//
// The crawl of inventory-app M19 story R3 (#3063). For each site, from its bare address:
//   1. a breadth-first walk of its own links, at most --per-pattern pages of each route shape
//      (lib/addresses.mjs routePattern: `/item/:ref`, `/theme/:n/:n`, …) and --max-pages in all.
//      Every page records where it landed, whether it is the not-found page (`.vc-not-found`,
//      viewer-core's NotFoundView, which the record views render for a missing record too) and
//      every link it holds, shown or not;
//   2. its redirect cases: an old address, opened, must land where ADR 009 says.
// Then the links to another new site, at most --per-pattern of each target site and shape, are
// opened the same way. Writes addresses/<slug>.json per site, and addresses/cross-site.json;
// compare-addresses.mjs judges them.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { WORK } from './lib/paths.mjs';
import { parseSiteHref, routePattern } from './lib/addresses.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at < 0 ? fallback : Number(args[at + 1]);
};
const [jobsFile] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const PER_PATTERN = option('--per-pattern', 3);
const MAX_PAGES = option('--max-pages', 150);
const CONCURRENCY = option('--concurrency', 4);
const OUT_DIR = `${WORK}/addresses`;
mkdirSync(OUT_DIR, { recursive: true });
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });

/** A tab that knows when the page has settled: no request in flight for 600 ms, 20 s at most. */
async function openTab(within = context) {
  let page;
  let inflight = 0;
  const fresh = async () => {
    if (page) await page.close().catch(() => {});
    page = await within.newPage();
    inflight = 0;
    page.on('request', () => inflight++);
    page.on('requestfinished', () => inflight--);
    page.on('requestfailed', () => inflight--);
  };
  await fresh();
  const settle = async () => {
    const start = Date.now();
    let quiet = Date.now();
    while (Date.now() - start < 20000) {
      await page.waitForTimeout(100);
      if (inflight > 0) quiet = Date.now();
      else if (Date.now() - quiet > 600) return;
    }
  };
  const read = async (url) => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await settle();
    return page.evaluate(() => ({
      landed: location.href,
      notFound: !!document.querySelector('.vc-not-found'),
      anchors: [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href))],
    }));
  };
  // One address: where it lands, whether that is the not-found page, the links it holds.
  // A hash change within a site is a navigation of the single-page app, not a reload. A failure
  // of the network (a name that does not resolve, a reset, a timeout) is tried again, six times
  // over about three minutes: it says nothing about the address. A visit that has not answered in 90 s (a page
  // that never lets the evaluation run) is a timeout, and the tab is replaced.
  const visit = async (url) => {
    let error = null;
    for (let attempt = 1; attempt <= 6; attempt++) {
      let timer;
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timeout: no answer in 90 s')), 90000);
      });
      try {
        return await Promise.race([read(url), deadline]);
      } catch (e) {
        error = String(e).split('\n')[0];
        if (/no answer in 90 s/.test(error)) await fresh();
        if (!/net::ERR_|Timeout|ECONN|socket/i.test(error)) break;
        await page.waitForTimeout(10000 * attempt);
      } finally {
        clearTimeout(timer);
      }
    }
    return { error };
  };
  return { close: () => page.close().catch(() => {}), visit };
}

const crossSite = new Map(); // `${target site} ${pattern}` → [{ url, from }]

async function crawl(job) {
  const tab = await openTab();
  const seen = new Set();
  const perPattern = new Map();
  const queue = [{ url: job.url, from: null }];
  const pages = [];
  const take = (address, from) => {
    if (seen.has(address.url)) return;
    const pattern = routePattern(address);
    const n = perPattern.get(pattern) ?? 0;
    if (n >= PER_PATTERN) return;
    perPattern.set(pattern, n + 1);
    seen.add(address.url);
    queue.push({ url: address.url, from });
  };
  while (queue.length && pages.length < MAX_PAGES) {
    const { url, from } = queue.shift();
    const result = await tab.visit(url);
    pages.push({ url, from, ...result });
    if (result.landed) {
      const landed = parseSiteHref(result.landed);
      if (landed) seen.add(landed.url);
    }
    for (const href of result.anchors ?? []) {
      const address = parseSiteHref(href);
      if (!address) continue;
      if (address.site === job.slug) take(address, result.landed ?? url);
      else {
        const key = `${address.site} ${routePattern(address)}`;
        const list = crossSite.get(key) ?? [];
        if (list.length < PER_PATTERN && !list.some((l) => l.url === address.url)) list.push({ url: address.url, from: result.landed ?? url });
        crossSite.set(key, list);
      }
    }
  }
  await tab.close();
  // Each redirect case in a browser of its own: the sites share one origin, and a language a
  // case or the walk chose is remembered there, which would change where the next case lands.
  const redirects = [];
  for (const r of job.redirects ?? []) {
    const fresh = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });
    const own = await openTab(fresh);
    redirects.push({ ...r, ...(await own.visit(r.from)), anchors: undefined });
    await fresh.close();
  }
  const patterns = Object.fromEntries(perPattern);
  writeFileSync(`${OUT_DIR}/${job.slug}.json`, JSON.stringify({ slug: job.slug, url: job.url, perPattern: PER_PATTERN, maxPages: MAX_PAGES, patterns, pages, redirects }));
  return pages.length;
}

// A few sites at a time, each in its own tab.
let next = 0;
let done = 0;
async function worker() {
  while (next < jobs.length) {
    const job = jobs[next++];
    const n = await crawl(job);
    console.error(`  ${++done}/${jobs.length} ${job.slug}: ${n} pages`);
  }
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));

// The links to another site, once the walk of every site has gathered them.
const targets = [...crossSite.values()].flat();
const crossPages = new Array(targets.length);
let nextTarget = 0;
async function crossWorker() {
  const tab = await openTab();
  while (nextTarget < targets.length) {
    const i = nextTarget++;
    crossPages[i] = { url: targets[i].url, from: targets[i].from, ...(await tab.visit(targets[i].url)), anchors: undefined };
    if ((i + 1) % 200 === 0) console.error(`  cross-site ${i + 1}/${targets.length}`);
  }
  await tab.close();
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, crossWorker));
writeFileSync(`${OUT_DIR}/cross-site.json`, JSON.stringify({ slug: 'cross-site', perPattern: PER_PATTERN, pages: crossPages }));
await browser.close();
console.log(`crawled ${jobs.length} sites; ${crossPages.length} cross-site links opened`);
