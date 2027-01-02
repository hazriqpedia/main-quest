import { describe, expect, it } from 'vitest'
import { earlyPayoff, monthsCovered, settle } from './loan-early.ts'
import { setupSchema, type Commitment, type Setup } from './schemas.ts'

// All invented.
const loan = (id: string, name: string, amount_rm: number, more: object = {}) => ({ id, name, kind: 'installment', amount_rm, active: true, variable: false, ...more })
const setup = (commitments: object[]): Setup => setupSchema.parse({ schema_version: 1, pay: [{ from: '2026-01', net_rm: 4000 }], savings_plan: [], cards: [], commitments })
const MONTH = '2026-11'

const lamp = loan('lamp', 'Lamp', 40, { lender: 'PayLater', started: '2026-09', ends: '2027-02', price_rm: 240 })
const desk = loan('desk', 'Desk', 60, { lender: 'PayLater', started: '2026-06', ends: '2027-05', price_rm: 660 })
const bike = loan('bike', 'Bike', 200, { ends: '2029-06' })

describe('trying to pay a plan early', () => {
  const tried = earlyPayoff(setup([lamp, desk, bike]), MONTH, ['lamp', 'desk'])

  it('takes at most the payments after this month', () => {
    // Lamp: Dec, Jan, Feb. Desk: Dec to May.
    expect(tried.most_sen).toBe(4000 * 3 + 6000 * 6)
    expect(tried.unknown).toEqual([])
  })

  it('says what comes back each month, from when, and what is left to pay then', () => {
    expect(tried).toMatchObject({ frees_sen: 10000, from: '2026-12', monthly_before_sen: 30000, monthly_after_sen: 20000, share_before_pct: 8, share_after_pct: 5 })
    expect(tried).toMatchObject({ last_before: '2029-06', last_after: '2029-06', none_left: false })
  })

  it('claims a saving only against the figure the lender gives, and only a smaller one', () => {
    expect(tried.saves_sen).toBeNull()
    const against = (figure: number) => earlyPayoff(setup([lamp, desk, bike]), MONTH, ['lamp', 'desk'], figure).saves_sen
    expect(against(45_000)).toBe(3000)
    expect(against(48_000)).toBeNull()
    expect(against(60_000)).toBeNull()
  })

  it('counts only what is really not paid in the first month', () => {
    const ending = loan('ending', 'Ending', 30, { ends: MONTH })
    const later = loan('later', 'Later', 70, { started: '2027-02', ends: '2027-04' })
    const found = earlyPayoff(setup([ending, later, lamp]), MONTH, ['ending', 'later', 'lamp'])
    expect(found.frees_sen).toBe(found.monthly_before_sen - found.monthly_after_sen)
    expect(found).toMatchObject({ from: '2026-12', frees_sen: 4000, ends_by: '2027-04' })
    expect(earlyPayoff(setup([later]), MONTH, ['later'])).toMatchObject({ from: '2027-02', frees_sen: 7000 })
    expect(earlyPayoff(setup([loan('card', 'Open plan', 55), lamp]), MONTH, ['card', 'lamp']).ends_by).toBeNull()
  })

  it('names the part someone else gives back', () => {
    const gift = loan('gift', 'Gift', 50, { ends: '2027-03', for_someone: { who: 'Uncle', back_rm: 30 } })
    expect(earlyPayoff(setup([gift]), MONTH, ['gift'])).toMatchObject({ frees_sen: 5000, back_sen: 3000 })
  })

  it('says whether each plan adds to its price, and never calls an unknown one free', () => {
    expect(tried.plans.map((p) => [p.name, p.cost])).toEqual([['Lamp', 'none'], ['Desk', 'adds']])
    expect(earlyPayoff(setup([bike]), MONTH, ['bike']).plans[0]!.cost).toBe('unknown')
  })

  it('cannot put a figure on a plan with no last month', () => {
    const open = earlyPayoff(setup([loan('card', 'Open plan', 55), lamp]), MONTH, ['card', 'lamp'])
    expect(open).toMatchObject({ most_sen: null, unknown: ['Open plan'], saves_sen: null, frees_sen: 9500 })
  })

  it('leaves nothing when everything is chosen', () => {
    expect(earlyPayoff(setup([lamp]), MONTH, ['lamp'])).toMatchObject({ none_left: true, monthly_after_sen: 0, last_after: null })
  })

  it('ignores a paused, finished or unknown id', () => {
    expect(earlyPayoff(setup([loan('rest', 'Resting', 80, { active: false }), lamp]), MONTH, ['rest', 'nope']).plans).toEqual([])
  })

  it('changes nothing in the setup it was given', () => {
    const before = setup([lamp])
    earlyPayoff(before, MONTH, ['lamp'])
    expect(before.commitments[0]).not.toHaveProperty('settled')
  })
})

describe('recording a payoff', () => {
  const [l] = setup([lamp]).commitments as [Commitment]
  const done = (paidThisMonth: boolean, month = MONTH) => settle(l, month, { on: '2026-11-09', paidThisMonth, paid_rm: 120 })

  it('keeps the original last month and ends at the last instalment really paid', () => {
    expect(done(true)).toMatchObject({ ends: '2026-11', settled: { on: '2026-11-09', planned_ends: '2027-02', paid_rm: 120 } })
    expect(done(false)).toMatchObject({ ends: '2026-10' })
  })

  it('ends before it started when it was paid off before the first instalment', () => {
    const [soon] = setup([loan('soon', 'Soon', 40, { started: '2027-01', ends: '2027-03' })]).commitments as [Commitment]
    // Never a month ahead, which would announce money freed then.
    expect(settle(soon, MONTH, { on: '2026-11-09', paidThisMonth: false }).ends).toBe('2026-10')
    expect(settle(soon, MONTH, { on: '2026-11-09', paidThisMonth: true }).ends).toBe('2026-10')
  })
})

describe('how long the usable savings last', () => {
  it('is what is usable over usual spending, before and after paying out of it', () => {
    expect(monthsCovered(1_000_000, 250_000, 100_000, 3)).toEqual({ before: 10, after: 7.5 })
    expect(monthsCovered(50_000, 250_000, 100_000, 1)).toEqual({ before: 0.5, after: 0 })
    expect(monthsCovered(1_000_000, null, 100_000, 3)).toBeNull()
    expect(monthsCovered(1_000_000, 250_000, 100_000, 0)).toBeNull()
  })
})
