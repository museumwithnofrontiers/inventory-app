// node --test scripts/minisites/legacy-minisite.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { themeCss } from './legacy-theme.mjs'
import {
  artintroId, banner, curators, design, deterministicUuid, exhibitionId, familyFiles, familyOf, legacyFileName, mapCount, menuSecondColumnFrom,
  siteReadme, socialLinks,
} from './legacy-minisite.mjs'

test('ids are the importer’s own UUIDv5 of the backward_compatibility', () => {
  assert.equal(deterministicUuid('collection:mwnf3:exhibitions:13'), 'da493358-92ba-5a20-8866-fa30fb03bfb2')
  assert.equal(deterministicUuid('partner:mwnf3:museums:mus01:tn'), 'ee0a71f8-dc12-5d5d-b02a-4402969e8274')
})

test('the exhibition is the last assignment the pages run, not a commented-out one', () => {
  const config = `/*\n    $_SESSION["exhibition"] = 15;\n*/\n    $_SESSION["exhibition"] = 13;\n`
  assert.equal(exhibitionId(config), '13')
})

test('reads HOMELOGOS: partners by their legacy key, and names legacy wrote out', () => {
  const config = `
    $HOMELOGOS = array(
        array(
            "name" => $toolclass->getMuseumName("Mus01;tn", '', $mysqli_conn).", ".$NAVLNGCOUNTRIES['tn'],
            "link" => DISCOVERISLAMICART_WEBSITE_URL."/pm_partner.php?theme=ISL&id=Mus01;tn",
            "image" => "../sponsor_logo/TN-13.gif",
            "rightmargin" => "35"
        ),
        array(
            "name" => "EGE University".", Izmir, ".$NAVLNGCOUNTRIES['tr'],
            "link" => "#",
            "image" => "../sponsor_logo/TU-42.gif",
            "rightmargin" => "15"
        )
    );`
  assert.deepEqual(curators(config, { tn: 'tun', tr: 'tur' }), [
    { partner: 'ee0a71f8-dc12-5d5d-b02a-4402969e8274', logo: 'legacy/TN-13.gif', space: 35 },
    { name: 'EGE University, Izmir', country: 'tur', href: '#', logo: 'legacy/TU-42.gif', space: 15 },
  ])
})

test('the menu’s second column, and the maps legacy listed and drew', () => {
  assert.equal(menuSecondColumnFrom('<?php\n$_HOME_MENU_COL2 = 7;\n'), 7)
  assert.equal(menuSecondColumnFrom('<?php\n'), null)
  const isl = '$INTROPAGE_HAVEMAP = array("10","13","27");'
  assert.equal(mapCount(isl, '13', ['map_en.jpg']), 1)
  assert.equal(mapCount(isl, '27', ['map_en.jpg', 'map2_en.jpg']), 2)
  assert.equal(mapCount(isl, '19', ['map_en.jpg']), 0)
})

test('Baroque Art: museum and institution partners, with the city and country printed after the name', () => {
  const config = `
        $HOMELOGOS = array(
        array(
            "name" => $museumToolClass->getMuseumName("Mus11;cz", '', $mysqli_conn).", Brno, ".$NAVLNGCOUNTRIES['cz'],
            "link" => DISCOVERBAROQUEART_WEBSITE_URL . '/pm_partner.php?id=Mus11;cz&type=museum&theme=BAR&',
            "image" => "../sponsor_logo/CZ-46.png",
            "rightmargin" => "35"
        ),
        array(
            "name" => $instToolClass->getInstitutionName("Mon11;hu", '', $mysqli_conn).", Budapest, ".$NAVLNGCOUNTRIES['hu'],
            "link" => DISCOVERBAROQUEART_WEBSITE_URL . "/pm_partner.php?id=Mon11;hu&type=institution&theme=BAR&",
            "image" => "../sponsor_logo/HU-43.png",
            "rightmargin" => "35"
        ));`
  assert.deepEqual(curators(config, { cz: 'cze', hu: 'hun' }), [
    { partner: 'f446146a-791c-5ab5-a762-4bd0263541be', place: 'Brno', country: 'cze', logo: 'legacy/CZ-46.png', space: 35 },
    { partner: '6a136d05-856b-5321-aaeb-eba1b39136a2', place: 'Budapest', country: 'hun', logo: 'legacy/HU-43.png', space: 35 },
  ])
})

