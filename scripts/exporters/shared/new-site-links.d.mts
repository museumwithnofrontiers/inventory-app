/** Types of `new-site-links.mjs`. */

export type LegacyAddressResolver = (href: string) => { slug: string; route: string } | null

export interface SiteOrigin {
  slug: string
  origin: string
}

export function newSiteUrl(href: string, sites: readonly SiteOrigin[], resolve: LegacyAddressResolver): string | null

export function withNewSiteLinks(value: unknown, sites: readonly SiteOrigin[], resolve: LegacyAddressResolver): unknown
