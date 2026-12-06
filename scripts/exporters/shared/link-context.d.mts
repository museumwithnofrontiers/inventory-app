/** Types of `link-context.mjs`. */

/** The SQL condition that keeps a site's own links (its contexts, the default context, or none). */
export function ownLinkContext(
  column: string,
  contextIds: readonly string[]
): { sql: string; params: string[] }
