import { describe, expect, it } from 'vitest'

import { isHidden } from '../../src/exporters/gallery-exporter.js'

/**
 * Visibility is whether the gallery has a website (isHidden). Legacy's
 * `status`, `featured` and `live_date` were the old portal's runtime state and
 * no longer ship (pass 8): the sites pick featured galleries at random.
 */
describe('isHidden', () => {
  const sites = new Set(['glass-uuid', 'arts-in-dialogue-uuid'])

  it('shows a gallery or exhibition only when it has a website', () => {
    expect(isHidden('glass-uuid', sites)).toBe(false)
    expect(isHidden('doubts-uuid', sites)).toBe(true)
  })

  it("ignores legacy's status: Arts in Dialogue (54, status H) has a site", () => {
    expect(isHidden('arts-in-dialogue-uuid', sites)).toBe(false)
  })
})
