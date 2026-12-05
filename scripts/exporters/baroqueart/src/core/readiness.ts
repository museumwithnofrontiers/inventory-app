/**
 * The export's readiness report (M6): the site's records the package leaves
 * out because the data doesn't place them, counted at the end of a run so an
 * editor sees them, not only a log line in the middle of it. Drafts are not
 * counted: leaving them out is the rule, not a gap.
 */

type Query = <T>(sql: string, params?: (string | number | null)[]) => Promise<T[]>

export interface ReadinessLine {
  /** What is left out, in words. */
  label: string
  count: number
}

export async function readinessReport(
  query: Query,
  projectIds: string[]
): Promise<ReadinessLine[]> {
  if (projectIds.length === 0) return []
  const ph = projectIds.map(() => '?').join(', ')
  const [orphanDetails] = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM items
     WHERE type = 'detail' AND parent_id IS NULL AND draft = 0 AND project_id IN (${ph})`,
    projectIds
  )
  const [pictures] = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM items pic
     JOIN items parent ON parent.id = pic.parent_id
     WHERE pic.type = 'picture' AND pic.draft = 0 AND pic.project_id IS NULL
       AND parent.project_id IN (${ph})`,
    projectIds
  )
  return [
    { label: 'details with no parent record', count: Number(orphanDetails?.n ?? 0) },
    { label: "pictures with no project under the site's records", count: Number(pictures?.n ?? 0) },
  ]
}
