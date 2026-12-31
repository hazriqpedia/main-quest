import { describe, expect, it } from 'vitest'
import { datedCosts, goalFit, planAhead, planYear, type DatedCost } from './fit.ts'
import { goalNumbers } from './progress.ts'

// All invented. The goal's year is 2032, planned on 20 December 2031 with that month's transfer already in.
const TODAY = '2031-12-20'
const saving = (target: number, held: number, extra: object = {}) => ({
  id: 'g', year: 2032, title: 'Fill it', area: 'money' as const, done: false,
  link: { kind: 'account' as const, account: 'fund', target: target / 100 },
  progress: { percent: Math.min(Math.floor((held / target) * 100), 100), held, target, unit: 'RM' as const },
  ...extra,
})
/** Every month from December 2031 to December 2032, with what the plan leaves in each. */
const plan = (left = 5_000, changed: Record<string, number> = {}) =>
  planAhead(['2031-12', ...Array.from({ length: 12 }, (_, i) => `2032-${String(i + 1).padStart(2, '0')}`)].map((month) => ({ month, left_sen: changed[month] ?? left })), true)

function fit(target: number, held: number, monthly: number, { ahead = plan(), today = TODAY, checked = '2031-12-18' as string | null, waiting = false, extra = {}, costs = [] as DatedCost[], floor_sen = 0, set_cost = false } = {}) {
  const goal = saving(target, held, extra)
  const numbers = goalNumbers(goal, { today, plan: monthly ? [{ account_id: 'fund', amount_rm: monthly / 100 }] : [], hajj: null, waiting })
  return goalFit(goal, numbers, { today, ahead, checked, waiting, costs, floor_sen, set_cost })
}

describe('what the plan does for a goal', () => {
  it('says where the plan ends the year and how many transfers are spare', () => {
    // 12 transfers of RM 370 on top of RM 1,100.
    expect(fit(300_000, 110_000, 37_000)).toMatchObject({ payments: 12, year_end_at_plan_sen: 554_000, spare_transfers: 6, word: 'early', silent: null })
    expect(fit(420_000, 110_000, 37_000)).toMatchObject({ spare_transfers: 3, word: 'reaches', suggested: null })
  })

  it('calls landing in the last month tight', () => {
    expect(fit(550_000, 110_000, 37_000)).toMatchObject({ spare_transfers: 0, word: 'tight' })
  })

  it('says how many transfers are lacking, and one lower target that leaves one to spare', () => {
    expect(fit(900_000, 110_000, 37_000)).toMatchObject({ word: 'does_not_reach', spare_transfers: -10, suggested: { target_sen: 500_000, direction: 'lower' } })
  })

  it('takes a short month from a goal only as far as its own transfer', () => {
    const short = plan(0, { '2032-02': -90_000, '2032-07': -8_000 })
    // February costs the whole RM 370, July RM 80.
    expect(fit(300_000, 110_000, 37_000, { ahead: short })).toMatchObject({ if_it_took_the_shortfall_sen: 509_000, word: 'early' })
    // One goal survives it and another, with less to spare, does not.
    expect(fit(520_000, 110_000, 37_000, { ahead: short })).toMatchObject({ year_end_at_plan_sen: 554_000, word: 'tight' })
  })

  it('looks past the first half of the year', () => {
    expect(fit(540_000, 110_000, 37_000, { ahead: plan(0, { '2032-11': -30_000 }) })!.if_it_took_the_shortfall_sen).toBe(524_000)
  })

  it('offers more only when no month of the year is short', () => {
    expect(fit(300_000, 110_000, 37_000)!.suggested).toEqual({ target_sen: 500_000, direction: 'raise' })
    expect(fit(300_000, 110_000, 37_000, { ahead: plan(0, { '2032-03': -100 }) })!.suggested).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { ahead: null })!.suggested).toBeNull()
  })

  it('is not troubled by a yearly bill that earlier months cover', () => {
    const covered = plan(20_000, { '2032-10': -90_000 })
    expect(fit(300_000, 110_000, 37_000, { ahead: covered })).toMatchObject({ if_it_took_the_shortfall_sen: 554_000, suggested: { direction: 'raise' } })
    // The same bill in February has only January before it.
    expect(fit(300_000, 110_000, 37_000, { ahead: plan(20_000, { '2032-02': -30_000 }) })!.if_it_took_the_shortfall_sen).toBe(544_000)
  })

  it('offers no more while a dated cost is not saved for', () => {
    const trip = [{ name: 'Invented trip', month: '2032-08', to_find_sen: 70_000 }]
    expect(fit(300_000, 110_000, 37_000, { costs: trip })!.suggested).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { costs: trip, ahead: plan(6_000) })!.suggested).toMatchObject({ direction: 'raise' })
  })

  it('never eases emergency money below what the user wants to keep', () => {
    expect(fit(900_000, 110_000, 37_000, { floor_sen: 600_000 })!.suggested).toBeNull()
  })

  it('suggests no other target for a Hajj saving, but still says whether the plan reaches it', () => {
    expect(fit(900_000, 110_000, 37_000, { set_cost: true })).toMatchObject({ word: 'does_not_reach', suggested: null })
    expect(fit(300_000, 110_000, 37_000, { set_cost: true })).toMatchObject({ word: 'early', suggested: null })
  })

  it('is not held back by a date with no amount', () => {
    expect(fit(300_000, 110_000, 37_000, { costs: [{ name: 'Invented birthday', month: '2032-05', to_find_sen: null }] })!.suggested).toMatchObject({ direction: 'raise' })
  })

  it('never suggests a target already held, or one a step away', () => {
    expect(fit(550_000, 110_000, 37_000)!.suggested).toBeNull()
    expect(fit(900_000, 110_000, 500)!.suggested).toBeNull()
  })

  it('counts this month only while its transfer is still to come', () => {
    expect(fit(300_000, 110_000, 37_000, { waiting: true })!.payments).toBe(13)
    const dec = plan(5_000, { '2031-12': -20_000 })
    expect(fit(300_000, 110_000, 37_000, { ahead: dec })!.if_it_took_the_shortfall_sen).toBe(554_000)
    expect(fit(300_000, 110_000, 37_000, { ahead: dec, waiting: true })!.if_it_took_the_shortfall_sen).toBe(571_000)
  })

  it('has no word for an old balance or without a transfer, but keeps the sums', () => {
    expect(fit(300_000, 110_000, 37_000, { checked: '2031-11-01' })).toMatchObject({ word: null, silent: 'old_balance', plan_word: 'early', suggested: null, year_end_at_plan_sen: 554_000 })
    expect(fit(300_000, 110_000, 37_000, { checked: null })!.silent).toBe('old_balance')
    expect(fit(300_000, 110_000, 0)).toMatchObject({ word: null, silent: 'no_transfer', spare_transfers: null, year_end_at_plan_sen: 110_000 })
  })

  it('keeps the word when the pay is not known, without a shortfall', () => {
    expect(fit(550_000, 110_000, 37_000, { ahead: null })).toMatchObject({ word: 'tight', if_it_took_the_shortfall_sen: null })
  })

  it('leaves gold, Hajj, goals without a figure, finished ones and past years alone', () => {
    expect(fit(300_000, 110_000, 37_000, { extra: { progress: { percent: 3, held: 30, target: 900, unit: 'g' } } })).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { extra: { link: { kind: 'hajj' } } })).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { extra: { link: undefined, progress: null } })).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { extra: { let_go: true } })).toBeNull()
    expect(fit(300_000, 110_000, 37_000, { extra: { year: 2030 } })).toBeNull()
  })
})

