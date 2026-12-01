import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Stages a collection site's exhibition contract into a checkout of
 * museumwithnofrontiers/data-packages, as the other exporters'
 * `PublishManager` does: the release workflow there publishes it once the pull
 * request carrying it is merged. Nothing here publishes or needs an npm login.
 *
 * The staged package is the contract the site's viewer reads (the writer
 * stage's output), not the model-shaped package it is made from.
 */

// The MWNF legal notice every package ships, kept once for all exporters.
const LICENSE_TEMPLATE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../../../docs/LICENSE.md.template')

// npm provenance refuses a package.json that names another repository than
// the one the release workflow runs in.
const DATA_PACKAGES_REPOSITORY_URL = 'git+https://github.com/museumwithnofrontiers/data-packages.git'

export interface StageOptions {
  /** The exhibition contract to stage. */
  contractDir: string
  /** A data-packages checkout. */
  dataPackagesDir: string
  packageName: string
  slug: string
  /** An explicit version, instead of one patch above the latest. */
  version?: string
  /** The registry asked for the latest published version. */
  registry?: string
  /** The published version, or null; replaced in tests. */
  publishedVersion?: (packageName: string) => string | null
  log?: (line: string) => void
}

export interface StageResult {
  /** False when the contract matches what data-packages holds: nothing to publish. */
  changed: boolean
  version: string
  packageDir: string
  /** True when the package is neither in data-packages nor on the registry: its first version is published by hand. */
  first: boolean
}

/** The layout data-packages commits: two-space indentation and a final newline. */
export function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n'
}

function filesUnder(dir: string): string[] {
  const out: string[] = []
  const walk = (current: string): void => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) walk(path)
      else out.push(relative(dir, path).split('\\').join('/'))
    }
  }
  try {
    walk(dir)
  } catch (error) {
    // No folder yet: no file.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  return out
}

/** Refuses a directory that is not a data-packages checkout, before the export runs. */
export function assertDataPackagesCheckout(dir: string): void {
  if (!existsSync(resolve(dir, 'scripts', 'check.mjs'))) {
    throw new Error(
      `${dir} is not a checkout of museumwithnofrontiers/data-packages. ` +
        'Clone it next to inventory-app (or set DATA_PACKAGES_DIR) and pull main before exporting.'
    )
  }
}

/** A published package's image addresses must be absolute https ones, which every site can load. */
export function assertPublishableBaseUrl(baseUrl: string | undefined): void {
  let url: URL | null
  try {
    url = new URL(baseUrl ?? '')
  } catch {
    url = null
  }
  if (url?.protocol !== 'https:') {
    throw new Error(
      `--publish needs an absolute https image base URL, got ${JSON.stringify(baseUrl ?? '')}. ` +
        'Pass --base-url (e.g. https://inventory.metanull.eu) or set BASE_URL.'
    )
  }
}

function registryVersion(packageName: string, registry?: string): string | null {
  const args = ['view', packageName, 'version', ...(registry ? ['--registry', registry] : [])]
  const result = spawnSync('npm', args, { encoding: 'utf-8', env: process.env, shell: true })
  if (result.error || result.status !== 0) return null
  const version = (result.stdout ?? '').trim()
  return /^\d+\.\d+\.\d+$/.test(version) ? version : null
}

