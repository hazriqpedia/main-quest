import { describe, expect, it } from 'vitest'
import { bmiOf, hajjYear } from './hajj.ts'

describe('Hajj figures', () => {
  it('gives the Western year of a Hajj season', () => {
    expect(hajjYear(1447)).toBe(2026)
    expect(hajjYear(1448)).toBe(2027)
    expect(hajjYear(1500)).toBe(2077)
  })

  it('works out body-mass index to one decimal, from invented figures', () => {
    expect(bmiOf(80, 180)).toBe(24.7)
    expect(bmiOf(null, 180)).toBeNull()
  })
})
