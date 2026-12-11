// The sites the parity tool compares are the instances that publish a package. The search
// instance names none (ADR 008): before it was left out, a run on local exports
// (--packages local:<dir>) stopped on it.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env.PARITY_PACKAGES = 'local:' + mkdtempSync(join(tmpdir(), 'parity-pkg-'));
const { instances, localRoot } = await import('../tools/lib/pkg.mjs');

test('every instance compared names a package, and the search instance is not one', () => {
  const list = instances();
  assert.ok(list.length > 0);
  for (const inst of list) assert.equal(typeof inst.package_name, 'string', inst.slug);
  assert.equal(list.find((inst) => inst.kind === 'search'), undefined);
});

test('a local export in the data-packages layout is found by its folder', () => {
  const base = process.env.PARITY_PACKAGES.slice('local:'.length);
  const dir = join(base, 'carpets-data');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), '{}');
  try {
    assert.equal(localRoot('@museumwnf/carpets-data'), dir);
    assert.equal(localRoot('@museumwnf/ceramics-data'), null);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