test('Baroque Art: an entry with no name and no link keeps its logo', () => {
  const config = `$HOMELOGOS = array(\n array(\n "name" => '',\n "link" => '',\n "image" => "../sponsor_logo/x.gif",\n "rightmargin" => "35"\n ));`
  assert.deepEqual(curators(config, {}), [{ name: '', href: '', logo: 'legacy/x.gif', space: 35 }])
})

test('who designed the exhibition: Baroque Art names one, ISL none', () => {
  const config = `
        $designBy  = 'Yasar University Izmir, Turkey';
        $designLogo  = '../sponsor_logo/yasar.png';
        $designUrl = 'http://www.yasar.edu.tr/en/';`
  assert.deepEqual(design(config), {
    name: 'Yasar University Izmir, Turkey',
    logo: 'legacy/yasar.png',
    href: 'http://www.yasar.edu.tr/en/',
  })
  assert.equal(design('$_SESSION["exhibition"] = 13;'), null)
})

test('the family is the folder the exhibition sits in', () => {
  assert.equal(familyOf('exhibitions/BAR/absolutism').parent, 'baroqueart')
  assert.equal(familyOf('exhibitions/ISL/the_abbasids').exhibitions, 'https://islamicart.museumwnf.org/exhibitions/ISL')
  assert.throws(() => familyOf('exhibitions/SH/travelling'), /no known family/)
})
test("a site reads its family's label set and opens with its family's window title", () => {
  const files = {
    packageJson: '{\n  "name": "x",\n  "viewerI18n": { "class": "minisite", "namespace": "absolutism" }\n}\n',
    indexHtml: '<title>Discover Islamic Art Virtual Exhibitions | Absolutism</title>',
  }
  const own = familyFiles(files, familyOf('exhibitions/BAR/absolutism'))
  assert.deepEqual(JSON.parse(own.packageJson).viewerI18n, { class: 'minisiteBaroque', namespace: 'absolutism' })
  assert.equal(own.indexHtml, '<title>Discover Baroque Art Virtual Museum | Absolutism</title>')
  assert.match(own.texts, /from '@museumwnf\/viewer-i18n\/minisiteBaroque'/)
  assert.equal(familyFiles(files, familyOf('exhibitions/ISL/the_abbasids')).indexHtml, files.indexHtml)
})
test("Baroque Art's home picture: drawn by the stylesheet, and in the folder", () => {
  const styles = '#banner{ position:absolute; top:-600px; background-image: url(images/banner.png); }'
  assert.equal(banner(styles, ['banner.png']), 'legacy/banner.png')
  assert.equal(banner(styles, []), null)
  assert.equal(banner('#header { color: red; }', ['banner.png']), null)
})
test("the Artistic Introduction: its family, its collection's id, and the menu its config sets after index.php", () => {
  const family = familyOf('islamicart/www.discoverislamicart.org/gai/ISL')
  assert.equal(family.key, 'GAI')
  assert.equal(family.labels, 'minisiteArtIntro')
  assert.equal(artintroId('    $_SESSION["artintro"] = 1;\n'), '1')
  assert.equal(deterministicUuid('collection:mwnf3:artintros:1'), 'e2c12e55-44f5-5291-ad8b-8fa7958dbad2')
  assert.equal(menuSecondColumnFrom('    $_HOME_MENU_COL2 = 6 ;\n'), 6)
})

test("the Artistic Introduction's social-media links: the ones its home page shows, not the commented-out ones", () => {
  const index = `
<!--<div id="social-media"><a href="https://old.example/"><i class="fa fa-facebook-f"></i></a></div>-->
<div id="social-media"><a href="https://www.youtube.com/x" target="_blank"><svg class="svg-inline--fa" data-icon="square-youtube" viewBox="0 0 448 512" xmlns="http://www.w3.org/2000/svg"><path d="M0 0"></path></svg></a><a href="https://www.weibo.com/1?a=1&amp;b=2" target="_blank"><svg data-icon="weibo" viewBox="0 0 512 512"><path d="M1 1"></path></svg></a></div><br/>`
  const links = socialLinks(index)
  assert.deepEqual(links.map(({ href, name, aspect }) => ({ href, name, aspect })), [
    { href: 'https://www.youtube.com/x', name: 'square-youtube', aspect: 0.875 },
    { href: 'https://www.weibo.com/1?a=1&b=2', name: 'weibo', aspect: 1 },
  ])
  assert.match(links[0].svg, /^<svg[^>]*data-icon="square-youtube"/)
})

