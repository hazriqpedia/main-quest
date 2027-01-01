import { describe, expect, it } from 'vitest'
import { aheadOf, runningOf, type AheadInput, type RunningInput } from './ahead.ts'
import { commitmentSchema } from './schemas.ts'

const bill = (id: string, name: string, amount_rm: number, more: object = {}) => commitmentSchema.parse({ id, name, amount_rm, kind: 'bill', active: true, variable: false, ...more })
const usual = (usual_sen: number, excess_sen: number) => ({ usual_sen, above: excess_sen > 0, excess_sen })

const input = (more: Partial<AheadInput> = {}): AheadInput => ({
  month: '2027-01',
  spending: { income_sen: 500_000, bills_sen: 250_000, savings_sen: 80_000, estimated_bills: 0 },
  commitments: [],
  everyday: [{ category: 'food', amount_sen: 60_000 }, { category: 'groceries', amount_sen: 50_000 }],
  back_sen: 0,
  events: [],
  before: { month: '2026-12', spent_sen: 231_200, categories: { food: 94_000 }, usual: { food: usual(72_000, 9_000), shopping: usual(30_000, 4_000), other: usual(10_000, 50_000) } },
  goal: null,
  top_ref: null,
  ...more,
})

describe('what a month has to spend', () => {
  it('is income less bills and savings, beside what the last month spent', () => {
    const ahead = aheadOf(input())
    expect(ahead.room_sen).toBe(170_000)
    expect(ahead.room).toBe('RM 1,700.00 to spend after bills and savings.')
    expect(ahead.spent).toBe('You spent RM 2,312.00 in December.')
  })

  it('names bills at their usual amount, and money that may come back without counting it', () => {
    const ahead = aheadOf(input({ spending: { income_sen: 500_000, bills_sen: 250_000, savings_sen: 80_000, estimated_bills: 2 }, back_sen: 15_000 }))
    expect(ahead.room_sen).toBe(170_000)
    expect(ahead.notes).toEqual(['2 bills are counted at the usual amount.', 'RM 150.00 more if others pay their part.'])
  })

  it('names a yearly bill, a plan that ended and an event, once each', () => {
    const ahead = aheadOf(input({
      commitments: [
        bill('tax', 'Road tax', 90, { due_months: [1] }),
        bill('phone', 'Phone plan', 140, { kind: 'installment', ends: '2026-12' }),
        bill('later', 'Car insurance', 900, { due_months: [2] }),
      ],
      events: [{ name: 'Raya', cost_sen: 200_000 }],
    }))
    expect(ahead.lands).toEqual([
      'Road tax is due: RM 90.00. Once a year, so RM 7.50 a month put aside covers it.',
      'Phone plan has ended: RM 140.00 a month free.',
      'Raya, about RM 2,000.00, is not in the plan.',
    ])
    expect(ahead.room_sen).toBe(170_000)
  })

  it('asks for pay rather than guessing', () => {
    expect(aheadOf(input({ spending: null }))).toMatchObject({ room_sen: null, limit_sen: null, limits: [], room: 'Add your pay to see what January can hold.' })
  })

  it('gives no shop limit when bills and savings take more than the pay', () => {
    const ahead = aheadOf(input({ spending: { income_sen: 300_000, bills_sen: 250_000, savings_sen: 80_000, estimated_bills: 0 } }))
    expect(ahead.limits).toEqual([])
    expect(ahead.room).toBe('Bills and savings come to RM 300.00 more than your money. Spending less at the shops cannot fix this alone.')
  })
})

