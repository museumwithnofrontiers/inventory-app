import { describe, expect, it } from 'vitest'

import { firstBookByCountry, travelBooksByCountry } from '../../src/core/travel-books.js'
import type { Site } from '../../../shared/sites.mjs'

/**
 * Legacy's "Related MWNF Travel Book" (D4, #2538): the first work of the
 * Travel Books' project (the instance file's `travel_books_project_id`) of the
 * item's country, kept once, here (D-P10).
 */
describe('the Travel Book of a country', () => {
  it("takes each country's only book, reading no legacy key", () => {
    const byCountry = firstBookByCountry([
      { id: 'jordan', country_id: 'jor' },
      { id: 'egypt', country_id: 'egy' },
    ])
    expect(Object.fromEntries(byCountry)).toEqual({ jor: 'jordan', egy: 'egypt' })
  })

  it('should a country have two, takes the first by display order, then id', () => {
    const byCountry = firstBookByCountry([
      { id: 'a-later', country_id: 'jor', display_order: 2 },
      { id: 'z-first', country_id: 'jor', display_order: 1 },
      { id: 'b', country_id: 'egy', display_order: null },
      { id: 'a', country_id: 'egy', display_order: null },
    ])
    expect(Object.fromEntries(byCountry)).toEqual({ jor: 'z-first', egy: 'a' })
  })

  it("links it to the publication's page on the Publications site", async () => {
    const sites: Site[] = [
      { slug: 'publications', kind: 'standalone', origin: 'https://example.test/publications', itemPath: '/item/:id', rule: null },
    ]
    const asked: (string | number | null)[][] = []
    const db = {
      query: async <T>(sql: string, params: (string | number | null)[] = []): Promise<T[]> => {
        asked.push(params)
        if (sql.includes('FROM publication_translations')) return [{ id: 'p7', language: 'en', title: 'Egypt' }] as T[]
        if (sql.includes('FROM publications p')) {
          return [{ id: 'p7', country_id: 'egy', display_order: 0 }] as T[]
        }
        if (sql.includes('FROM publications WHERE')) return [{ id: 'p7', backward_compatibility: 'mwnf3:bookbase:7' }] as T[]
        return []
      },
    }
    const books = await travelBooksByCountry(db, 'iam-uuid', sites)
    // The Travel Books' project, by its id: no legacy key is read.
    expect(asked[0]).toEqual(['iam-uuid'])
    expect(books.get('egy')).toEqual({
      id: 'p7',
      backward_compatibility: 'mwnf3:bookbase:7',
      titles: { en: 'Egypt' },
      site: 'publications',
      path: '/publication/p7',
      url: 'https://example.test/publications/#/publication/p7',
    })
    expect(books.has('jor')).toBe(false)
  })
})
