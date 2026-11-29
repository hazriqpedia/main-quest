import { describe, expect, it } from 'vitest'
import { spreadOf } from './spread.ts'

// Invented.
const holding = (name: string, holds: string, sen: number) => ({ name, holds: holds as never, value_sen: sen })

describe('spread', () => {
  const result = spreadOf([
    holding('Pension', 'retirement_fund', 600000),
    holding('Fund', 'savings_fund', 300000),
    holding('Wallet', 'cash', 80000),
    holding('Coin', 'crypto', 20000),
    holding('Empty', 'other', 0),
  ])

  it('splits everything by what it is in, largest first', () => {
    expect(result.by_type.map((t) => [t.holds, t.share_pct])).toEqual([
      ['retirement_fund', 60],
      ['savings_fund', 30],
      ['cash', 8],
      ['crypto', 2],
    ])
  })

  it('finds the largest single place outside retirement', () => {
    expect(result.outside_retirement).toEqual({ total_sen: 400000, largest_name: 'Fund', largest_pct: 75 })
    expect(spreadOf([holding('Pension', 'retirement_fund', 1)]).outside_retirement).toBeNull()
  })
})
