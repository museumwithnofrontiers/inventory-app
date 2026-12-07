import { existsSync, mkdirSync, rmSync } from 'fs'
import { resolve } from 'path'
import chalk from 'chalk'
import { Database } from '../core/database.js'
import { assertNoDraftItems } from '../../../shared/drafts.mjs'
import { Logger } from '../core/logger.js'
import { PublishManager, assertPublishableBaseUrl } from '../core/publish-manager.js'
import type { ExportContext } from '../core/types.js'
import {
  CollectionExporter,
  CountryExporter,
  GlossaryExporter,
  ItemExporter,
  LanguageExporter,
  ManifestExporter,
  PartnerExporter,
} from '../exporters/index.js'
import { loadMinisiteInstance } from './instance.js'
import { resolveScope } from './scope.js'
import { MinisiteFieldsExporter } from './fields-exporter.js'
import { loadSiteInstance } from '../core/site-instance.js'
import { loadSites } from '../../../shared/sites.mjs'
import { withNewSiteLinks } from '../../../shared/new-site-links.mjs'
import { legacyAddressTarget } from '@museumwnf/viewer-core/legacy-addresses'

export interface MinisiteOptions {
  force: boolean
  outputDir: string
  baseUrl: string
  publish: boolean
  dataPackages: string
  packageVersion?: string
  npmRegistry?: string
}

/**
 * `--minisite <slug>`: export (and with --publish, stage into data-packages) one mini-site's
 * package from the database: the islamicart exporters, each narrowed to the
 * mini-site's scope (src/minisite/scope.ts), in the same shapes. What a
 * mini-site never shows is left out: dynasties (its captions print the
 * item's own dynasty text) and timelines.
 */
export async function runMinisite(ref: string, options: MinisiteOptions): Promise<void> {
  const logger = new Logger('Minisite')
  const instance = loadMinisiteInstance(ref)
  const site = loadSiteInstance()
  const outputBaseDir = resolve(process.cwd(), options.outputDir)
  const outputDir = resolve(outputBaseDir, instance.slug)
  const registry = options.npmRegistry || process.env['NPM_REGISTRY'] || 'https://registry.npmjs.org'

  console.log(chalk.bold.cyan(`MINI-SITE ${instance.slug}`) + chalk.gray(` — collection ${instance.collectionId}`))
  if (existsSync(outputDir)) {
    if (!options.force) throw new Error(`Output directory already exists: ${outputDir} (use --force)`)
    rmSync(outputDir, { recursive: true, force: true })
  }
  mkdirSync(outputDir, { recursive: true })

  const publishManager = new PublishManager({
    outputDir,
    dataPackagesDir: resolve(process.cwd(), options.dataPackages),
    packageName: instance.packageName,
    siteName: instance.name,
    logger,
    author: process.env['PACKAGE_AUTHOR'],
    license: process.env['PACKAGE_LICENSE'],
    registry,
  })
  if (options.publish) {
    assertPublishableBaseUrl(options.baseUrl)
    publishManager.assertDataPackagesCheckout()
  }

  const db = new Database()
  try {
    await db.connect()
    const scope = await resolveScope(db, instance)
    logger.info(
      `Scope: ${scope.collectionIds.length} collections, ${scope.itemIds.length} items, ${scope.partnerIds.length} partners`
    )
    const sites = loadSites()
    const context: ExportContext = {
      newSiteLinks: value => withNewSiteLinks(value, sites, legacyAddressTarget),
      db,
      outputDir,
      ...(await db.resolveSiteScope(site.projectIds)),
      siteName: site.name,
      siteLanguages: instance.languages,
      baseUrl: options.baseUrl,
      logger,
      scope,
    }
    const exporters = [
      new ManifestExporter(context),
      new LanguageExporter(context),
      new CountryExporter(context),
      new PartnerExporter(context),
      new ItemExporter(context),
      new CollectionExporter(context),
      new GlossaryExporter(context),
    ]
    for (const exporter of exporters) {
      const result = await exporter.export()
      console.log(chalk.green(`  ✓ ${result.file} (${result.count})`))
    }
    // The mini-site's ready fields, from what the exporters above wrote.
    const fields = await new MinisiteFieldsExporter(context).export()
    console.log(chalk.green(`  ✓ ${fields.file} (${fields.count})`))
    // M17 B3: the export fails if a draft item's id appears in any file it wrote.
    await assertNoDraftItems((sql, params) => db.query(sql, params), outputDir)
  } finally {
    await db.disconnect()
  }

  if (!options.publish) return
  const staged = publishManager.stage(options.packageVersion)
  console.log(
    staged.changed
      ? chalk.green(`  ✓ Staged: ${instance.packageName}@${staged.version} in ${staged.packageDir}`)
      : chalk.green(`  ✓ Unchanged: ${instance.packageName}@${staged.version} — nothing to publish`)
  )
}
