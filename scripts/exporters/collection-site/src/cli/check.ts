#!/usr/bin/env node
/**
 * Checks an exported collection-site package for what an exhibition website
 * needs (src/core/readiness.ts), and writes the findings next to it.
 *
 *   npm run check -- output/<slug> [--languages eng,fra]
 *
 * --languages names the site's language builds (inventory language ids).
 * Without it, the site's languages are those its root collection has a title in.
 * English is always checked (readiness.ts BASE_LANGUAGE).
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadPackage } from '../core/package.js'
import { checkReadiness } from '../core/readiness.js'
import { parseCheckArgs } from './check-args.js'

const { dir: given, languages } = parseCheckArgs(process.argv.slice(2))
if (!given) {
  console.error('usage: npm run check -- output/<slug> [--languages eng,fra]')
  process.exit(2)
}
const dir = resolve(given)
const readiness = checkReadiness(loadPackage(dir), languages)
writeFileSync(`${dir}.readiness.json`, JSON.stringify(readiness, null, 2) + '\n')

console.log(`${dir}: languages ${readiness.languages.join(', ') || '(none)'}; ${JSON.stringify(readiness.counts)}`)
console.log(`  member texts by context: ${JSON.stringify(readiness.textContexts)}`)
for (const f of readiness.findings) {
  console.log(`  ${f.severity.padEnd(7)} ${f.code.padEnd(19)} ${String(f.ids.length).padStart(4)}  ${f.message}`)
}
if (readiness.findings.length === 0) console.log('  no findings')
