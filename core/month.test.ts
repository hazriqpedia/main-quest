import { describe, expect, it } from 'vitest'
import { lookBackYear, startYear } from './month.ts'

describe('the year to look back on', () => {
  it('is this year in November and December', () => {
    expect(lookBackYear('2026-11-01')).toBe(2026)
    expect(lookBackYear('2026-12-31')).toBe(2026)
  })

  it('is last year in January, while the new year is still starting', () => {
    expect(lookBackYear('2027-01-15')).toBe(2026)
  })

  it('is none for the rest of the year, so nothing gets in the way', () => {
    for (const date of ['2026-02-01', '2026-06-30', '2026-10-31']) expect(lookBackYear(date)).toBeNull()
  })
})

describe('the year to start', () => {
  it('is the next year in December, and this year in January', () => {
    expect(startYear('2026-12-01')).toBe(2027)
    expect(startYear('2027-01-20')).toBe(2027)
  })

  it('is none the rest of the year, and not yet in November', () => {
    for (const date of ['2026-11-30', '2026-06-15', '2027-02-01']) expect(startYear(date)).toBeNull()
  })
})
