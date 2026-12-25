import { describe, expect, it } from 'vitest'
import { headline, nextMilestone } from './headline.ts'

// All invented.
describe('nextMilestone', () => {
  it('is the next 1, 2.5 or 5 times a power of ten', () => {
    expect([700, 1000, 3200, 12_345, 31_000, 77_000, 260_000].map((rm) => nextMilestone(rm * 100)! / 100)).toEqual([1000, 2500, 5000, 25_000, 50_000, 100_000, 500_000])
  })
  it('has none for nothing or less', () => {
    expect(nextMilestone(0)).toBeNull()
    expect(nextMilestone(-5)).toBeNull()
  })
})

describe('headline', () => {
  const base = { total_sen: 22_000_00, change_sen: 12_000_00, change_from: '2026-04', accounts: [] }

  it('says what was added since the comparison month, and the next round figure', () => {
    expect(headline(base).change).toEqual({ sen: 12_000_00, since: '2026-04' })
    expect(headline(base).milestone).toEqual({ target_sen: 25_000_00, to_go_sen: 3_000_00 })
  })

  it('has no change without a month to compare with', () => {
    expect(headline({ ...base, change_sen: null, change_from: null }).change).toBeNull()
  })

  it('names how many balances are out of date and the oldest check', () => {
    expect(headline({ ...base, accounts: [{ checked: '2025-09-12' }, { checked: '2026-10-01' }] }).stale).toEqual({ count: 2, since: '2025-09' })
    expect(headline({ ...base, accounts: [{ checked: null }, { checked: '2026-10-01' }] }).stale).toEqual({ count: 2, since: null })
    expect(headline(base).stale).toBeNull()
  })
})
