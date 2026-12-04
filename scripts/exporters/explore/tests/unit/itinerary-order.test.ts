import { describe, expect, it } from 'vitest'

import { mysqlJsonOrder } from '../../src/exporters/collection-exporter.js'

describe('mysqlJsonOrder', () => {
  it('orders keys by byte length, then by bytes', () => {
    expect(Object.keys(mysqlJsonOrder({ bb: 1, a: 1, ab: 1, é: 1, z: 1 }))).toEqual(['a', 'z', 'ab', 'bb', 'é'])
  })
})
