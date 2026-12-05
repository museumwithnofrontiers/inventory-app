// node --test scripts/minisites/sharinghistory-minisite.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { instanceOf, settingsOf, siteReadme, slugOf } from './sharinghistory-minisite.mjs'

test('a slug is the title in kebab case', () => {
  assert.equal(slugOf('Economy and Trade'), 'economy-and-trade')
  assert.equal(slugOf('Travelling'), 'travelling')
  assert.equal(slugOf('Cities and Urban Spaces'), 'cities-and-urban-spaces')
})

test("the instance names the exhibition's collection and holds no legacy setting", () => {
  const instance = instanceOf({ collectionId: '77fd6ce2-6118-5d1c-a682-046646e098fb', name: 'Travelling' })
  assert.deepEqual(instance, {
    kind: 'minisite',
    slug: 'sharinghistory-travelling',
    name: 'Travelling',
    exporter: 'sharinghistory',
    parent: 'sharinghistory',
    collection_id: '77fd6ce2-6118-5d1c-a682-046646e098fb',
    partner_ids: [],
    package_name: '@museumwnf/sharinghistory-travelling-data',
  })
  assert.throws(() => instanceOf({ collectionId: '11', name: 'Travelling' }), /Not a collection id/)
})

test('a new site starts with its family and no logos', () => {
  assert.deepEqual(settingsOf(), { family: 'SH', logos: [] })
})

test("the site's README names its package and reads no legacy", () => {
  const readme = siteReadme({ slug: 'sharinghistory-travelling', name: 'Travelling' })
  assert.match(readme, /@museumwnf\/sharinghistory-travelling-data/)
  assert.doesNotMatch(readme, /museumwnf\.org|eId/)
})
