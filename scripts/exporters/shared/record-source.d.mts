/** Types of `record-source.mjs`. */

import type { Query, Site } from './sites.d.mts'

export type RecordSource = 'trails' | 'virtualMuseum' | 'sharingHistory' | 'explore'

export const RECORD_SOURCES: readonly RecordSource[]

export function recordSource(
  item: { project_id: string | null },
  showingSites: readonly string[],
  homeSite: string | null,
  exploreProjectIds?: ReadonlySet<string>
): RecordSource

export function loadExploreProjectIds(query: Query): Promise<Set<string>>

export function recordSourceRank(source: string | null | undefined): number

export function loadHomeSites(dir?: string): Map<string, string>

export function recordSources(
  query: Query,
  itemIds: string[],
  sites: Site[],
  homeSites: ReadonlyMap<string, string>
): Promise<Map<string, RecordSource>>
