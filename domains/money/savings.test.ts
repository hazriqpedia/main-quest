import { describe, expect, it } from 'vitest'
import { savingsOverview } from './savings.ts'
import { accountsFileSchema, setupSchema } from './schemas.ts'

// All invented.
const setup = setupSchema.parse({
  schema_version: 1,
  cards: [],
  commitments: [],
  savings_plan: [{ name: 'Rainy day', amount_rm: 100, account_id: 'rainy' }],
})
const past = (date: string, amount: number) => ({ id: `p${date}`, date, type: 'check', amount, imported: true })
const file = (accounts: object[], cushion_rm?: number) =>
  accountsFileSchema.parse({ schema_version: 1, accounts, ...(cushion_rm ? { cushion_rm } : {}) })

const rainy = {
  id: 'rainy', name: 'Rainy day', unit: 'RM', purpose: 'emergency', goal: { target: 4000 },
  entries: [past('2025-01-10', 1000), past('2025-11-10', 2000), past('2026-09-10', 3000)],
}
const fund = {
  id: 'fund', name: 'Fund', unit: 'RM', purpose: 'growing',
  entries: [past('2024-06-30', 500), past('2026-09-30', 1000)],
}
const gold = {
  id: 'gold', name: 'Gold', unit: 'g', purpose: 'growing',
  entries: [{ id: 'g1', date: '2025-01-01', type: 'in', kind: 'gap', amount: 2, paid_rm: 600, imported: true }],
}

const overview = (accounts: object[], extra: { cushion?: number; usual?: number } = {}) =>
  savingsOverview({ file: file(accounts, extra.cushion), transfers: [], setup, today: '2026-11-15', usualMonthlySen: extra.usual ?? null })

describe('savings overview', () => {
  it('totals each section and its share', () => {
    const { total_sen, sections } = overview([rainy, fund])
    expect(total_sen).toBe(400000)
    expect(sections.map((s) => [s.purpose, s.total_sen, s.share_pct])).toEqual([
      ['emergency', 300000, 75],
      ['growing', 100000, 25],
    ])
  })

  it('compares with the earliest month of the year whose money had mostly been checked', () => {
    // In Nov 2025 the unchecked part is under a tenth of the money.
    const result = overview([rainy, { ...fund, entries: [past('2024-06-30', 100), past('2026-09-30', 1000)] }])
    expect(result.change_from).toBe('2025-11')
    expect(result.change_year_sen).toBe(190000)
    expect(result.accounts[0]!.change_year).toBe(100000)
  })

  it('does not measure from a figure carried forward from long before', () => {
    const big = { ...fund, entries: [past('2024-07-31', 9000), past('2026-04-30', 9500)] }
    const result = overview([rainy, big])
    expect(result.change_from).toBe('2026-04')
    expect(result.accounts.map((a) => a.change_from)).toEqual(['2025-11', '2024-07'])
  })

  it('draws the total over every month from the first record', () => {
    const { history } = overview([rainy, fund])
    expect(history[0]).toEqual({ month: '2024-06', total_sen: 50000 })
    expect(history.at(-1)).toEqual({ month: '2026-11', total_sen: 400000 })
    expect(history.find((p) => p.month === '2025-01')!.total_sen).toBe(150000)
  })

  it('finds the highest and lowest', () => {
    expect(overview([rainy]).accounts[0]).toMatchObject({
      high: { month: '2026-09', balance: 300000 },
      low: { month: '2025-01', balance: 100000 },
    })
  })

  it('measures the cushion against its target and usual spending', () => {
    expect(overview([rainy, fund], { cushion: 12000, usual: 150000 }).cushion).toEqual({
      target_sen: 1200000, held_sen: 300000, percent: 25, months_covered: 2,
      accounts: [{ id: 'rainy', name: 'Rainy day', balance_sen: 300000, checked: '2026-09-10' }],
    })
  })

  it('says which savings could be reached, with usual spending beside it', () => {
    const { reach, usual_monthly_sen } = overview([rainy, fund], { usual: 150000 })
    expect(reach.ready_sen).toBe(300000)
    expect(reach.sellable_sen).toBe(100000)
    expect(reach.with_hajj_sen).toBe(400000)
    expect(usual_monthly_sen).toBe(150000)
  })

  it('measures the Hajj savings against the full cost', () => {
    const pilgrim = { ...fund, id: 'pilgrim', purpose: 'hajj', entries: [past('2026-11-01', 29970)] }
    const plan = setupSchema.parse({ schema_version: 1, cards: [], commitments: [], savings_plan: [{ name: 'Pilgrim', amount_rm: 1000, account_id: 'pilgrim' }] })
    const { hajj } = savingsOverview({ file: file([pilgrim]), transfers: [], setup: plan, today: '2026-11-15', usualMonthlySen: null })
    expect(hajj).toEqual({ season: '2027 (1448H)', cost_sen: 3330000, held_sen: 2997000, percent: 90, short_sen: 333000, months_to_go: 4 })
    expect(overview([rainy]).hajj).toBeNull()
  })

  it('adds gold to the total only once it has a price, and never to the line', () => {
    expect(overview([fund, gold])).toMatchObject({ total_sen: 100000, gold: null })
    const priced = overview([fund, { ...gold, entries: [...gold.entries, { id: 'p', date: '2026-11-01', type: 'price', kind: 'gap', amount: 400 }] }])
    expect(priced).toMatchObject({ total_sen: 180000, gold: { value_sen: 80000, price_date: '2026-11-01' } })
    expect(priced.history.at(-1)!.total_sen).toBe(100000)
    expect(priced.sections[0]!.total_sen).toBe(180000)
  })

  it('values gold month by month from the first price', () => {
    const entries = [...gold.entries, { id: 'p', date: '2026-09-20', type: 'price', kind: 'gap', amount: 400 }, { id: 'q', date: '2026-11-02', type: 'price', kind: 'gap', amount: 500 }]
    expect(overview([{ ...gold, entries }]).accounts[0]!.value_series).toEqual([
      { month: '2026-09', value: 80000 },
      { month: '2026-10', value: 80000 },
      { month: '2026-11', value: 100000 },
    ])
  })

  it('draws the money-put-in line only while every difference is explained', () => {
    const checked = (added?: number) => ({
      ...rainy,
      entries: [past('2026-09-10', 3000), { id: 'c', date: '2026-11-05', type: 'check', amount: 3300, ...(added === undefined ? {} : { added }) }],
    })
    expect(overview([checked()]).accounts[0]).toMatchObject({ put_in_line: null, growth: { unexplained: 1 } })
    expect(overview([checked(200)]).accounts[0]!.put_in_line).toEqual([
      { month: '2026-09', value: 300000 },
      { month: '2026-10', value: 300000 },
      { month: '2026-11', value: 320000 },
    ])
  })

  it('gives no yearly rate before a year of knowing what was put in', () => {
    const young = { ...rainy, entries: [past('2026-09-10', 3000), { id: 'd', date: '2026-10-01', type: 'dividend', amount: 90 }] }
    expect(overview([young]).accounts[0]!.rate_pct).toBeNull()

    const old = { ...rainy, entries: [past('2025-06-10', 1000), { id: 'd', date: '2026-03-01', type: 'dividend', amount: 50 }] }
    expect(overview([old]).accounts[0]!.rate_pct).toBe(5)
  })

  it('knows which balances are over a month old', () => {
    expect(overview([rainy]).accounts[0]!.stale).toBe(true)
    expect(overview([{ ...rainy, entries: [past('2026-11-01', 10)] }]).accounts[0]!.stale).toBe(false)
  })
})