describe('the limits', () => {
  it('holds everyday spending to the smaller of the room and the plan', () => {
    expect(aheadOf(input()).limit_sen).toBe(110_000)
    expect(aheadOf(input({ everyday: [{ category: 'food', amount_sen: 900_000 }] })).limit_sen).toBe(170_000)
    expect(aheadOf(input({ everyday: [] })).limit_sen).toBe(170_000)
  })

  it('holds one kind to its usual, the furthest above, never “other”', () => {
    const ahead = aheadOf(input())
    expect(ahead.kind).toEqual({ category: 'food', limit_sen: 72_000, from: 'usual' })
    expect(ahead.limits).toEqual([
      'Keep everyday spending within RM 1,100.00, your plan.',
      'Keep food within RM 720.00, your usual. December was RM 940.00.',
      'Your plan gives food RM 600.00, less than that.',
    ])
  })

  it('follows Claude’s pick only when that kind is above usual', () => {
    expect(aheadOf(input({ top_ref: 'category:shopping' })).kind!.category).toBe('shopping')
    expect(aheadOf(input({ top_ref: 'category:transport' })).kind!.category).toBe('food')
    expect(aheadOf(input({ top_ref: 'fees' })).kind!.category).toBe('food')
  })

  it('lets a goal win, and drops a limit as large as the whole', () => {
    expect(aheadOf(input({ goal: { category: 'shopping', limit_sen: 20_000 } })).kind).toEqual({ category: 'shopping', limit_sen: 20_000, from: 'goal' })
    expect(aheadOf(input({ goal: { category: 'food', limit_sen: 110_000 } })).kind).toBeNull()
    expect(aheadOf(input({ before: null })).kind).toBeNull()
  })
})

const at = (more: Partial<RunningInput> = {}): RunningInput => ({ today: '2027-01-13', spent_sen: 60_000, through: '2027-01-12', synced: true, bank: null, next_over: null, short: null, past: null, ...more })
const running = (more: Partial<RunningInput> = {}) => runningOf('2027-01', 120_000, at(more))

describe('a running month', () => {
  it('says how much of the limit is used, and what is left by the week, rounded down', () => {
    expect(running()).toMatchObject({
      used: 'RM 600.00 of your RM 1,200.00 limit used, counted to 12 January.',
      weekly: 'RM 600.00 of your limit left and 19 days to go, about RM 220.00 a week.',
      limit: null,
      warnings: [],
    })
  })

  it('warns at nine tenths with a week or more left, and once over', () => {
    expect(running({ spent_sen: 106_800 }).limit).toBeNull()
    expect(running({ spent_sen: 108_000 }).limit).toEqual({ text: 'Nearly at your limit with 19 days to go.', tone: 'amber' })
    expect(running({ spent_sen: 108_000, through: '2027-01-24', today: '2027-01-24' }).limit).not.toBeNull()
    expect(running({ spent_sen: 108_000, through: '2027-01-25', today: '2027-01-25' }).limit).toBeNull()
    expect(running({ spent_sen: 125_000, through: '2027-01-30', today: '2027-01-30' }).limit).toEqual({ text: 'RM 50.00 past your limit, as of 30 January.', tone: 'red' })
  })

  it('counts to the last day on record, and says nothing of what is left once the sync is five days old', () => {
    expect(running({ today: '2027-01-16' })).toMatchObject({ stale: false })
    expect(running({ today: '2027-01-16' }).weekly).not.toBeNull()
    expect(running({ today: '2027-01-17' })).toMatchObject({ stale: true, weekly: null })
    expect(running({ today: '2027-01-17', spent_sen: 125_000 }).limit).not.toBeNull()
  })

  it('gives no weekly amount from a hand-made export, and never shows nothing counted as zero', () => {
    expect(running({ synced: false })).toMatchObject({ weekly: null, stale: false })
    expect(running({ spent_sen: null, through: null })).toMatchObject({ used: 'No purchases counted yet.', weekly: null, limit: null })
  })

  it('shows two warnings at most, the nearest first, and a kind past its usual only as a fact', () => {
    const found = running({
      spent_sen: 125_000,
      next_over: { month: '2027-02', over_sen: 44_000 },
      short: { month: '2027-03', short_sen: 40_000 },
      bank: { left_sen: -20_000, spending_left_sen: 30_000, missing: true },
      past: { category: 'food', now_sen: 72_000, usual_sen: 60_000, months: 8 },
    })
    expect(found.warnings.map((w) => w.text)).toEqual(['February is RM 440.00 over your pay before it starts.', 'RM 50.00 past your limit, as of 12 January.'])
    expect(found.fact).toBe('Food is RM 720.00 so far, past your usual whole month of RM 600.00 (8 months).')
  })

  it('says the card bill leaves the bank short only while spending money is fine', () => {
    expect(running({ bank: { left_sen: -20_000, spending_left_sen: 30_000, missing: true } }).warnings[0]!.text).toMatch(/^The card bill and bills leave your bank at least RM 200\.00 short\./)
    expect(running({ bank: { left_sen: -20_000, spending_left_sen: -1, missing: false } }).warnings).toEqual([])
  })
})
