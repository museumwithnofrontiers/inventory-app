/** Types of `pages.mjs`. */
import type { Query, Site, SiteLink } from './sites.mjs'

export const EXPLORE_SOURCES: string[]
export const EXHIBITION_PAGE_PARENTS: string[]
export function sourceRank(key: string | null): number
export function exploreMonuments(
  members: { location: string; item: string; order: number | null; source?: string | null; key?: string | null; extra: unknown }[]
): Map<string, { location: string; main: string }[]>
export function resolveItemPages(
  query: Query,
  links: Map<string, SiteLink[]>,
  sites: Site[],
  parents: Map<string, string | null>,
  options?: { minisitePages?: boolean; sourcesOf?: (itemIds: string[]) => Promise<Map<string, string>> }
): Promise<Map<string, SiteLink[]>>
