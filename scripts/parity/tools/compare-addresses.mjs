// node tools/compare-addresses.mjs <jobs.json> — the address gate (inventory-app M19 story R3, #3063).
// Reads the crawl's addresses/<slug>.json and addresses/cross-site.json, judges them with
// lib/addresses.mjs and addresses-allow.json, and writes out/addresses.md and .json.
// Exit 1 when a finding is not allowed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { OUT, TOOLS, WORK } from './lib/paths.mjs';
import { crawlFindings, judgeFindings } from './lib/addresses.mjs';

const [jobsFile] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const allow = JSON.parse(readFileSync(`${TOOLS}/addresses-allow.json`, 'utf8')).allow;
const skipped = existsSync(`${OUT}/jobs-addresses-skipped.json`) ? JSON.parse(readFileSync(`${OUT}/jobs-addresses-skipped.json`, 'utf8')) : [];
const read = (slug) => {
  const file = `${WORK}/addresses/${slug}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};

const perSite = [];
const all = [];
const missing = [];
for (const job of jobs) {
  const result = read(job.slug);
  if (!result) {
    missing.push(job.slug);
    continue;
  }
  const anchors = new Set(result.pages.flatMap((p) => p.anchors ?? []));
  perSite.push({
    slug: job.slug,
    kind: job.kind,
    pages: result.pages.length,
    patterns: Object.keys(result.patterns ?? {}).length,
    links: anchors.size,
    redirects: result.redirects.length,
  });
  all.push(...crawlFindings(result));
}
const cross = read('cross-site');
if (cross) all.push(...crawlFindings(cross));

const judged = judgeFindings(all, allow);
const failing = judged.filter((f) => !f.allowed);
const kept = judged.filter((f) => f.allowed);
const totals = {
  sites: perSite.length,
  pages: perSite.reduce((n, s) => n + s.pages, 0),
  links: perSite.reduce((n, s) => n + s.links, 0),
  crossSite: cross?.pages.length ?? 0,
  redirects: perSite.reduce((n, s) => n + s.redirects, 0),
  failing: failing.length,
  allowed: kept.length,
};
writeFileSync(`${OUT}/addresses.json`, JSON.stringify({ totals, perSite, failing, allowed: kept, skipped, missing }, null, 1));

const byKind = (list) => Object.entries(Object.groupBy(list, (f) => f.kind));
const row = (f) => `| ${f.site} | \`${f.href}\` | ${f.count} | ${f.on.map((o) => `\`${o}\``).join('<br>')} | ${f.detail ?? ''}${f.allowed ? ` — kept: ${f.allowed}` : ''} |`;
const md = [
  '# Addresses (inventory-app M19 R3, #3063)',
  '',
  `${totals.sites} sites crawled: ${totals.pages} pages opened (at most ${cross?.perPattern ?? '?'} of each route shape per site), ${totals.links} distinct links read and checked against the address rules, ${totals.crossSite} links to another site opened, ${totals.redirects} redirect cases.`,
  '',
  `**${failing.length ? `GATE FAILED: ${failing.length} finding(s)` : 'Gate passed: no finding'}**${kept.length ? `, ${kept.length} kept on purpose (addresses-allow.json)` : ''}.`,
  '',
  ...(skipped.length ? ['Not crawled: ' + skipped.map((s) => `${s.slug} (${s.reason})`).join(', ') + '.', ''] : []),
  ...(missing.length ? [`No crawl result for: ${missing.join(', ')}.`, ''] : []),
  ...byKind(failing).flatMap(([kind, list]) => [`## ${kind} (${list.length})`, '', '| Site | Address | Seen | On | Detail |', '|---|---|---|---|---|', ...list.map(row), '']),
  ...(kept.length ? ['## Kept on purpose', '', '| Site | Address | Seen | On | Detail |', '|---|---|---|---|---|', ...kept.map(row), ''] : []),
  '## Per site',
  '',
  '| Site | Kind | Pages | Route shapes | Links | Redirect cases |',
  '|---|---|---|---|---|---|',
  ...perSite.map((s) => `| ${s.slug} | ${s.kind} | ${s.pages} | ${s.patterns} | ${s.links} | ${s.redirects} |`),
  '',
];
writeFileSync(`${OUT}/addresses.md`, md.join('\n'));
console.log(`addresses: ${totals.sites} sites, ${totals.pages} pages, ${failing.length} failing, ${kept.length} kept`);
process.exit(failing.length || missing.length ? 1 : 0);
