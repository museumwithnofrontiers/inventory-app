// The address gate (inventory-app M19 story R3, #3063): which addresses break ADR 009, the route
// shapes the crawl samples, and the findings it reports. No network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressFindings, crawlFindings, judgeFindings, parseSiteHref, routePattern } from '../tools/lib/addresses.mjs';

const SITE = 'https://museumwithnofrontiers.github.io/islamicart/';
const UUID = '8750b2ef-ed27-560f-a5b8-9740d8ab180c';

test('a link to a new site is read into its site, language, path and query', () => {
  assert.deepEqual(parseSiteHref(`${SITE}#/fr/item/a-palace-d8ab180c?tab=a`), {
    site: 'islamicart',
    url: `${SITE}#/fr/item/a-palace-d8ab180c?tab=a`,
    route: '/fr/item/a-palace-d8ab180c?tab=a',
    lang: 'fr',
    path: '/item/a-palace-d8ab180c',
    query: 'tab=a',
  });
  assert.equal(parseSiteHref(`${SITE}#/en/`).path, '/');
  assert.equal(parseSiteHref('https://museumwithnofrontiers.github.io/my-collection/').route, '/');
  assert.equal(parseSiteHref(`${SITE}index.html#/en/`).site, 'islamicart');
});

test('anything that is not a route of a new site is left alone', () => {
  assert.equal(parseSiteHref(`${SITE}#mwnf-content`), null); // a skip link inside the page
  assert.equal(parseSiteHref('https://www.museumwnf.org/about'), null);
  assert.equal(parseSiteHref('mailto:info@example.org'), null);
  assert.equal(parseSiteHref('https://museumwithnofrontiers.github.io/'), null);
  assert.equal(parseSiteHref(`${SITE}assets/logo.png`), null);
  assert.equal(parseSiteHref('not an address'), null);
});

test('every route carries its language; the bare address negotiates it', () => {
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/item/x-d8ab180c`)), ['no-language']);
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/en/item/x-d8ab180c`)), []);
  assert.deepEqual(addressFindings(parseSiteHref(SITE)), []);
  // A first segment of two letters that is not followed by a slash is a route, not a language.
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/faq`)), ['no-language']);
});

test('no address carries a full UUID, in its path or in a filter', () => {
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/en/item/${UUID}`)), ['full-uuid']);
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/en/partners/results?type=museum&project=${UUID}`)), ['full-uuid']);
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/en/partners/results?project=${encodeURIComponent(UUID)}`)), ['full-uuid']);
  assert.deepEqual(addressFindings(parseSiteHref(`${SITE}#/en/partners/results?partner=d8ab180c`)), []);
});

test("My Collection's add command keeps the full UUID (ADR 009)", () => {
  const add = `https://museumwithnofrontiers.github.io/my-collection/#/en/add?site=islamicart&id=${UUID}`;
  assert.deepEqual(addressFindings(parseSiteHref(add)), []);
  assert.deepEqual(addressFindings(parseSiteHref(`https://museumwithnofrontiers.github.io/my-collection/#/en/item/${UUID}`)), ['full-uuid']);
});

test('the crawl samples a few pages of each route shape', () => {
  const shape = (href) => routePattern(parseSiteHref(href));
  assert.equal(shape(`${SITE}#/en/item/ataifor-bowl-9b4f89d0`), '/item/:ref');
  assert.equal(shape(`${SITE}#/en/item/9b4f89d0`), '/item/:ref');
  assert.equal(shape(`${SITE}#/en/item/${UUID}`), '/item/:ref');
  assert.equal(shape(`${SITE}#/en/exhibition/x-825073f7/theme/y-7175e3fa`), '/exhibition/:ref/theme/:ref');
  assert.equal(shape('https://museumwithnofrontiers.github.io/islamicart-the-mamluks/#/en/theme/2/1'), '/theme/:n/:n');
  assert.equal(shape(`${SITE}#/en/partners/results?type=museum&project=61c1&type=x`), '/partners/results?project&type');
  assert.equal(shape(`${SITE}#/en/`), '/');
  assert.equal(shape(`${SITE}#/en/dynasties`), '/dynasties');
});

test('a crawl reports the not-found pages, the addresses it read and the redirects that missed', () => {
  const findings = crawlFindings({
    slug: 'islamicart',
    pages: [
      { url: SITE, from: null, landed: `${SITE}#/en/`, notFound: false, anchors: [`${SITE}#/en/dynasties`, `${SITE}#/dynasties`, `${SITE}#/en/x?project=${UUID}`] },
      { url: `${SITE}#/en/item/gone-00000000`, from: `${SITE}#/en/`, landed: `${SITE}#/en/item/gone-00000000`, notFound: true, anchors: [] },
      { url: `${SITE}#/en/broken`, from: `${SITE}#/en/`, error: 'Timeout' },
    ],
    redirects: [
      { family: 'website', from: `${SITE}#/item/${UUID}?lang=fr`, expect: '^islamicart#/fr/item/([^/?]+-)?d8ab180c$', landed: `${SITE}#/fr/item/a-palace-d8ab180c`, notFound: false },
      { family: 'website', from: `${SITE}#/dynasties/x`, expect: '^islamicart#/en/dynasty/', landed: `${SITE}#/en/dynasties/x`, notFound: false },
      { family: 'website', from: `${SITE}#/old`, expect: '^islamicart#/en/new$', landed: `${SITE}#/en/old`, notFound: true },
    ],
  });
  assert.deepEqual(
    findings.map((f) => [f.kind, f.href]),
    [
      ['no-language', `${SITE}#/dynasties`],
      ['full-uuid', `${SITE}#/en/x?project=${UUID}`],
      ['not-found', `${SITE}#/en/item/gone-00000000`],
      ['error', `${SITE}#/en/broken`],
      ['redirect', `${SITE}#/dynasties/x`],
      ['not-found', `${SITE}#/old`],
    ],
  );
  assert.equal(findings[2].on, `${SITE}#/en/`);
});

test('where a link lands is judged too', () => {
  const findings = crawlFindings({ slug: 's', pages: [{ url: `${SITE}#/en/a`, landed: `${SITE}#/a?id=${UUID}`, notFound: false, anchors: [] }] });
  assert.deepEqual(findings.map((f) => f.kind), ['no-language', 'full-uuid']);
});

test('a finding is reported once with the pages it was seen on, and the allow-list keeps one with its reason', () => {
  const href = `${SITE}#/dynasties`;
  const judged = judgeFindings(
    [
      { kind: 'no-language', href, site: 'islamicart', on: 'a' },
      { kind: 'no-language', href, site: 'islamicart', on: 'b' },
      { kind: 'no-language', href, site: 'islamicart', on: 'a' },
      { kind: 'full-uuid', href: `${SITE}#/en/kept?id=${UUID}`, site: 'islamicart', on: 'a' },
    ],
    [{ kind: 'full-uuid', href: '#/en/kept\\?', reason: 'a command, not an address' }],
  );
  assert.deepEqual(judged.map((f) => [f.kind, f.count, f.on, f.allowed ?? null]), [
    ['no-language', 3, ['a', 'b'], null],
    ['full-uuid', 1, ['a'], 'a command, not an address'],
  ]);
});
