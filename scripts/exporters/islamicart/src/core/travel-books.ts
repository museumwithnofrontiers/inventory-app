import { publicationLinks, type PageLink } from '../../../shared/links.mjs'
import { loadSites, type Site } from '../../../shared/sites.mjs'
import type { Database } from './database.js'

/**
 * Legacy's "Related MWNF Travel Book" on a Discover Islamic Art item sheet
 * (`database_item.php`, M14 D4, #2538, #2440): the work of project IAM whose
 * country is the item's — the MWNF Travel Book of that country. Legacy
 * stored no book order, and every country has exactly one book, so the
 * country's only book is taken (pass 6, TB). Legacy reads it for every item, of
 * Islamic Art and of Explore Islamic Art Collections alike, by its country
 * alone: the Travel Books are another project's (legacy IAM), which the
 * site's instance file names by id (`travel_books_project_id`).
 *
 * The rule lives here, once (D-P10): nothing stores it per item. Should a
 * country ever get a second book, the first by `publications.display_order`,
 * then id, is taken; choosing otherwise is a rule for the instance file.
 * No legacy key is read.
 */

interface TravelBookRow {
  id: string
  country_id: string
  display_order?: number | null
}

/** The Travel Book of each country: its only one, else the first by display order, then id. */
export function firstBookByCountry(rows: TravelBookRow[]): Map<string, string> {
  const sorted = [...rows].sort(
    (a, b) =>
      (Number(a.display_order) || 0) - (Number(b.display_order) || 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
  const out = new Map<string, string>()
  for (const row of sorted) if (!out.has(row.country_id)) out.set(row.country_id, row.id)
  return out
}

/** Each country's Travel Book, linked to its page on the Publications site. */
export async function travelBooksByCountry(
  db: Pick<Database, 'query'>,
  projectId: string,
  sites: Site[] = loadSites()
): Promise<Map<string, PageLink>> {
  const rows = await db.query<TravelBookRow>(
    `SELECT p.id, p.country_id, p.display_order
     FROM publications p
     WHERE p.project_id = ? AND p.country_id IS NOT NULL
     ORDER BY p.display_order, p.id`,
    [projectId]
  )
  const byCountry = firstBookByCountry(rows)
  const links = await publicationLinks((sql, params) => db.query(sql, params), [...new Set(byCountry.values())], sites)
  const linkById = new Map(links.map(link => [link.id, link]))
  const out = new Map<string, PageLink>()
  for (const [country, id] of byCountry) {
    const link = linkById.get(id)
    if (link) out.set(country, link)
  }
  return out
}
