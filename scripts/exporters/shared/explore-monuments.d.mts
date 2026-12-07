/** Types of `explore-monuments.mjs`. */

import type { Query } from './sites.d.mts'

/** A record of a location. */
export interface ExploreMember {
  location: string
  item: string
  /** Its membership's display_order. */
  order: number | null
  /** Where it comes from (`record-source.mjs`). */
  source: string | null
}

export interface ExploreRelations {
  /** Record id → its parts (monument or object children), in order. */
  children: Map<string, string[]>
  /** Record id → the records it is linked to in the Explore context, either way. */
  links: Map<string, Set<string>>
}

/** A monument of a location. */
export interface ExploreMonument {
  main: string
  /** The location's records linked to the main record in the Explore context. */
  related: string[]
  /** The main record's parts. */
  parts: string[]
}

export function groupExploreMonuments(members: ExploreMember[], relations: ExploreRelations): Map<string, ExploreMonument[]>

export function loadExploreMonumentRelations(query: Query, itemIds: string[], exploreContextId: string): Promise<ExploreRelations>

export function loadMuseumBuildings(query: Query, itemIds: string[]): Promise<Map<string, string[]>>
