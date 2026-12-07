#!/usr/bin/env node
/**
 * Exports one collection site's package (inventory-app#2727).
 *
 *   npm run export -- --instance <slug> --base-url https://inventory.metanull.eu
 *   npm run export -- --instance examples/the-hijaz-railway.json --base-url https://inventory.metanull.eu
 *
 *   # stages the exhibition contract into a data-packages checkout, whose
 *   # release workflow publishes it once the pull request carrying it is merged
 *   npm run export -- --instance <slug> --base-url https://inventory.metanull.eu --publish --data-packages ../data-packages
 *
 * Reads the inventory database named by DB_* (read-only) and writes the
 * package into --output (default: output/<slug>), then the exhibition
 * contract made from it into `<output>-exhibition`. `--instance` takes a name
 * of `scripts/exporters/instances/` (as `docker-entrypoint.sh all` passes it)
 * or a path.
 */
import 'dotenv/config'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Command } from 'commander'
import mysql from 'mysql2/promise'
import { MYSQL_CONNECTION_OPTIONS } from '../../../shared/mysql-options.mjs'
import { exportCollectionSite } from '../core/export.js'
import type { Query } from '../core/export.js'
import { instancePath, loadInstance } from '../core/instance.js'
import { writeExhibition } from '../core/exhibition.js'
import { loadPackage } from '../core/package.js'
import { assertDataPackagesCheckout, assertPublishableBaseUrl, stagePackage } from '../core/publish.js'
import { loadSites } from '../../../shared/sites.mjs'
import { withNewSiteLinks } from '../../../shared/new-site-links.mjs'
import { legacyAddressTarget } from '@museumwnf/viewer-core/legacy-addresses'

const INSTANCES_DIR = fileURLToPath(new URL('../../../instances/', import.meta.url))

const program = new Command()
  .name('collection-site-export')
  .requiredOption('--instance <name|path>', 'the instance file (kind "collection"): a name of ../instances/, or a path')
  .option('--output <dir>', 'where the package is written (default: output/<slug>)')
  .option('--base-url <url>', 'the inventory address image URLs start with', process.env['BASE_URL'])
  .option('--package-version <version>', 'the version staged by --publish (default: one patch above the latest)')
  .option('--force', 'accepted for the batch: the output is always replaced', false)
  .option('--publish', 'stage the exhibition contract, with a new version, into the data-packages checkout', false)
  .option('--data-packages <path>', 'checkout of museumwithnofrontiers/data-packages (default: DATA_PACKAGES_DIR)', process.env['DATA_PACKAGES_DIR'] ?? '')
  .option('--npm-registry <url>', 'registry asked for the latest published version', process.env['NPM_REGISTRY'] ?? 'https://registry.npmjs.org')
  .parse()

const options = program.opts<{
  instance: string
  output?: string
  baseUrl?: string
  packageVersion?: string
  publish: boolean
  dataPackages: string
  npmRegistry: string
}>()

async function main(): Promise<void> {
  const instance = loadInstance(instancePath(options.instance, INSTANCES_DIR))
  if (!options.baseUrl || !/^https?:\/\/[^/]+$/.test(options.baseUrl)) {
    throw new Error('--base-url (or BASE_URL) must be an http(s) origin with no trailing slash')
  }
  // Refused before the export, not after it.
  const dataPackagesDir = resolve(options.dataPackages || '.')
  if (options.publish) {
    assertPublishableBaseUrl(options.baseUrl)
    assertDataPackagesCheckout(dataPackagesDir)
  }
  const connection = await mysql.createConnection({
    ...MYSQL_CONNECTION_OPTIONS,
    host: process.env['DB_HOST'] ?? 'localhost',
    port: parseInt(process.env['DB_PORT'] ?? '3306', 10),
    user: process.env['DB_USERNAME'] ?? 'root',
    password: process.env['DB_PASSWORD'] ?? '',
    database: process.env['DB_DATABASE'] ?? 'inventory',
    supportBigNumbers: true,
    dateStrings: true,
  })
  const query: Query = async <T>(sql: string, params: unknown[] = []) => {
    const [rows] = await connection.query(sql, params)
    return rows as T[]
  }
  try {
    const outputDir = resolve(options.output ?? `output/${instance.slug}`)
    // Pass 12: legacy MWNF addresses are written on the new sites.
    const sites = loadSites()
    const newSiteLinks = (value: unknown) => withNewSiteLinks(value, sites, legacyAddressTarget)
    const summary = await exportCollectionSite(query, instance, {
      outputDir,
      baseUrl: options.baseUrl,
      version: options.packageVersion ?? '0.0.0-local',
      log: line => console.log(`  ${line}`),
      newSiteLinks,
    })
    console.log(
      `${instance.slug}: ${summary.files} files in ${outputDir} — ${summary.collections} collections, ` +
        `${summary.placements} placements, ${summary.members} members, ${summary.items} items, ` +
        `${summary.partners} partners; languages ${summary.languages.join(', ')}`
    )
    // The writer stage: the exhibition contract, from the package just written.
    const contractDir = `${outputDir}-exhibition`
    const contract = writeExhibition(loadPackage(outputDir), contractDir, {
      log: line => console.log(`  ${line}`),
      newSiteLinks,
    })
    console.log(`${instance.slug}: exhibition contract, ${contract.files} files in ${contractDir}`)

    if (options.publish) {
      const staged = stagePackage({
        contractDir,
        dataPackagesDir,
        packageName: instance.package_name,
        slug: instance.slug,
        version: options.packageVersion,
        registry: options.npmRegistry,
        log: line => console.log(`  ${line}`),
      })
      if (!staged.changed) {
        console.log(`${instance.package_name}@${staged.version}: unchanged, nothing to publish`)
      } else {
        console.log(`${instance.package_name}@${staged.version}: staged in ${staged.packageDir}`)
        console.log('  Commit it on a branch of data-packages and open a pull request: merging it publishes the version.')
        if (staged.first) {
          console.log(
            `  ${instance.package_name} is new: its first version is published by hand, from that branch, by someone ` +
              `logged in to npm (data-packages: node scripts/publish.mjs --first ${instance.package_name.replace(/^@[^/]+\//, '')})`
          )
        }
      }
    }
  } finally {
    await connection.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
