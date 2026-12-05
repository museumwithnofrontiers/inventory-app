// @ts-check
/**
 * Pictures still on the legacy media server (pass 3, Explore B3): Explore's
 * travel layer and home records name their pictures by a path on
 * images.museumwnf.org, which the site used to join to the host itself
 * (viewer-core `mediaUrl`, `config.media.legacyHost`). An exporter ships the
 * address instead, the same one `mediaUrl` builds, so the site needs no
 * knowledge of the legacy host. Until the pictures move into the inventory.
 *
 * Types are in `legacy-media.d.mts`.
 */

/** The legacy media server. */
export const LEGACY_MEDIA_HOST = 'https://images.museumwnf.org'

/** An address already, not a path (as viewer-core's `mediaUrl` tells them apart). */
const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

/**
 * The address of a legacy media file: `<host>/<size>/<path>`. `size` is one of
 * the legacy server's size names (`zoom`, `hi_res`, `lo_res`, `small`). A path
 * that is already an address comes back as it is; no path gives null.
 *
 * @param {unknown} path
 * @param {string} [size]
 * @returns {string | null}
 */
export function legacyMediaUrl(path, size = 'hi_res') {
  if (typeof path !== 'string' || path.trim() === '') return null
  if (ABSOLUTE.test(path)) return path
  return `${LEGACY_MEDIA_HOST}/${size}/${path.replace(/^\/+/, '')}`
}
