/**
 * The one viewer-core module the exporter uses (pass 10, V5x; as Explore): the legacy MWNF
 * address table, with no Vue behind it. viewer-core ships plain JavaScript.
 */
declare module '@museumwnf/viewer-core/legacy-addresses' {
  /** `{ slug, route }` for a legacy address of a site that has a new one, else null. */
  export function legacyAddressTarget(href: unknown): { slug: string; route: string } | null
  /** The route alone, else null. */
  export function legacyAddressRoute(href: unknown): string | null
  export const LEGACY_SITES: readonly { host: string; path?: string; slug: string; family: string }[]
}
