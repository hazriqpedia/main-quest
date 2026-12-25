import { describe, expect, it } from 'vitest'
import { savingsOverview } from './savings.ts'
import { savingsInsights, savingsTodos } from './savings-insights.ts'
import { accountsFileSchema, setupSchema } from './schemas.ts'
import { holdsOf } from './reach.ts'

// All invented.
const check = (date: string, amount: number) => ({ id: `c${date}`, date, type: 'check', amount })
const account = (id: string, name: string, entries: object[], extra: object = {}) => ({ id, name, unit: 'RM', purpose: 'growing', entries, ...extra })

function overviewOf(accounts: object[], today: string) {
  const file = accountsFileSchema.parse({ schema_version: 1, accounts })
  const overview = savingsOverview({ file, transfers: [], setup: setupSchema.parse({ schema_version: 1, cards: [], commitments: [] }), today, usualMonthlySen: null })
  return { file, overview }
}
function insights(accounts: object[], today = '2026-07-15', place: { name: string; pct: number; accounts: number } | null = null) {
  const { file, overview } = overviewOf(accounts, today)
  return savingsInsights({ accounts: overview.accounts, holds: new Map(file.accounts.map((a) => [a.id, holdsOf(a)])), places: place, total_sen: overview.total_sen, today })
}
const ids = (...args: Parameters<typeof insights>) => insights(...args).map((i) => i.id)
const todos = (accounts: object[], today = '2026-07-15') => savingsTodos({ accounts: overviewOf(accounts, today).overview.accounts, today })
const todoIds = (...args: Parameters<typeof todos>) => todos(...args).map((t) => t.id)

describe('savings insights', () => {
  it('always has the next round figure to aim for', () => {
    expect(insights([account('a', 'Pot', [check('2026-07-01', 900)])])).toEqual([{ id: 'next', text: 'RM 100 to go to RM 1,000 in all.' }])
  })

  it('says since when a balance has not moved, after a year', () => {
    const still = (from: string) => insights([account('a', 'Pot', [check(from, 70), check('2026-07-01', 70)])]).find((i) => i.id === 'still')
    expect(still('2025-03-01')!.text).toBe('Pot has held RM 70 since March 2025.')
    expect(still('2026-03-01')).toBeUndefined()
  })

  it('says when a round figure was crossed between two checks', () => {
    const text = insights([account('a', 'Pot', [check('2026-05-01', 900), check('2026-07-01', 1100)])])[0]!.text
    expect(text).toBe('Pot passed RM 1,000 between May 2026 and July 2026.')
  })

  it('names a place only when several accounts sit there', () => {
    const pot = [account('a', 'Pot', [check('2026-07-01', 900)])]
    expect(ids(pot, '2026-07-15', { name: 'Bank', pct: 80, accounts: 2 })).toContain('place')
    expect(ids(pot, '2026-07-15', { name: 'Bank', pct: 80, accounts: 1 })).not.toContain('place')
  })

  it('says at most three', () => {
    const all = [
      account('asb', 'ASB', [check('2025-01-01', 70), check('2026-12-01', 70)]),
      account('a', 'Pot', [check('2026-10-01', 900), check('2026-12-01', 1100)]),
    ]
    expect(ids(all, '2026-12-15', { name: 'Bank', pct: 80, accounts: 2 })).toEqual(['payout', 'place', 'crossed'])
  })
})

describe('savings to do', () => {
  it('says how much relief is left on a PRS that rose, until the year ends', () => {
    const prs = [account('prs', 'My PRS', [check('2025-12-01', 1000), check('2026-07-01', 2200)], { purpose: 'retirement' })]
    expect(todos(prs)[0]).toMatchObject({ id: 'prs', title: 'PRS relief: RM 1,800 left until 31 December', note: 'If this year’s RM 1,200 rise was all your money.' })
    expect(todoIds(prs, '2027-01-15')).not.toContain('prs')
  })

  it('asks for a new goal once one was reached and has run out', () => {
    expect(todoIds([account('a', 'Pot', [check('2026-07-01', 900)], { goal: { target: 500, by: '2026-06' } })])).toContain('goal')
    expect(todoIds([account('a', 'Pot', [check('2026-07-01', 900)], { goal: { target: 500, by: '2027-06' } })])).not.toContain('goal')
  })

  it('names the accounts with a difference or an old balance, and asks for places once', () => {
    const two = [account('a', 'Pot', [check('2026-01-01', 900), check('2026-02-01', 950)]), account('b', 'Tin', [check('2026-07-01', 10)])]
    expect(todos(two)).toEqual([
      { id: 'explain', title: 'Say where a difference came from', accounts: [{ id: 'a', name: 'Pot' }] },
      { id: 'stale', title: 'Check old balances', accounts: [{ id: 'a', name: 'Pot' }] },
      { id: 'place', title: 'Say where each account is held', accounts: [] },
    ])
    expect(todoIds(two.map((a) => ({ ...a, provider: 'Bank' })))).not.toContain('place')
  })
})
