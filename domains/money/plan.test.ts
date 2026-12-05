import { describe, expect, it } from 'vitest'
import { planBasis } from './plan-facts.ts'
import { planFor, type LastStatement } from './plan.ts'
import { setupSchema, type Setup } from './schemas.ts'

// All invented.
const base = {
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 5000 }],
  savings_plan: [{ name: 'Rainy day', amount_rm: 1000 }],
  cards: [{ id: 'blue', name: 'Blue card' }, { id: 'red', name: 'Red card' }],
  commitments: [
    { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 1500 },
    { id: 'power', name: 'Power', kind: 'bill', amount_rm: 100, card_id: 'blue' },
    { id: 'sofa', name: 'Sofa', kind: 'installment', amount_rm: 200, card_id: 'blue', ends: '2027-01' },
    { id: 'done', name: 'Old phone', kind: 'installment', amount_rm: 90, card_id: 'blue', ends: '2026-02' },
    { id: 'tax', name: 'Road tax', kind: 'bill', amount_rm: 240, due_months: [1] },
    { id: 'music', name: 'Music', kind: 'subscription', amount_rm: 20, card_id: 'red' },
  ].map((c) => ({ variable: false, active: true, ...c })),
  everyday: [
    { id: 'food', name: 'Food', amount_rm: 800, category: 'food', card_id: 'blue' },
    { id: 'water', name: 'Water refills', amount_rm: 30, category: 'bills' },
  ],
}
const setup = (changes: object = {}): Setup => setupSchema.parse({ ...base, ...changes })
const MONTH = '2026-11'
const codes = (s: Setup, last: LastStatement[] = []) => planFor(s, MONTH, last).checks.map((c) => c.code)

