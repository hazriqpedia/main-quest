import { describe, expect, it } from 'vitest'
import { profileSchema } from '../../core/schemas.ts'
import { adviceFacts } from './insights.ts'
import { accountsFileSchema, setupSchema } from './schemas.ts'

// All invented.
const setup = setupSchema.parse({
  schema_version: 1,
  pay: [
    { from: '2025-01', net_rm: 4000, gross_rm: 5000, reason: 'joined' },
    { from: '2026-05', net_rm: 4400, gross_rm: 5500, reason: 'increment' },
  ],
  savings_plan: [{ name: 'Rainy day', amount_rm: 440, account_id: 'rainy-day' }],
  cards: [{ id: 'demo', name: 'Demo card' }],
  commitments: [
    { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 900 },
    { id: 'phone', name: 'Phone plan', kind: 'installment', amount_rm: 100, card_id: 'demo', ends: '2027-01' },
    { id: 'sofa', name: 'Sofa', kind: 'installment', amount_rm: 200, ends: '2027-01' },
    { id: 'car', name: 'Car', kind: 'installment', amount_rm: 500, ends: '2028-06' },
    { id: 'music', name: 'Music', kind: 'subscription', amount_rm: 20, card_id: 'demo' },
    { id: 'tax', name: 'Road tax', kind: 'bill', amount_rm: 240, due_months: [3] },
    { id: 'old', name: 'Old plan', kind: 'installment', amount_rm: 50, ends: '2026-01' },
  ].map((c) => ({ variable: false, active: true, ...c })),
})
const accounts = accountsFileSchema.parse({
  schema_version: 1,
  accounts: [
    {
      id: 'rainy-day',
      name: 'Rainy day',
      unit: 'RM',
      goal: { target: 5000, by: '2027-12' },
      entries: [{ id: 'a', date: '2026-09-01', type: 'check', amount: 3000 }],
    },
    { id: 'gold', name: 'Gold', unit: 'g', entries: [{ id: 'b', date: '2026-09-01', type: 'check', amount: 2 }] },
  ],
}).accounts
const profile = profileSchema.parse({
  schema_version: 1,
  about: { birthday: '1990-12-15' },
  career: [{ from: '2025-01', employer: 'Contoh Co', role: 'Tester', highlights: ['Shipped a thing'] }],
  weight: [],
})
const month = (m: string, status: string, spend: number) => ({
  month: m,
  status,
  cards: [{ id: 'demo', name: 'Demo card', statement_sen: 110000 }],
  variable_by_category_sen: { food: 30000, other: 5000 },
  totals: { income_sen: 440000, spend_sen: spend, savings_sen: 44000, left_over_sen: 440000 - spend - 44000, card_sen: 110000, on_card_sen: 12000 },
  shares: { saved_pct: 10, cards_pct: 25 },
})

const facts = (history: object[] = []) =>
  adviceFacts({
    month: '2026-11',
    setup,
    profile,
    accounts,
    transfers: [],
    current: month('2026-11', 'draft', 200000) as never,
    history: history as never,
  })

describe('facts for advice', () => {
  it('knows the person and how their pay has moved', () => {
    const { you, pay } = facts()
    expect(you).toMatchObject({ age: 35, job: { employer: 'Contoh Co', role: 'Tester', months: 22 } })
    expect(pay).toMatchObject({ net_sen: 440000, since: '2026-05', months_since_change: 6, last_change_pct: 10, change_over_year_pct: 10 })
  })

  it('shows what is committed every month and when it frees up', () => {
    const { fixed, installments, frees_up } = facts()
    expect(fixed.monthly_sen).toBe(174000) // rent, three live installments, music, road tax spread
    expect(fixed.share_of_pay_pct).toBe(40)
    expect(installments.map((i) => [i.name, i.months_left])).toEqual([['Phone plan', 3], ['Sofa', 3], ['Car', 20]])
    expect(frees_up).toEqual([
      { from: '2027-02', names: ['Phone plan', 'Sofa'], monthly_sen: 30000, total_monthly_sen: 30000 },
      { from: '2028-07', names: ['Car'], monthly_sen: 50000, total_monthly_sen: 80000 },
    ])
  })

  it('adds up installments by lender, since a provider sends one repayment for all its plans', () => {
    const tagged = setupSchema.parse({
      ...setup,
      commitments: setup.commitments.map((c) => (c.id === 'phone' || c.id === 'sofa' ? { ...c, lender: 'Demo Later' } : c)),
    })
    const result = adviceFacts({ month: '2026-11', setup: tagged, profile, accounts, transfers: [], current: month('2026-11', 'draft', 200000) as never, history: [] })
    expect(result.installments_by_lender).toEqual([{ lender: 'Demo Later', plans: 2, monthly_sen: 30000, left_sen: 90000 }])
    expect(result.installments.find((i) => i.name === 'Car')?.lender).toBeNull()
    expect(facts().installments_by_lender).toEqual([]) // untagged data still reads fine
  })

  it('totals the costs that come once or twice a year', () => {
    expect(facts().yearly_costs).toEqual({
      items: [{ name: 'Road tax', month: '2027-03', amount_sen: 24000 }],
      total_sen: 24000,
      per_month_sen: 2000,
    })
  })

  it('says how long each account would cover usual spending', () => {
    expect(facts().outgoings).toEqual({ usual_monthly_sen: 200000, basis: 'this month so far', months: [{ month: expect.any(String), spend_sen: 200000 }] })
    const { total_sen, list } = facts([month('2026-10', 'closed', 100000)]).accounts
    expect(total_sen).toBe(300000)
    expect(list[0]).toMatchObject({ name: 'Rainy day', balance: 3000, months_of_spending: 3, goal: { percent: 60, remaining: 2000 } })
    expect(list[1]).toMatchObject({ name: 'Gold', unit: 'g', months_of_spending: null })
  })

  it('lines up the months for comparison', () => {
    expect(facts([month('2026-10', 'closed', 100000)]).months.map((m) => [m.month, m.preview])).toEqual([
      ['2026-10', false],
      ['2026-11', true],
    ])
  })

  it('splits each statement into regular payments and the rest', () => {
    // Phone plan 100 and music 20 are charged to the card every month.
    expect(facts().this_month.cards).toEqual([
      { name: 'Demo card', statement_sen: 110000, regular_sen: 12000, beyond_regular_sen: 98000, smaller_than_regular: false },
    ])
  })

  it('says how much room there is for everyday spending, and what was logged', () => {
    expect(facts().everyday).toEqual({ room_each_month_sen: 222000, planned_sen: 0, left_in_plan_sen: 222000, logged_this_month_sen: 35000 })
  })

  it('knows the best pay so far and the gap to the saving goal', () => {
    expect(facts().pay.highest).toEqual({ net_sen: 440000, from: '2026-05' })
    expect(facts().savings_plan.short_of_goal_each_month_sen).toBe(44000)
  })
})
