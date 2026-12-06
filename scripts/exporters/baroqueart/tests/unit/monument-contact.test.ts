import { describe, expect, it } from 'vitest'

import { monumentContact } from '../../src/exporters/item-exporter.js'

// Legacy's monument sheet opens the visitor contact from "Contact Details"
// (database_item.php): the lines of the monument's visit information.
describe('monumentContact', () => {
  it('keeps each line the record writes', () => {
    const visit = { address: 'Via delle Quattro Fontane 13, Rome', phone: '+39 06 4814591', email: 'info@example.org' }
    expect(monumentContact(visit)).toEqual({
      address: 'Via delle Quattro Fontane 13, Rome',
      phone: '+39 06 4814591',
      email: 'info@example.org',
    })
  })

  it('drops blank lines and the other visit fields', () => {
    expect(monumentContact({ phone: ' ', fax: '+39 1', how_to_reach: 'x', website: 'w' })).toEqual({ fax: '+39 1' })
  })

  it('is null without a contact', () => {
    expect(monumentContact({})).toBeNull()
    expect(monumentContact({ how_to_reach: 'h' })).toBeNull()
    expect(monumentContact({ phone: '' })).toBeNull()
  })
})
