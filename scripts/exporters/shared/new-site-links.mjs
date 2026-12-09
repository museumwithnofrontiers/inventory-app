// @ts-check
/**
 * Links already on the new sites (pass 3, Explore B1). Legacy texts and
 * records link to legacy MWNF addresses, which every site rewrote as it drew
 * them (viewer-core `toNewSite`, inventory-app#2482). An exporter rewrites
 * them once instead, so the package ships the new addresses: each address
 * of a legacy site that has a new one becomes `<that site's origin>/#<route>`,
 * as viewer-core's `siteAddress` writes it: a language the legacy address
 * named is the route's first segment (`#/fr/trail/62d75351`, ADR 009), and
 * none otherwise, for the site to negotiate. Any other link stays as it is.
 *
 * The table of legacy addresses and their routes has one home, viewer-core's
 * `@museumwnf/viewer-core/legacy-addresses` (`legacyAddressTarget`). This
 * module takes it as an argument, so the shared helpers stay free of npm
 * dependencies: an exporter that installs viewer-core passes it in.
 *
 * Types are in `new-site-links.d.mts`.
 */

/** An http(s) address inside a text: Markdown link targets, autolinks and bare addresses alike. */
const ADDRESS = /https?:\/\/[^\s<>"'`()[\]]+/g
/** Punctuation that ends a sentence rather than the address. */
const TRAILING = /[.,;:!?]+$/

/**
 * The new-site address of a legacy one, or null when it has none.
 *
 * @param {string} href
 * @param {readonly { slug: string, origin: string }[]} sites
 * @param {(href: string) => { slug: string, route: string } | null} resolve
 * @returns {string | null}
 */
export function newSiteUrl(href, sites, resolve) {
  const target = resolve(href)
  if (!target) return null
  const site = sites.find(s => s.slug === target.slug)
  return site ? `${site.origin}/#${withLanguagePrefix(target.route)}` : null
}

/**
 * A route whose `lang` parameter is moved to its first segment:
 * `/trail/x?tab=its&lang=fr` → `/fr/trail/x?tab=its`. Any other route as it is.
 *
 * @param {string} route
 * @returns {string}
 */
function withLanguagePrefix(route) {
  const at = route.indexOf('?')
  if (at < 0) return route
  const query = new URLSearchParams(route.slice(at + 1))
  const lang = (query.get('lang') ?? '').toLowerCase()
  if (!/^[a-z]{2}$/.test(lang)) return route
  query.delete('lang')
  const rest = query.toString()
  return `/${lang}${route.slice(0, at)}${rest ? `?${rest}` : ''}`
}

/**
 * `value` with every legacy address in it on the new sites: each string
 * (a whole address or a text holding some), in arrays and objects at any
 * depth. Keys and anything that is not a string are kept.
 *
 * @param {unknown} value
 * @param {readonly { slug: string, origin: string }[]} sites
 * @param {(href: string) => { slug: string, route: string } | null} resolve
 * @returns {unknown}
 */
export function withNewSiteLinks(value, sites, resolve) {
  if (typeof value === 'string') {
    if (!value.includes('://')) return value
    return value.replace(ADDRESS, match => {
      const tail = TRAILING.exec(match)?.[0] ?? ''
      const href = tail ? match.slice(0, -tail.length) : match
      const next = newSiteUrl(href, sites, resolve)
      return next === null ? match : next + tail
    })
  }
  if (Array.isArray(value)) return value.map(entry => withNewSiteLinks(entry, sites, resolve))
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, withNewSiteLinks(entry, sites, resolve)]))
  }
  return value
}
