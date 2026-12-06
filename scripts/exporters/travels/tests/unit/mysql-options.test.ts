import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MYSQL_CONNECTION_OPTIONS } from '../../../shared/mysql-options.mjs'

const require = createRequire(import.meta.url)
// mysql2's own text-protocol parser (not in its exports map: found next to its entry point).
const packetModule = join(dirname(require.resolve('mysql2')), 'lib', 'packets', 'packet.js')
const optionsModule = pathToFileURL(
  fileURLToPath(new URL('../../../shared/mysql-options.mjs', import.meta.url))
).href

/**
 * Parses MySQL's text values with mysql2's own parser in a child process whose
 * time zone is Brussels (local mean time +00:17:30 before 1892), as on the PC
 * the exports ran on. Prints one ISO string per value.
 */
function parseInBrussels(timezone: string | undefined): string[] {
  const script = `
    import { createRequire } from 'node:module'
    const require = createRequire(import.meta.url)
    const Packet = require(${JSON.stringify(packetModule)})
    // A row packet: the 4-byte header, then the value as a length-coded string.
    const packet = (text) => {
      const buffer = Buffer.concat([Buffer.alloc(4), Buffer.from([text.length]), Buffer.from(text, 'latin1')])
      return new Packet(0, buffer, 0, buffer.length)
    }
    const tz = ${JSON.stringify(timezone ?? 'local')}
    const date = packet('1802-01-01').parseDate(tz)
    const dateTime = packet('1802-01-01 00:00:00').parseDateTime(tz)
    console.log(JSON.stringify([date.toISOString(), dateTime.toISOString()]))
  `
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, TZ: 'Europe/Brussels' },
    encoding: 'utf8',
  })
  if (run.status !== 0) throw new Error(run.stderr)
  return JSON.parse(run.stdout) as string[]
}

describe('MYSQL_CONNECTION_OPTIONS', () => {
  it('reads dates in UTC, so the machine time zone cannot move a date before 1892', () => {
    expect(MYSQL_CONNECTION_OPTIONS.timezone).toBe('Z')
    expect(parseInBrussels(MYSQL_CONNECTION_OPTIONS.timezone)).toEqual([
      '1802-01-01T00:00:00.000Z',
      '1802-01-01T00:00:00.000Z',
    ])
  })

  it('is what the shared module exports to every exporter', async () => {
    const shared = (await import(optionsModule)) as typeof import('../../../shared/mysql-options.mjs')
    expect(shared.MYSQL_CONNECTION_OPTIONS).toEqual({ timezone: 'Z' })
    expect(Object.isFrozen(shared.MYSQL_CONNECTION_OPTIONS)).toBe(true)
  })
})
