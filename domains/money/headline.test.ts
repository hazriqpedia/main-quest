import { describe, expect, it } from 'vitest'
import { headline, nextMilestone } from './headline.ts'

// All invented.
const line = (from: string, totals: number[]) =>
  totals.map((rm, i) => {
    const [y, m] = from.split('-').map(Number) as [number, number]
    const index = y * 12 + (m - 1) + i
    return { month: `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`, total_sen: rm * 100 }
  })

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
  // Dec 2025 is 10,000; six months of 1,000 a month to Dec 2026 would be 22,000.
  const history = line('2025-12', [10_000, 11_000, 12_000, 13_000, 14_000, 15_000, 16_000, 17_000, 18_000, 19_000, 20_000, 21_000, 22_000])

  it('says what this year has added, from the end of last year', () => {
    const h = headline({ total_sen: 22_000_00, history, today: '2026-12-06', accounts: [] })
    expect(h.this_year_sen).toBe(12_000_00)
  })

  it('works out the next round figure and how long it takes at the recent pace', () => {
    const { milestone } = headline({ total_sen: 22_000_00, history, today: '2026-12-06', accounts: [] })
    expect(milestone).toEqual({ target_sen: 25_000_00, to_go_sen: 3_000_00, pace_sen: 1_000_00, months: 3 })
  })

  it('gives no time when the total is not growing, or is far from the figure', () => {
    const flat = line('2026-01', Array(12).fill(5000))
    expect(headline({ total_sen: 5000_00, history: flat, today: '2026-12-06', accounts: [] }).milestone!.months).toBeNull()
    const slow = line('2026-01', [100, 100, 100, 100, 100, 100, 100, 101, 102, 103, 104, 105])
    expect(headline({ total_sen: 105_00, history: slow, today: '2026-12-06', accounts: [] }).milestone!.months).toBeNull()
  })

  it('has no figure for this year when the history starts later', () => {
    const late = line('2026-03', [1000, 1100, 1200])
    expect(headline({ total_sen: 1200_00, history: late, today: '2026-05-06', accounts: [] }).this_year_sen).toBeNull()
  })

  it('names how many balances are out of date and the oldest check', () => {
    const h = headline({ total_sen: 22_000_00, history, today: '2026-12-06', accounts: [{ checked: '2025-09-12' }, { checked: '2026-10-01' }] })
    expect(h.stale).toEqual({ count: 2, since: '2025-09' })
    const never = headline({ total_sen: 22_000_00, history, today: '2026-12-06', accounts: [{ checked: null }, { checked: '2026-10-01' }] })
    expect(never.stale).toEqual({ count: 2, since: null })
    expect(headline({ total_sen: 1, history, today: '2026-12-06', accounts: [] }).stale).toBeNull()
  })
})