describe('a usual month as planned', () => {
  const plan = planFor(setup(), MONTH)

  it('takes payments, savings and everyday spending off the take-home', () => {
    // 1500 + 100 + 200 + 240 spread over 12 + 20.
    expect(plan.totals).toEqual({ pay_sen: 500000, commitments_sen: 184000, payments_sen: 164000, loans_sen: 20000, spending_sen: 267000, savings_sen: 100000, left_sen: 216000, everyday_sen: 83000, balance_sen: 133000 })
  })

  it('estimates each card from what it carries and what is bought on it, without finished installments', () => {
    expect(plan.cards.blue).toMatchObject({ monthly_sen: 30000, everyday_sen: 80000, estimate_sen: 110000, last: null })
    expect(plan.cards.red).toMatchObject({ estimate_sen: 2000 })
    expect(plan.bank).toEqual({ payments_sen: 152000, everyday_sen: 3000 })
  })

  it('groups where it goes, largest first, with everyday bills among the bills', () => {
    expect(plan.spread.map((p) => [p.label, p.sen])).toEqual([
      // 1500 + 100 + 20 spread + 30 everyday.
      ['Bills', 165000],
      ['Savings', 100000],
      ['Food', 80000],
      ['Installments', 20000],
      ['Subscriptions', 2000],
      ['Left', 133000],
    ])
    expect(plan.spread.at(-1)).toMatchObject({ key: 'left', pct: 27 })
  })

  it('lays the month on one sheet that adds up with what is left', () => {
    expect(plan.sheet.map((r) => [r.label, r.sen])).toEqual([
      ['Blue card', 110000],
      ['Red card', 2000],
      ['Rent', 150000],
      ['Yearly ones, spread', 2000],
      ['Bank or cash spending', 3000],
      ['Savings', 100000],
    ])
    expect(plan.sheet.reduce((total, r) => total + r.sen, 0) + plan.totals.balance_sen!).toBe(plan.totals.pay_sen)
    expect(plan.cards.blue!.parts).toEqual([
      { label: 'Installments', sen: 20000, names: ['Sofa'] },
      { label: 'Utilities', sen: 10000, names: ['Power'] },
    ])
  })

  it('shows each month as it will fall: yearly ones in full, finished installments gone', () => {
    expect(plan.forecast.map((m) => m.month)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'])
    // 5000 less 1500 rent, 100 power, 200 sofa, 20 music, 1000 savings and 830 everyday.
    expect(plan.forecast[0]!.left_sen).toBe(135000)
    expect(plan.forecast[2]).toMatchObject({ left_sen: 111000, due: ['Road tax'] })
    expect(plan.forecast[3]).toMatchObject({ left_sen: 155000, finished: ['Sofa'], freed_sen: 20000 })
  })

  it('looks ahead to yearly bills and last installments', () => {
    expect(plan.ahead).toEqual([{ month: '2027-01', yearly: { names: ['Road tax'], sen: 24000 }, ends: { names: ['Sofa'], sen: 20000 } }])
  })

  it('leaves what is left unknown without a pay', () => {
    expect(planFor(setup({ pay: [] }), MONTH).totals.balance_sen).toBeNull()
  })
})

describe('what is worth a second look', () => {
  const statement = (sen: number): LastStatement => ({ card_id: 'blue', month: '2026-11', sen, from: 'statement' })

  it('says when the plan is more than the pay', () => {
    const over = setup({ pay: [{ from: '2026-01', net_rm: 3000 }] })
    expect(planFor(over, MONTH).checks[0]).toEqual({ code: 'over', message: 'This plan is RM 670.00 more than your take-home pay.' })
  })

  it('says how much everyday spending would have to come down to clear an overspend', () => {
    expect(planFor(setup({ pay: [{ from: '2026-01', net_rm: 3000 }] }), MONTH).over).toEqual({ short_sen: 67000, cut_pct: 81 })
    // Everyday spending alone could not cover it.
    expect(planFor(setup({ pay: [{ from: '2026-01', net_rm: 2000 }] }), MONTH).over).toEqual({ short_sen: 167000, cut_pct: null })
    expect(planFor(setup(), MONTH).over).toBeNull()
    expect(planFor(setup({ pay: [] }), MONTH).over).toBeNull()
  })

  it('compares a card with what it last charged', () => {
    expect(planFor(setup(), MONTH, [statement(150000)]).checks[0]).toEqual({
      code: 'under_blue',
      message: 'Blue card is planned at RM 1,100.00, but the last statement charged RM 1,500.00.',
    })
    // A few ringgit is not worth raising.
    expect(codes(setup(), [statement(111000)])).not.toContain('under_blue')
  })

  it('says when savings fall short of the target', () => {
    expect(codes(setup({ savings_plan: [{ name: 'Rainy day', amount_rm: 900 }] }))).toContain('savings')
    expect(codes(setup())).not.toContain('savings')
    expect(planFor(setup({ savings_plan: [{ name: 'Rainy day', amount_rm: 900 }] }), MONTH).savings_target).toEqual({ target_sen: 100000, short_sen: 10000 })
    expect(planFor(setup(), MONTH).savings_target).toEqual({ target_sen: 100000, short_sen: 0 })
    expect(planFor(setup({ pay: [] }), MONTH).savings_target).toBeNull()
  })

  it('asks for everyday spending when there is none, and about a card without any', () => {
    expect(codes(setup({ everyday: [] }))[0]).toBe('no_everyday')
    expect(planFor(setup(), MONTH).checks.map((c) => c.message)).toContain('No everyday spending planned on Red card. Is that right?')
  })

  it('mentions installments about to end, and never more than three things', () => {
    expect(codes(setup())).toContain('ends')
    const everything = setup({ pay: [{ from: '2026-01', net_rm: 1000 }], everyday: [] })
    expect(codes(everything, [statement(150000)])).toHaveLength(3)
  })

  it('refuses an everyday line on a card that is not listed', () => {
    expect(() => setup({ everyday: [{ id: 'x', name: 'X', amount_rm: 1, category: 'food', card_id: 'green' }] })).toThrow()
  })

  it('marks the written view as older only when the plan changes', () => {
    expect(planBasis(setup({ payday: 28 }), MONTH)).toBe(planBasis(setup(), MONTH))
    expect(planBasis(setup({ everyday: [] }), MONTH)).not.toBe(planBasis(setup(), MONTH))
  })
})
