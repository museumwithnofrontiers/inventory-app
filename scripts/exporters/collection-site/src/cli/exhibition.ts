#!/usr/bin/env node
/**
 * Writes the exhibition contract from an exported collection-site package
 * (inventory-app#2727): the files the exhibition viewer reads, from the
 * model's data only.
 *
 *   npm run exhibition -- output/<slug> [--output output/<slug>-exhibition]
 *
 * `npm run export` runs it too, after the export.
 */
import { resolve } from 'node:path'
import { writeExhibition } from '../core/exhibition.js'
import { loadPackage } from '../core/package.js'

const args = process.argv.slice(2)
const flag = args.indexOf('--output')
const output = flag >= 0 ? args[flag + 1] : undefined
const valueAt = flag >= 0 ? flag + 1 : -1
const dir = args.find((a, i) => !a.startsWith('--') && i !== valueAt)

if (!dir || (flag >= 0 && !output)) {
  console.error('usage: npm run exhibition -- output/<slug> [--output <dir>]')
  process.exit(2)
}

try {
  const source = resolve(dir)
  const target = resolve(output ?? `${source}-exhibition`)
  const summary = writeExhibition(loadPackage(source), target, { log: line => console.log(`  ${line}`) })
  console.log(`exhibition contract: ${summary.files} files in ${target}; languages ${summary.languages.join(', ')}`)
} catch (error: unknown) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