describe('the plan over a year', () => {
  it('names the months nothing covers, and those that only need money kept aside', () => {
    expect(planYear(2032, plan(5_000, { '2031-12': -999, '2032-01': -20_000, '2032-06': -12_000 }))).toEqual({
      year: 2032, from: '2032-01', through: '2032-12', short: [{ month: '2032-01', short_sen: 20_000 }], short_total_sen: 20_000, keep_aside_for: ['2032-06'], left_over_sen: 18_000, dated_costs: [],
    })
    expect(planYear(2032, plan(5_000, { '2032-01': -80_000 }))!.left_over_sen).toBe(-25_000)
  })

  it('lists dated costs still to save for, and brings yearly ones round', () => {
    const events = [
      { name: 'Trip', date: '2032-08-09', estimated_cost_rm: 900, saved_rm: 200 },
      { name: 'Festival', date: '2031-03-20', yearly: true, estimated_cost_rm: 310, saved_rm: 310 },
      { name: 'Wedding', date: '2032-05-02' },
      { name: 'Paid', date: '2032-05-02', estimated_cost_rm: 50, saved_rm: 60 },
      { name: 'Once', date: '2031-05-02', estimated_cost_rm: 50 },
    ]
    expect(datedCosts(events, 2032, TODAY)).toEqual([
      { name: 'Festival', month: '2032-03', to_find_sen: 31_000 },
      { name: 'Wedding', month: '2032-05', to_find_sen: null },
      { name: 'Trip', month: '2032-08', to_find_sen: 70_000 },
    ])
  })

  it('is not known without pay or everyday spending', () => {
    expect(planAhead([{ month: '2032-01', left_sen: null }], true)).toBeNull()
    expect(planAhead([{ month: '2032-01', left_sen: 100 }], false)).toBeNull()
    expect(planYear(2032, null)).toBeNull()
  })
})
