import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

/**
 * Pass 11 — an ORDER BY that ends on a `display_order` column leaves rows
 * with the same position in whatever order MySQL's plan hands them out, so
 * two exports of an unchanged database can swap them (two Explore images
 * with the same `display_order` did). Every such order ends on the row's own
 * unique key (`…, display_order, id`). This scans the exporter's SQL and
 * fails on any ORDER BY whose last term is a `display_order`.
 */
const ROOTS = [fileURLToPath(new URL('../../src', import.meta.url)), fileURLToPath(new URL('../../../shared', import.meta.url))]

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(ts|mts|mjs|js)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : []
  })

/** Each ORDER BY clause in a source, up to the end of its SQL string or the next clause. */
const orderByClauses = (source: string): string[] => {
  const clauses: string[] = []
  const re = /ORDER\s+BY\s+([\s\S]*?)(?=`|'|"|\$\{|;|\bLIMIT\b|\bSEPARATOR\b|\bUNION\b|\)\s*(?:AS\b|,|\n))/gi
  for (let m = re.exec(source); m !== null; m = re.exec(source)) clauses.push(m[1]!.replace(/\s+/g, ' ').trim())
  return clauses
}

const endsOnDisplayOrder = (clause: string): boolean => {
  const terms = clause.split(',').map(t => t.trim().replace(/\s+(ASC|DESC)$/i, ''))
  return /(^|\.)display_order$/i.test(terms[terms.length - 1] ?? '')
}

describe('SQL order tie-break (pass 11)', () => {
  it('finds ORDER BY clauses to check', () => {
    const all = ROOTS.flatMap(sourceFiles).flatMap(f => orderByClauses(readFileSync(f, 'utf8')))
    expect(all.some(c => /display_order/i.test(c))).toBe(true)
  })

  it('never ends an ORDER BY on display_order without the row id after it', () => {
    const offenders = ROOTS.flatMap(sourceFiles).flatMap(file =>
      orderByClauses(readFileSync(file, 'utf8'))
        .filter(endsOnDisplayOrder)
        .map(clause => `${file}: ORDER BY ${clause}`)
    )
    expect(offenders).toEqual([])
  })

  it('flags an order with ties and accepts one ending on the id', () => {
    expect(orderByClauses('`SELECT a FROM t ORDER BY partner_id, display_order`').filter(endsOnDisplayOrder)).toHaveLength(1)
    expect(orderByClauses('`SELECT a FROM t ORDER BY pic.parent_id, pic.display_order DESC`').filter(endsOnDisplayOrder)).toHaveLength(1)
    expect(orderByClauses('`SELECT a FROM t ORDER BY partner_id, display_order, id`').filter(endsOnDisplayOrder)).toHaveLength(0)
  })
})
