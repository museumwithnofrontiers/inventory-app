import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertDataPackagesCheckout, assertPublishableBaseUrl, stagePackage } from '../../src/core/publish.js'

// --publish stages the exhibition contract into a data-packages checkout, as
// the other exporters do; the release workflow there publishes it.
describe('stagePackage', () => {
  let root = ''
  let contractDir = ''
  let dataPackagesDir = ''
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'publish-'))
    contractDir = join(root, 'pilot-exhibition')
    dataPackagesDir = join(root, 'data-packages')
    mkdirSync(join(contractDir, 'translations'), { recursive: true })
    mkdirSync(join(dataPackagesDir, 'scripts'), { recursive: true })
    writeFileSync(join(dataPackagesDir, 'scripts', 'check.mjs'), '')
    writeFileSync(join(contractDir, 'manifest.json'), JSON.stringify({ generatedAt: 'now', kind: 'exhibition' }))
    writeFileSync(join(contractDir, 'items.json'), JSON.stringify([{ id: 'a' }]))
    writeFileSync(join(contractDir, 'translations', 'items.en.json'), JSON.stringify({ a: { name: 'A' } }))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const stage = (published: string | null = null, version?: string) =>
    stagePackage({
      contractDir,
      dataPackagesDir,
      packageName: '@museumwnf/pilot-data',
      slug: 'pilot',
      version,
      publishedVersion: () => published,
    })

  it('stages a new package as 1.0.1, its first version to be published by hand', () => {
    const staged = stage()
    expect(staged).toMatchObject({ changed: true, version: '1.0.1', first: true })
    const dir = join(dataPackagesDir, 'packages', 'pilot-data')
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'))
    expect(pkg).toMatchObject({ name: '@museumwnf/pilot-data', version: '1.0.1', main: './manifest.json' })
    expect(pkg.repository.directory).toBe('packages/pilot-data')
    // generatedAt is the release workflow's: kept, every export would be a change.
    expect(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))).toEqual({ kind: 'exhibition' })
    expect(readFileSync(join(dir, 'translations', 'items.en.json'), 'utf-8')).toBe('{\n  "a": {\n    "name": "A"\n  }\n}\n')
    expect(readFileSync(join(dir, 'LICENSE.md'), 'utf-8')).toContain('legal notice')
  })

  it('stages nothing when the contract is unchanged, and a patch above the latest when it changed', () => {
    stage()
    expect(stage('1.0.1')).toMatchObject({ changed: false, version: '1.0.1', first: false })
    writeFileSync(join(contractDir, 'items.json'), JSON.stringify([{ id: 'a' }, { id: 'b' }]))
    expect(stage('1.0.4')).toMatchObject({ changed: true, version: '1.0.5', first: false })
  })

  it('takes an explicit version, and refuses one that is no X.Y.Z', () => {
    expect(stage(null, '2.0.0').version).toBe('2.0.0')
    writeFileSync(join(contractDir, 'items.json'), '[]')
    expect(() => stage(null, 'next')).toThrow(/X\.Y\.Z/)
  })

  it('refuses a checkout that is not data-packages, and an image address that is not https', () => {
    expect(() => assertDataPackagesCheckout(contractDir)).toThrow(/data-packages/)
    expect(() => assertDataPackagesCheckout(dataPackagesDir)).not.toThrow()
    expect(() => assertPublishableBaseUrl('http://localhost:8000')).toThrow(/https/)
    expect(() => assertPublishableBaseUrl('https://inventory.metanull.eu')).not.toThrow()
  })
})
