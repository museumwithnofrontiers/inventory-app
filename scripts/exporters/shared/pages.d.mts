/** Types of `pages.mjs`. */
import type { ExploreMember, ExploreRelations } from './explore-monuments.d.mts'
import type { Query, Site, SiteLink } from './sites.mjs'

export const EXHIBITION_PAGE_PARENTS: string[]
export function exploreMonuments(
  members: ExploreMember[],
  relations: ExploreRelations
): Map<string, { location: string; main: string }[]>
export function resolveItemPages(
  query: Query,
  links: Map<string, SiteLink[]>,
  sites: Site[],
  parents: Map<string, string | null>,
  options?: { minisitePages?: boolean; sourcesOf?: (itemIds: string[]) => Promise<Map<string, string>> }
): Promise<Map<string, SiteLink[]>>
