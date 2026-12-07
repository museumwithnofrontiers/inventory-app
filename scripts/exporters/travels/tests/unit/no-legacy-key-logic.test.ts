import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Inventory Principles: no exporter logic reads `backward_compatibility`. The
 * key may be selected and shipped as it is, never matched, compared or parsed
 * to decide what a package holds (pass 12). This scans every exporter's
 * sources and the shared helpers.
 */
const EXPORTERS = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (name === 'node_modules' || name === 'tests' || name === 'dist' || name === 'output') return []
    if (statSync(path).isDirectory()) return sources(path)
    return /\.(ts|mjs)$/.test(name) && !name.endsWith('.d.mts') ? [path] : []
  })
}

/** The code of a file without its comments. */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const RULES: [string, RegExp][] = [
  ['an SQL condition on it', /backward_compatibility\s*(LIKE|=|<>|!=|IN\s*\(|REGEXP)/i],
  ['a string test on it', /(backward_compatibility|backwardCompatibility)\)?\??\.(startsWith|endsWith|split|match|includes|slice|substring)\(/],
  ['a legacy key prefix', /['"`]mwnf3(_[a-z_]+)?:/],
]

describe('no exporter logic reads backward_compatibility', () => {
  const files = readdirSync(EXPORTERS)
    .filter(name => statSync(join(EXPORTERS, name)).isDirectory())
    .flatMap(name => {
      const src = name === 'shared' ? join(EXPORTERS, name) : join(EXPORTERS, name, 'src')
      try {
        return sources(src)
      } catch {
        return []
      }
    })

  it('finds the sources', () => {
    expect(files.length).toBeGreaterThan(50)
  })

  for (const [what, pattern] of RULES) {
    it(`has no ${what}`, () => {
      const hits = files.filter(file => pattern.test(code(readFileSync(file, 'utf8')))).map(file => relative(EXPORTERS, file))
      expect(hits).toEqual([])
    })
  }
})
