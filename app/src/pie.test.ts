import { describe, expect, it } from 'vitest'
import { partAt } from './pie.ts'

const parts = [{ key: 'a', size: 25 }, { key: 'none', size: 0 }, { key: 'b', size: 25 }, { key: 'c', size: 50 }]

describe('the part under the pointer', () => {
  it('goes clockwise from the top', () => {
    expect([partAt(parts, 0.5, -0.5), partAt(parts, 0.5, 0.5), partAt(parts, -0.7, 0.01), partAt(parts, -0.5, -0.5)]).toEqual(['a', 'b', 'c', 'c'])
  })
  it('is nothing in the hole, in the corners, or with nothing to draw', () => {
    expect([partAt(parts, 0.1, 0.1), partAt(parts, 0.95, 0.95), partAt([], 0.5, 0.5)]).toEqual([undefined, undefined, undefined])
  })
})
