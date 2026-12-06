// @ts-check
/**
 * The link-context rule (Islamic Art pass 6, Sharing History N10; principles
 * page, "Links between records"): a link between two records belongs to the
 * editorial use it was made for, as a text does. A site's related items are
 * the links made in its own projects' contexts, in the default context (where
 * the importer puts the links legacy kept in its shared tables), or with no
 * context at all. A link another family made (Explore's records of one
 * monument, a thematic gallery's related items) is not this site's related
 * item: legacy never showed it there.
 *
 * Types are in `link-context.d.mts`.
 */

/**
 * The SQL condition that keeps a site's own links.
 *
 * @param {string} column  the link's context column, e.g. `iil.context_id`
 * @param {readonly string[]} contextIds  the site's own contexts (its projects' `context_id`)
 * @returns {{ sql: string, params: string[] }}  bind `params` where `sql` is placed
 */
export function ownLinkContext(column, contextIds) {
  const own = contextIds.length > 0
    ? ` OR ${column} IN (${contextIds.map(() => '?').join(', ')})`
    : ''
  return {
    sql: `(${column} IS NULL${own} OR ${column} IN (SELECT id FROM contexts WHERE is_default = 1))`,
    params: [...contextIds],
  }
}
