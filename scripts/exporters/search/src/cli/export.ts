#!/usr/bin/env node
/**
 * Search payload exporter (M15, ADR 005; ADR 008).
 *
 * Reads the inventory database read-only and writes the payload the global
 * search loads: one document per item a site shows (`mwnf.search/2`), the
 * slug whitelist `sites.json`, `manifest.json` and the card lookup
 * `lookup/`. Items no site shows are left out.
 *
 * On the inventory server, scripts/search/run-export.sh runs it into
 * /opt/search/exports (ADR 008). The payload is not published to npm:
 * `--publish` is refused.
 *
 * Usage:
 *   npm run export -- --force
 *   npm run export -- --force --output-dir /tmp/x --export-id 20261211T0930Z
 */

import dotenv from 'dotenv'
import { resolve } from 'path'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { Command } from 'commander'
import chalk from 'chalk'

import { Database } from '../core/database.js'
import { Logger } from '../core/logger.js'
import { prettyJson } from '../core/json.js'
import { buildDocuments, shardDocuments } from '../core/documents.js'
import { readInput, readSpellings } from '../core/reader.js'
import { exportIdOf, manifestFile, searchedSites, sitesFile } from '../core/package-files.js'
import { entitiesFile, synonymsFile, tagFiles } from '../core/filters.js'
import { lookupFiles } from '../core/lookup.js'
import { loadSites } from '../../../shared/sites.mjs'
import { assertNoDraftItems } from '../../../shared/drafts.mjs'

dotenv.config({ path: resolve(process.cwd(), '.env') })

const SUBDIRECTORY = 'search'

const program = new Command()

program
  .name('search-exporter')
  .description('Search payload exporter for the global search')
  .version('1.0.0')
  .allowExcessArguments(false)
  .option('--force', 'Overwrite output directory if it already exists', false)
  .option('--output-dir <path>', 'Base output directory (relative to cwd or absolute)', 'output')
  .option('--base-url <url>', 'Base URL of the /pub picture renditions', process.env['BASE_URL'] ?? 'https://inventory.metanull.eu')
  .option('--export-id <id>', 'The export id recorded in manifest.json (YYYYMMDDTHHMMZ, UTC); default: now')
  .option('--publish', 'Refused: the search payload is not published to npm (ADR 008)', false)
  .action(
    async (options: { force: boolean; outputDir: string; baseUrl: string; exportId?: string; publish: boolean }) => {
      if (options.publish) {
        console.error(
          chalk.red(
            '\nThe search payload is not published (ADR 008): it is exported and loaded on the inventory server ' +
              'by scripts/search/run-export.sh.\n'
          )
        )
        process.exit(1)
      }
      let exportId: string
      try {
        exportId = exportIdOf(options.exportId, new Date())
      } catch (err) {
        console.error(chalk.red(`\n${err instanceof Error ? err.message : String(err)}\n`))
        process.exit(1)
      }
      const logger = new Logger('Exporter')
      const baseUrl = options.baseUrl.replace(/\/+$/, '')
      console.log(chalk.bold('='.repeat(70)))
      console.log(chalk.bold.cyan('MWNF SEARCH PAYLOAD EXPORTER'))
      console.log(chalk.bold('='.repeat(70)))

      const outputDir = resolve(process.cwd(), options.outputDir, SUBDIRECTORY)
      if (existsSync(outputDir)) {
        if (!options.force) {
          console.error(chalk.red(`\nOutput directory already exists: ${outputDir}\nUse --force to overwrite it.\n`))
          process.exit(1)
        }
        rmSync(outputDir, { recursive: true, force: true })
      }
      mkdirSync(resolve(outputDir, 'documents'), { recursive: true })

      const db = new Database()
      try {
        await db.connect()
        logger.info('Database connected')
        const sites = searchedSites(loadSites())
        const query = (sql: string, params?: (string | number | null)[]) => db.query(sql, params)
        const input = await readInput(query, sites, baseUrl)
        const { documents, excludedNoSite } = buildDocuments(input)
        const shards = shardDocuments(documents)
        for (const [file, content] of shards) writeFileSync(resolve(outputDir, file), content, 'utf-8')
        const sitesJson = sitesFile(sites, documents)
        writeFileSync(resolve(outputDir, 'sites.json'), prettyJson(sitesJson), 'utf-8')
        const manifest = manifestFile(documents, shards, excludedNoSite, sitesJson.sites.length, exportId)
        writeFileSync(resolve(outputDir, 'manifest.json'), prettyJson(manifest), 'utf-8')
        const synonyms = synonymsFile(await readSpellings(query))
        writeFileSync(resolve(outputDir, 'synonyms.json'), prettyJson(synonyms), 'utf-8')
        mkdirSync(resolve(outputDir, 'filters'), { recursive: true })
        const entities = entitiesFile(documents, {
          partners: input.partners,
          countries: input.countries,
          dynasties: input.dynasties ?? [],
        })
        // Compact: the search component downloads them as a visitor types.
        writeFileSync(resolve(outputDir, 'filters/entities.json'), `${JSON.stringify(entities)}\n`, 'utf-8')
        const tags = tagFiles(documents, input.tags)
        for (const [key, file] of tags) {
          writeFileSync(resolve(outputDir, `filters/tags-${key}.json`), `${JSON.stringify(file)}\n`, 'utf-8')
        }

        // The card lookup My Collection reads (#2427). Compact, as the filters.
        mkdirSync(resolve(outputDir, 'lookup'), { recursive: true })
        const lookup = lookupFiles(documents, input.translations)
        for (const [file, content] of lookup) writeFileSync(resolve(outputDir, file), `${JSON.stringify(content)}\n`, 'utf-8')

        console.log(chalk.green(`  ✓ ${documents.length} documents, ${excludedNoSite} items on no site left out`))
        console.log(chalk.green(`  ✓ ${lookup.size} lookup files`))
        console.log(chalk.green(`  ✓ languages: ${manifest.languages.join(', ')}`))
        console.log(chalk.green(`  ✓ ${sitesJson.sites.length} sites in sites.json`))
        console.log(chalk.green(`  ✓ ${Object.keys(synonyms.synonyms).length} glossary spellings as synonyms`))
        console.log(
          chalk.green(
            `  ✓ filters: ${entities.countries.length} countries, ${entities.partners.length} partners, ` +
              `${entities.dynasties.length} dynasties, ${tags.size} tag lists`
          )
        )

        // M17 B3: the export fails if a draft item's id appears in any file it wrote.
        await assertNoDraftItems((sql, params) => db.query(sql, params), outputDir)

        console.log(chalk.green(`  ✓ export id ${exportId}`))
        console.log(chalk.bold.green('EXPORT COMPLETED'))
        process.exitCode = 0
      } catch (err) {
        console.error(chalk.red(`\nFatal error: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`))
        process.exitCode = 1
      } finally {
        await db.disconnect()
      }
    }
  )

program.parse()