const parse = (v: string): number[] => v.split('.').map(Number)
const isAfter = (a: string, b: string): boolean => {
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

function packageJson(packageName: string, slug: string, version: string): Record<string, unknown> {
  const folder = packageName.replace(/^@[^/]+\//, '')
  return {
    name: packageName,
    version,
    type: 'module',
    private: false,
    description: `Static data export for ${slug}`,
    // No SPDX identifier matches the MWNF legal notice: its text ships as LICENSE.md.
    license: 'SEE LICENSE IN LICENSE.md',
    main: './manifest.json',
    exports: { '.': './manifest.json', './*.json': './*.json', './translations/*': './translations/*' },
    files: ['*.json', 'translations/*.json', 'README.md'],
    engines: { node: '>=16.0.0', npm: '>=8.0.0' },
    repository: { type: 'git', url: DATA_PACKAGES_REPOSITORY_URL, directory: `packages/${folder}` },
  }
}

function readme(packageName: string, slug: string): string {
  return `# ${packageName}

The data of the exhibition site \`${slug}\`, made in the inventory's panel and
exported by inventory-app's \`collection-site\` exporter, in the exhibition
contract the exhibition viewer reads.

\`\`\`bash
npm install ${packageName}
\`\`\`

## Terms of use

This data is Content of the MWNF Website under the
[MWNF legal notice](https://www.museumwnf.org/about/legal-notice), which
governs its use (non-commercial, personal, educational and scientific use is
permitted, with attribution and mandatory reporting — see the notice for the
full terms). The notice text also ships in this package as \`LICENSE.md\`.
`
}

/** The version data-packages holds, or null when it holds no such package. Read, not checked first, so nothing can change between the two. */
function readCommittedVersion(path: string): string | null {
  let text: string
  try {
    text = readFileSync(path, 'utf-8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  const version = (JSON.parse(text) as Record<string, unknown>)['version']
  return typeof version === 'string' ? version : null
}

/**
 * Writes the contract into data-packages' `packages/<name>` folder, replacing
 * what was there, with a version one patch above the later of what
 * data-packages and the registry hold — unless it matches what the folder
 * already holds, in which case nothing is written.
 */
export function stagePackage(options: StageOptions): StageResult {
  const log = options.log ?? (() => {})
  const packageDir = resolve(options.dataPackagesDir, 'packages', options.packageName.replace(/^@[^/]+\//, ''))

  const files = new Map<string, string>()
  for (const file of filesUnder(options.contractDir)) {
    if (!file.endsWith('.json') || file === 'package.json') continue
    const value = JSON.parse(readFileSync(resolve(options.contractDir, file), 'utf-8')) as Record<string, unknown>
    // The release workflow sets generatedAt from the commit time: kept here,
    // every export would be a change.
    if (file === 'manifest.json') delete value['generatedAt']
    files.set(file, prettyJson(value))
  }
  files.set('README.md', readme(options.packageName, options.slug))
  files.set('LICENSE.md', readFileSync(LICENSE_TEMPLATE_PATH, 'utf-8'))

  const packageJsonPath = resolve(packageDir, 'package.json')
  const committedVersion = readCommittedVersion(packageJsonPath)

  const held = filesUnder(packageDir).filter(file => file !== 'package.json')
  const unchanged =
    committedVersion !== null &&
    held.length === files.size &&
    held.every(file => files.get(file) === readFileSync(resolve(packageDir, file), 'utf-8'))
  if (unchanged) {
    log(`${options.packageName} is unchanged from data-packages (${committedVersion}): nothing to publish`)
    return { changed: false, version: committedVersion, packageDir, first: false }
  }

  const published = (options.publishedVersion ?? (name => registryVersion(name, options.registry)))(options.packageName)
  const first = committedVersion === null && published === null
  let version = options.version
  if (version === undefined) {
    let current = '1.0.0'
    for (const candidate of [committedVersion, published]) {
      if (candidate && isAfter(candidate, current)) current = candidate
    }
    const [major, minor, patch] = parse(current)
    version = `${major}.${minor}.${(patch ?? 0) + 1}`
  } else if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`--package-version must be X.Y.Z, got ${JSON.stringify(version)}`)
  }

  rmSync(packageDir, { recursive: true, force: true })
  for (const [file, content] of files) {
    const path = resolve(packageDir, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content, 'utf-8')
  }
  writeFileSync(packageJsonPath, prettyJson(packageJson(options.packageName, options.slug, version)), 'utf-8')
  return { changed: true, version, packageDir, first }
}
