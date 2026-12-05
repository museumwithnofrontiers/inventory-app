/** Types of `minisite-links.mjs`. */

import type { Site } from './sites.d.mts'

export interface LinkedCollection {
  id: string
  parent_id: string | null
  purpose?: string | null
  display_order?: number | null
  items?: Array<{ id: string } | string>
  [key: string]: unknown
}

export interface OnDisplayIn {
  exhibition_id: string
  theme_id: string
  url: string | null
}

export interface ExhibitionLinks {
  urls: Map<string, string>
  onDisplayIn: Map<string, OnDisplayIn[]>
}

export function minisiteOrigins(sites: readonly Site[], parent: string): Map<string, string>

export function exhibitionLinks(
  collections: readonly LinkedCollection[],
  origins: ReadonlyMap<string, string>,
  options?: { rootPurpose?: string }
): ExhibitionLinks

export function introductionLinks(
  collections: readonly LinkedCollection[],
  origins: ReadonlyMap<string, string>,
  options?: { rootPurpose?: string }
): Map<string, string>
