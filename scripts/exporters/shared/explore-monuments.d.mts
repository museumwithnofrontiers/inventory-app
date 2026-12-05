/** Types of `explore-monuments.mjs`. */

export interface ExploreMonumentOptions {
  /** Also ship `explore_museum_ids`: each monument's museums by partner id (Explore pass 3). */
  partnerIds?: boolean
}

export function exploreMonumentsSelect(alias: string): string

export function exploreMonumentKeys(value: unknown, source: unknown, options?: ExploreMonumentOptions): Record<string, unknown>

export function withExploreMonuments(extra: unknown, row: Record<string, unknown>, options?: ExploreMonumentOptions): unknown

export function restoreExploreMonuments<T extends { extra?: unknown }>(rows: T[], options?: ExploreMonumentOptions): T[]
