#!/usr/bin/env node
/**
 * Static JSON Exporter CLI — Galleries hub
 *
 * Reads the inventory database and writes `@museumwnf/galleries-data`, the
 * package behind the galleries hub that replaces galleries.museumwnf.org:
 * every gallery the hub lists, and its partner directory. It exports no items,
 * no item sheets and no timeline (Pascal, 2026-09-28; specification in
 * `scripts/exporters/docs/galleries-hub-data-package.md`).
 *
 * Usage:
 *   npm run export -- [--force] [--publish --data-packages <path>] [--base-url <url>]
 */

import dotenv from 'dotenv'
import { assertNoDraftItems } from '../../../shared/drafts.mjs'
import { resolve } from 'path'
import { existsSync, mkdirSync, rmSync } from 'fs'
import { Command } from 'commander'
import chalk from 'chalk'

import { Database } from '../core/database.js'
import { Logger } from '../core/logger.js'
import { PublishManager, assertPublishableBaseUrl } from '../core/publish-manager.js'
import { loadHomeSites, loadSiteCollectionIds, loadNoticeProjectIds, loadTimelineCollections } from '../core/instance.js'
import { homeSiteByProject } from '../core/project-homes.js'
import { loadSites, siteLink, siteOf } from '../../../shared/sites.mjs'
import type { ExportContext } from '../core/types.js'
import {
  ManifestExporter,
  GalleriesExporter,
  LanguageExporter,
  CountryExporter,
  PartnerExporter,
  TagExporter,
  DynastyExporter,
  TimelineExporter,
  ItemExporter,
  GlossaryExporter,
  GalleryRecordExporter,
} from '../exporters/index.js'

dotenv.config({ path: resolve(process.cwd(), '.env') })

// Dataset identity — hardcoded on purpose, as in every standalone exporter:
// this exporter makes exactly one package, so there is no scope argument to
// pass or get wrong. Both are inventory UUIDs, never a legacy key (pass 1,
// the hub's readiness assessment I1):
//  - The hub's own collection (legacy gallery 45, which dxa-api served the
//    hub as). Its name, languages and i18n groups are the hub's.
//  - The partner project, MWNF Galleries: the directory is its museums.
const SITE_KEY = 'galleries'
const PACKAGE_NAME = '@museumwnf/galleries-data'
const HUB_COLLECTION_ID = '8c8fbadc-b7ac-5ffc-8285-4c1ebb23dd98'
const PARTNER_PROJECT_ID = 'a0817323-79ca-53fc-95ac-9f65ee2fcbac'
// Developer configuration too, inventory UUIDs in place of the legacy keys the
// exporter looked them up by (pass 3, A2):
//  - The object the hub's banner shows and captions (Document chest, legacy
//    `mwnf#obj#GALLERIES;sw;Mus01;42`). null: no banner object.
//  - The EPM project's context, where the importer files every object's short
//    description (legacy `objects.description2`), whichever project owns it.
const HUB_BANNER_ITEM_ID: string | null = 'bf743b8c-3b55-5eca-9558-3f933909bf96'
const SHORT_DESCRIPTION_CONTEXT_ID: string | null = 'bba8dd42-7f53-5c86-84af-381717b9508b'

/**
 * Each site collection's website home page, from the instance files
 * (`shared/sites.mjs`), in the hash-route form the websites use: the same
 * `url` the dxa-gallery packages ship (pass1 shared contract).
 */
function siteUrls(bySiteCollection: ReadonlyMap<string, string>): Map<string, string> {
  const sites = loadSites()
  return new Map([...bySiteCollection].map(([collectionId, slug]) => [collectionId, `${siteOf(slug, sites).origin}/#/`]))
}

/** An item's page on a site collection's website, as the dxa-gallery packages ship `item_url`. */
function itemUrls(bySiteCollection: ReadonlyMap<string, string>): (collectionId: string, itemId: string) => string | null {
  const sites = loadSites()
  return (collectionId, itemId) => {
    const slug = bySiteCollection.get(collectionId)
    if (!slug) return null
    const site = siteOf(slug, sites)
    return siteLink(site, site.itemPath, itemId).url
  }
}

/** A route's address on a site of the instance files, in the hash-route form the websites use. */
function pageUrls(): (slug: string, path: string) => string {
  const sites = loadSites()
  return (slug, path) => `${siteOf(slug, sites).origin}/#${path}`
}

