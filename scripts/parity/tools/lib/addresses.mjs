// The addresses of the new sites, judged by ADR 009 (inventory-app M19, story R3 #3063). Pure
// functions, no browser: the crawl (tools/addresses.mjs) collects the links and where they land,
// compare-addresses.mjs judges them with these.
//
// A finding's kind:
//   not-found    a visited link (or a redirect case) landed on the site's not-found page
//   full-uuid    an address carries a full inventory UUID, in its path or its query
//   no-language  an address of a site's routes has no language as its first segment (#/<lang>/…)
//   redirect     an old address did not land where ADR 009 says it should
//   error        the page could not be opened

// Every new site is a GitHub Pages project of the organisation, its routes after `#`.
export const NEW_SITES_PARENT = 'https://museumwithnofrontiers.github.io/';

// Deployed sites the sitemap doesn't list, as they have no instance under
// scripts/exporters/instances: the address crawl opens them too.
export const SITES_WITHOUT_INSTANCE = [
  { slug: 'my-collection', kind: 'standalone' }, // reads no data package of its own
  { slug: 'pilot-stations-of-the-levant', kind: 'exhibition' }, // its package is built outside the export batch
];

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const SHORT_REF = /(^|-)[0-9a-f]{8}$/;
const LANGUAGE = /^\/([a-z]{2})(?=\/|$)/;

// ADR 009, "The global search and My Collection": `/add?site=<slug>&id=<uuid>` keeps the full
// UUID. It is a command, not a record address, and My Collection refuses anything else.
const UUID_COMMANDS = [{ site: 'my-collection', path: '/add' }];

/**
 * A link to one of the new sites: { site, url, route, lang, path, query }, or null for anything
 * else (another host, a fragment of the same page such as `#mwnf-content`, mailto:, …).
 * `route` is what follows `#` (`/en/item/x-12345678?tab=a`), '/' for the site's bare address;
 * `path` is the route without its language and query; `query` the part after `?`, without it.
 * `url` is the address with the site's own form: the base and `#` + route.
 */
export function parseSiteHref(href) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (`${url.origin}/` !== NEW_SITES_PARENT) return null;
  const site = url.pathname.split('/').filter(Boolean)[0];
  if (!site) return null;
  const base = `${NEW_SITES_PARENT}${site}/`;
  // The bare address of a site (with or without its index file): the site negotiates the language.
  const rest = url.pathname.slice(site.length + 1);
  if (rest !== '/' && rest !== '/index.html') return null;
  const hash = url.hash.replace(/^#/, '');
  if (hash && !hash.startsWith('/')) return null; // an anchor inside the page
  const route = hash || '/';
  const at = route.indexOf('?');
  const withLang = at < 0 ? route : route.slice(0, at);
  const query = at < 0 ? '' : route.slice(at + 1);
  const match = LANGUAGE.exec(withLang);
  const lang = match ? match[1] : null;
  const path = match ? withLang.slice(3) || '/' : withLang;
  return { site, url: `${base}#${route}`, route, lang, path, query };
}

/** The rules every address of a new site keeps (ADR 009 §2 and §3): a list of finding kinds. */
export function addressFindings(address) {
  const findings = [];
  // `/` alone negotiates the language (§3.2): the site's bare address is a valid link.
  if (!address.lang && address.route !== '/') findings.push('no-language');
  const command = UUID_COMMANDS.some((c) => c.site === address.site && c.path === address.path);
  if (!command && (UUID.test(address.path) || UUID.test(decodeQuery(address.query)))) findings.push('full-uuid');
  return findings;
}

function decodeQuery(query) {
  try {
    return decodeURIComponent(query);
  } catch {
    return query;
  }
}

/**
 * The shape of a route, to visit a few pages of each kind rather than every record: a record
 * reference (`<slug>-<short id>`, a short id, a full UUID) becomes `:ref`, a number `:n`, and the
 * query keeps its names only. `/item/ataifor-bowl-9b4f89d0` → `/item/:ref`;
 * `/partners/results?type=museum&project=61c1` → `/partners/results?project&type`.
 */
export function routePattern(address) {
  const segments = address.path
    .split('/')
    .filter(Boolean)
    .map((s) => (UUID.test(s) || SHORT_REF.test(s) ? ':ref' : /^\d+$/.test(s) ? ':n' : s));
  const keys = [...new URLSearchParams(address.query).keys()].sort();
  return `/${segments.join('/')}${keys.length ? `?${[...new Set(keys)].join('&')}` : ''}`;
}

/**
 * Whether a landing address matches a redirect case's expectation: a regular expression on
 * `<site>#<route>` (`islamicart#/fr/item/a-palace-d8ab180c`), so a case may land on another site.
 */
export function landsWhereExpected(landedHref, expect) {
  const landed = parseSiteHref(landedHref ?? '');
  return !!landed && new RegExp(expect).test(`${landed.site}#${landed.route}`);
}

/**
 * One crawl's findings, from a site's result file (tools/addresses.mjs):
 * { pages: [{ url, landed, notFound, error, anchors: [href…] }], redirects: [{ from, expect, landed, notFound, error }] }.
 * Each finding: { kind, href, site, on (the page it was found on, or the redirect case) }.
 */
export function crawlFindings(result) {
  const findings = [];
  for (const page of result.pages ?? []) {
    if (page.error) findings.push({ kind: 'error', href: page.url, site: result.slug, on: page.from ?? null, detail: page.error });
    else if (page.notFound) findings.push({ kind: 'not-found', href: page.url, site: result.slug, on: page.from ?? null });
    const landed = page.landed ? parseSiteHref(page.landed) : null;
    if (landed) for (const kind of addressFindings(landed)) findings.push({ kind, href: page.landed, site: result.slug, on: page.url, detail: 'where the link landed' });
    for (const href of page.anchors ?? []) {
      const address = parseSiteHref(href);
      if (!address) continue;
      for (const kind of addressFindings(address)) findings.push({ kind, href, site: result.slug, on: page.landed ?? page.url });
    }
  }
  for (const r of result.redirects ?? []) {
    const on = `redirect case: ${r.family}`;
    if (r.error) findings.push({ kind: 'error', href: r.from, site: result.slug, on, detail: r.error });
    else if (r.notFound) findings.push({ kind: 'not-found', href: r.from, site: result.slug, on });
    else if (!landsWhereExpected(r.landed, r.expect)) {
      findings.push({ kind: 'redirect', href: r.from, site: result.slug, on, detail: `landed on ${r.landed}, expected ${r.expect}` });
    }
  }
  return findings;
}

/**
 * One finding per kind and address, with every page it was seen on (the first few kept), and
 * the allow-list's verdict: an entry { kind, href (a regular expression), reason } keeps one.
 */
export function judgeFindings(findings, allow = []) {
  const byKey = new Map();
  for (const f of findings) {
    const key = `${f.kind} ${f.href}`;
    const entry = byKey.get(key) ?? { kind: f.kind, href: f.href, site: f.site, detail: f.detail ?? null, on: [], count: 0 };
    entry.count++;
    if (f.on && entry.on.length < 3 && !entry.on.includes(f.on)) entry.on.push(f.on);
    byKey.set(key, entry);
  }
  return [...byKey.values()].map((entry) => {
    const kept = allow.find((a) => a.kind === entry.kind && new RegExp(a.href).test(entry.href));
    return kept ? { ...entry, allowed: kept.reason } : entry;
  });
}