test("Discover Baroque Art's sites name their own template and stylesheet, Discover Islamic Art's theirs", () => {
  const bar = siteReadme({ slug: 'baroqueart-absolutism', name: 'Absolutism', legacyFolder: 'absolutism', family: familyOf('exhibitions/BAR/absolutism') })
  assert.match(bar, /\[`baroqueart-minisite-template`\]/)
  assert.doesNotMatch(bar, /`minisite-template`|the map and the zoom|maps/)
  assert.match(bar, /every Discover Baroque Art mini-site/)
  const isl = siteReadme({ slug: 'islamicart-the-abbasids', name: 'The Abbasids', legacyFolder: 'the_abbasids', family: familyOf('exhibitions/ISL/the_abbasids') })
  assert.match(isl, /\[`minisite-template`\]/)
  assert.match(isl, /the credits, the map and the zoom/)
  const folder = mkdtempSync(join(tmpdir(), 'theme-'))
  writeFileSync(join(folder, '_styles.css'), '#footer { height: 18px; }')
  assert.match(themeCss(folder, 'Absolutism', { stylesheet: familyOf('exhibitions/BAR/absolutism').stylesheet }), /viewer-layout's minisite-baroqueart\.css lays/)
  assert.match(themeCss(folder, 'The Abbasids'), /viewer-layout's minisite\.css lays/)
})

test('a home title or description placed from the right keeps its offset', () => {
  // Reformation, Crusader and Women place them so; without the token they
  // fell to the left edge.
  const folder = mkdtempSync(join(tmpdir(), 'theme-'))
  writeFileSync(join(folder, '_styles.css'), '#homeTitle { right: 33px; top: 60px } #homeDescription { right: 33px }')
  writeFileSync(join(folder, '_styles_ar.css'), '#homeTitle { right: 242px }')
  const theme = themeCss(folder, 'Reformation')
  assert.match(theme, /:root \{[^}]*--minisite-home-title-right: 33px;[^}]*--minisite-home-description-right: 33px;/)
  assert.match(theme, /\[dir='rtl'\] \{[^}]*--minisite-home-title-right: 242px;/)
  assert.doesNotMatch(theme, /--minisite-home-title-left/)
})

test('a font shorthand resets the longhands written before it, not after it', () => {
  // Reformation's #homePartners .txt: the line height before the shorthand
  // never applied on legacy.
  const folder = mkdtempSync(join(tmpdir(), 'theme-'))
  writeFileSync(join(folder, '_styles.css'), [
    '#homePartners .txt { line-height: 14px; font: Normal 9px verdana; }',
    '.homePartners_tab { width: 130px; font: Normal 9px/12px verdana; line-height: 14px; padding-right: 20px; }',
  ].join('\n'))
  const theme = themeCss(folder, 'Reformation', { stylesheet: 'minisite-baroqueart.css' })
  assert.doesNotMatch(theme, /--minisite-partners-line-height/)
  assert.match(theme, /--minisite-partners-tab-padding-right: 20px;/)
})

test("the Artistic Introduction's own tokens are written for it alone", () => {
  const folder = mkdtempSync(join(tmpdir(), 'theme-'))
  writeFileSync(join(folder, '_styles.css'), '#exh_image { width: 340px; } #footer { height: 18px; }')
  const exhibition = themeCss(folder, 'An exhibition')
  assert.doesNotMatch(exhibition, /--minisite-artintro-/)
  assert.match(exhibition, /--minisite-footer-height: 18px;/)
  assert.match(themeCss(folder, 'The introduction', { artintro: true }), /--minisite-artintro-image-width: 340px;/)
})

test('a picture is written under its ISO name and read from legacy under legacy’s', () => {
  assert.equal(legacyFileName('logo_sv.gif'), 'logo_se.gif')
  assert.equal(legacyFileName('map2_sv.jpg'), 'map2_se.jpg')
  assert.equal(legacyFileName('logo_ar.gif'), 'logo_ar.gif')
  assert.equal(legacyFileName('home_bg_ar.jpg'), 'home_bg_ar.jpg')
  assert.equal(legacyFileName('print_dark.gif'), 'print_dark.gif')
})
