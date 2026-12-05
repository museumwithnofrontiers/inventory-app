import { describe, expect, it } from 'vitest'

import { homeSiteByProject, projectTone } from '../../src/core/project-homes.js'

// The same rules as dxa-gallery's src/core/site-urls.ts (inventory-app#2883).
describe('project homes', () => {
  it("finds a project's home: a standalone site's project_ids first, else the site naming it", () => {
    const homes = homeSiteByProject(
      { byProject: new Map([['isl', 'islamicart']]), bySiteCollection: new Map([['c-carpets', 'carpets'], ['c-x', 'x']]) },
      new Map([['c-carpets', 'dca-project'], ['c-x', 'isl']])
    )
    expect([...homes]).toEqual([['isl', 'islamicart'], ['dca-project', 'carpets']])
  })

  it('gives a project with no home site the galleries tone, a known home its own', () => {
    expect(projectTone(null)).toBe('galleries')
    expect(projectTone('islamicart')).toBe('isl')
    expect(projectTone('glass')).toBe('dga')
  })
})