const program = new Command()

program
  .name('galleries-hub-exporter')
  .description('Static JSON data exporter for the galleries hub website')
  .version('1.0.0')
  .allowExcessArguments(false)
  .option('--force', 'Overwrite output directory if it already exists', false)
  .option('--output-dir <path>', 'Base output directory (relative to cwd or absolute)', 'output')
  .option('--base-url <url>', 'Base URL for media files', process.env['BASE_URL'] ?? './images')
  .option(
    '--publish',
    'Stage the package, with a new version, into the data-packages checkout for its release workflow to publish',
    false
  )
  .option(
    '--data-packages <path>',
    'Checkout of museumwithnofrontiers/data-packages (overrides DATA_PACKAGES_DIR env var)',
    process.env['DATA_PACKAGES_DIR'] ?? ''
  )
  .option(
    '--package-version <semver>',
    'Set an explicit version instead of auto-incrementing (e.g. 1.0.4)'
  )
  .option('--npm-registry <url>', 'npm registry asked for the latest published version (overrides NPM_REGISTRY env var)')
  .action(
    async (options: {
      force: boolean
      outputDir: string
      baseUrl: string
      publish: boolean
      dataPackages: string
      packageVersion?: string
      npmRegistry?: string
    }) => {
      const logger = new Logger('Exporter')

      console.log(chalk.bold('='.repeat(70)))
      console.log(chalk.bold.cyan('MWNF STATIC DATA EXPORTER — GALLERIES HUB'))
      console.log(chalk.bold('='.repeat(70)))
      console.log(chalk.gray(`Start time:    ${new Date().toISOString()}`))
      console.log(chalk.gray(`Hub:           ${HUB_COLLECTION_ID}`))
      console.log(chalk.gray(`Partners of:   ${PARTNER_PROJECT_ID}`))
      console.log(chalk.gray(`Force:         ${options.force ? 'YES' : 'NO'}`))
      console.log('')

      const outputBaseDir = resolve(process.cwd(), options.outputDir)
      const outputDir = resolve(outputBaseDir, SITE_KEY)
      const registry =
        options.npmRegistry || process.env['NPM_REGISTRY'] || 'https://registry.npmjs.org'

      if (existsSync(outputDir)) {
        if (!options.force) {
          console.error(chalk.red(`\nOutput directory already exists: ${outputDir}`))
          console.error(chalk.red('Use --force to overwrite it.\n'))
          process.exit(1)
        }
        logger.warning(`Removing existing output directory (--force): ${outputDir}`)
        rmSync(outputDir, { recursive: true, force: true })
      }

      mkdirSync(outputDir, { recursive: true })
      logger.info(`Output directory: ${outputDir}`)

      const publishManager = new PublishManager({
        outputDir,
        dataPackagesDir: resolve(process.cwd(), options.dataPackages),
        packageName: PACKAGE_NAME,
        projectKeys: [SITE_KEY],
        logger,
        author: process.env['PACKAGE_AUTHOR'],
        license: process.env['PACKAGE_LICENSE'],
        registry,
      })

      // Preflight for --publish: refuse a relative image base URL or a
      // missing data-packages checkout before spending minutes on the export.
      if (options.publish) {
        try {
          assertPublishableBaseUrl(options.baseUrl)
          publishManager.assertDataPackagesCheckout()
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          console.error(chalk.red(`\n${message}\n`))
          process.exit(1)
        }
      }

      const db = new Database()

      try {
        logger.info('Connecting to database...')
        await db.connect()
        console.log(chalk.green('  ✓ Database connected'))

        const hub = await db.resolveHub(HUB_COLLECTION_ID)
        const partnerProjectId = await db.resolveProjectId(PARTNER_PROJECT_ID)
        console.log(chalk.green(`  ✓ Hub collection ${hub.id}, partner project ${partnerProjectId}`))

        // The hub's objects, legacy's "View objects" (#2425).
        const members = await db.resolveHubMembers(partnerProjectId)
        const ownContextIds = await db.resolveOwnContexts(members)
        console.log(chalk.green(`  ✓ ${members.length} objects of the hub's partners`))
        // Readiness: what the scope rules leave out, so an editor's record
        // that misses the hub is named, not silently dropped.
        for (const { reason, n } of await db.outOfScopeItems(partnerProjectId)) {
          const why =
            reason === 'draft'
              ? 'draft (or under a draft)'
              : "not held by a museum of the partner project's directory"
          console.log(chalk.yellow(`  ! ${n} object(s) of the partner project left out: ${why}`))
        }
        console.log('')

        const homeSites = loadHomeSites()
        const context: ExportContext = {
          db,
          outputDir,
          hub,
          siteKey: SITE_KEY,
          partnerProjectId,
          siteCollectionIds: loadSiteCollectionIds(),
          memberItemIds: members.map(m => m.item_id),
          itemOwnContextIds: ownContextIds,
          homeSites,
          siteUrlByCollection: siteUrls(homeSites.bySiteCollection),
          itemUrlOf: itemUrls(homeSites.bySiteCollection),
          pageUrlOf: pageUrls(),
          bannerItemId: HUB_BANNER_ITEM_ID,
          shortDescriptionContextId: SHORT_DESCRIPTION_CONTEXT_ID,
          projectHomes: homeSiteByProject(homeSites),
          noticeProjectIds: loadNoticeProjectIds(SITE_KEY),
          timelineCollections: loadTimelineCollections(SITE_KEY),
          baseUrl: options.baseUrl,
          logger,
        }

        const exporters = [
          new ManifestExporter(context),
          new GalleriesExporter(context),
          new GalleryRecordExporter(context),
          new LanguageExporter(context),
          new CountryExporter(context),
          new PartnerExporter(context),
          new TagExporter(context),
          new DynastyExporter(context),
          new TimelineExporter(context),
          new ItemExporter(context),
          new GlossaryExporter(context),
        ]

        const results = []
        for (const exporter of exporters) {
          try {
            const result = await exporter.export()
            results.push({ name: exporter.getName(), ...result, error: null })
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            logger.error(`${exporter.getName()} failed: ${message}`)
            results.push({ name: exporter.getName(), file: '', count: 0, error: message })
          }
        }

        // M17 B3: the export fails if a draft item's id appears in any file it wrote.
        try {
          await assertNoDraftItems((sql, params) => db.query(sql, params), outputDir)
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          logger.error(message)
          results.push({ name: 'DraftGuard', file: '', count: 0, error: message })
        }

        const hasErrors = results.some(r => r.error !== null)

        if (options.publish && !hasErrors) {
          console.log('')
          console.log(chalk.bold('='.repeat(70)))
          console.log(chalk.bold.cyan('STAGING THE PACKAGE INTO DATA-PACKAGES'))
          console.log(chalk.bold('='.repeat(70)))

          try {
            const staged = publishManager.stage(options.packageVersion)
            if (staged.changed) {
              console.log(chalk.green(`  ✓ Staged: ${PACKAGE_NAME}@${staged.version} in ${staged.packageDir}`))
              console.log(chalk.gray('    Commit it on a branch of data-packages and open a pull request:'))
              console.log(chalk.gray('    merging it publishes the version.'))
            } else {
              console.log(chalk.green(`  ✓ Unchanged: ${PACKAGE_NAME}@${staged.version} — nothing to publish`))
            }
            console.log('')
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            console.error(chalk.red(`\nStaging failed: ${message}`))
            process.exit(1)
          }
        }

        console.log('')
        console.log(chalk.bold('='.repeat(70)))
        console.log(
          hasErrors
            ? chalk.bold.red('EXPORT COMPLETED WITH ERRORS')
            : chalk.bold.green('EXPORT COMPLETED')
        )
        console.log(chalk.gray(`End time: ${new Date().toISOString()}`))
        console.log(chalk.gray(`Output:   ${outputDir}`))
        console.log('')

        for (const r of results) {
          if (r.error) {
            console.log(chalk.red(`  ✗ ${r.name}: ${r.error}`))
          } else {
            console.log(chalk.green(`  ✓ ${r.file} (${r.count})`))
          }
        }

        console.log(chalk.bold('='.repeat(70)))

        process.exit(hasErrors ? 1 : 0)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`\nFatal error: ${message}`))
        if (err instanceof Error && err.stack) {
          console.error(chalk.gray(err.stack))
        }
        process.exit(1)
      } finally {
        await db.disconnect()
      }
    }
  )

program.parse()
