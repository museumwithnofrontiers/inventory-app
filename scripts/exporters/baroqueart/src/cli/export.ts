#!/usr/bin/env node
/**
 * Static JSON Exporter CLI — Discover Baroque Art
 *
 * Reads the inventory database and writes a set of denormalized JSON files
 * for consumption by frontend applications (the new Discover Baroque Art site).
 *
 * This exporter is single-purpose: it always exports the Discover Baroque
 * Art dataset — the BAR project, as `@museumwnf/baroqueart-data`. The scope
 * is not configurable. It has no dynasty exporter (dynasties are a Discover
 * Islamic Art concept — all legacy dynasty rows are ISL).
 *
 * Usage:
 *   npm run export -- [options]
 *
 * Examples:
 *   # Standard export
 *   npm run export -- --force
 *
 *   # Export and stage the package, with a new version, into a
 *   # museumwithnofrontiers/data-packages checkout; its release workflow
 *   # publishes it once the pull request carrying it is merged
 *   npm run export -- --force --publish --data-packages ../data-packages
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
import type { ExportContext } from '../core/types.js'
import {
  ManifestExporter,
  LanguageExporter,
  CountryExporter,
  TimelineExporter,
  PartnerExporter,
  ItemExporter,
  CollectionExporter,
  GlossaryExporter,
  SiteFieldsExporter,
} from '../exporters/index.js'
import { runMinisite } from '../minisite/run.js'
import { loadSiteInstance } from '../core/site-instance.js'
import { readinessReport } from '../core/readiness.js'
import { loadSites } from '../../../shared/sites.mjs'
import { withNewSiteLinks } from '../../../shared/new-site-links.mjs'
import { legacyAddressTarget } from '@museumwnf/viewer-core/legacy-addresses'

dotenv.config({ path: resolve(process.cwd(), '.env') })

// Dataset identity — hardcoded on purpose. This fork exports exactly one
// dataset; there are no scope arguments to pass or get wrong.
const SUBDIRECTORY = 'baroqueart'
const PACKAGE_NAME = '@museumwnf/baroqueart-data'

const program = new Command()

program
  .name('baroqueart-exporter')
  .description('Static JSON data exporter for the Discover Baroque Art website')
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
  .option(
    '--npm-registry <url>',
    'npm registry asked for the latest published version (overrides NPM_REGISTRY env var)'
  )
  .option(
    '--minisite <slug>',
    'Export one mini-site package (instances/<slug>.json, kind "minisite"): its collection subtree only'
  )
  .action(
    async (options: {
      force: boolean
      outputDir: string
      baseUrl: string
      publish: boolean
      dataPackages: string
      packageVersion?: string
      npmRegistry?: string
      minisite?: string
    }) => {
      if (options.minisite) {
        try {
          await runMinisite(options.minisite, options)
          process.exit(0)
        } catch (err) {
          console.error(chalk.red(`\n${err instanceof Error ? err.message : String(err)}\n`))
          process.exit(1)
        }
      }
      const subdirectory = SUBDIRECTORY
      const site = loadSiteInstance()
      const logger = new Logger('Exporter')

      console.log(chalk.bold('='.repeat(70)))
      console.log(chalk.bold.cyan('MWNF STATIC DATA EXPORTER'))
      console.log(chalk.bold('='.repeat(70)))
      console.log(chalk.gray(`Start time:    ${new Date().toISOString()}`))
      console.log(chalk.gray(`Projects:      ${site.projectIds.join(', ')}`))
      console.log(chalk.gray(`Subdirectory:  ${subdirectory}`))
      console.log(chalk.gray(`Force:         ${options.force ? 'YES' : 'NO'}`))
      console.log('')

      const outputBaseDir = resolve(process.cwd(), options.outputDir)
      const outputDir = resolve(outputBaseDir, subdirectory)

      // Guard: fail if output directory exists and --force not given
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
        siteName: site.name,
        logger,
        author: process.env['PACKAGE_AUTHOR'],
        license: process.env['PACKAGE_LICENSE'],
        registry:
          options.npmRegistry || process.env['NPM_REGISTRY'] || 'https://registry.npmjs.org',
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

      // Connect to the inventory database
      const db = new Database()

      try {
        logger.info('Connecting to database...')
        await db.connect()
        console.log(chalk.green('  ✓ Database connected'))

        // The site's projects (instance file), their contexts and the
        // collection that represents the primary project — inventory ids only.
        logger.info(`Resolving the site scope for: ${site.projectIds.join(', ')}`)
        const { projectIds, contextIds, rootCollectionId } = await db.resolveSiteScope(
          site.projectIds
        )
        console.log(
          chalk.green(`  ✓ ${projectIds.length} project(s), root collection ${rootCollectionId}`)
        )
        console.log('')

        const sites = loadSites()
        const context: ExportContext = {
          newSiteLinks: value => withNewSiteLinks(value, sites, legacyAddressTarget),
          db,
          outputDir,
          projectIds,
          contextIds,
          rootCollectionId,
          siteName: site.name,
          siteLanguages: site.languages,
          baseUrl: options.baseUrl,
          logger,
        }

        // No DynastyExporter: dynasties are Discover Islamic Art data (every
        // legacy dynasty row is ISL) — the BAR package ships no dynasty files.
        const exporters = [
          new ManifestExporter(context),
          new LanguageExporter(context),
          new CountryExporter(context),
          new TimelineExporter(context),
          new PartnerExporter(context),
          new ItemExporter(context),
          new CollectionExporter(context),
          new GlossaryExporter(context),
          // Last: adds the site's derived fields to the files the others wrote.
          new SiteFieldsExporter(context),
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

        // M6: what the package leaves out because the data doesn't place it.
        const readiness = await readinessReport((sql, params) => db.query(sql, params), projectIds)
        console.log('')
        console.log(chalk.bold('Readiness'))
        for (const line of readiness) {
          const text = `  ${line.count} ${line.label}`
          console.log(line.count > 0 ? chalk.yellow(`${text} (left out)`) : chalk.green(text))
        }

        const hasErrors = results.some(r => r.error !== null)

        // With --publish, stage the package into data-packages
        if (options.publish && !hasErrors) {
          console.log('')
          console.log(chalk.bold('='.repeat(70)))
          console.log(chalk.bold.cyan('STAGING THE PACKAGE INTO DATA-PACKAGES'))
          console.log(chalk.bold('='.repeat(70)))

          try {
            const staged = publishManager.stage(options.packageVersion)
            if (staged.changed) {
              console.log(
                chalk.green(`  ✓ Staged: ${PACKAGE_NAME}@${staged.version} in ${staged.packageDir}`)
              )
              console.log(
                chalk.gray('    Commit it on a branch of data-packages and open a pull request:')
              )
              console.log(chalk.gray('    merging it publishes the version.'))
            } else {
              console.log(
                chalk.green(`  ✓ Unchanged: ${PACKAGE_NAME}@${staged.version} — nothing to publish`)
              )
            }
            console.log('')
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            console.error(
              chalk.red(`
Staging failed: ${message}`)
            )
            process.exit(1)
          }
        }

        console.log('')
        console.log(chalk.bold('='.repeat(70)))
        if (hasErrors) {
          console.log(chalk.bold.red('EXPORT COMPLETED WITH ERRORS'))
        } else {
          console.log(chalk.bold.green('EXPORT COMPLETED'))
        }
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
