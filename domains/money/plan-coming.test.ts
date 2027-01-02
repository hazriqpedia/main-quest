import { describe, expect, it } from 'vitest'
import { monthsAhead, takesMonths } from './plan-months.ts'
import { howClose, planAgainstReal } from './plan-real.ts'
import { applyChanges, triedCosts, type Change } from './plan-try.ts'
import { atUsualShopping, firstTrouble, planSentence, planTip } from './plan-words.ts'
import { planFor } from './plan.ts'
import { setupSchema, type Setup } from './schemas.ts'

// All invented.
const base = {
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 4000 }],
  savings_plan: [{ name: 'Rainy day', amount_rm: 500 }],
  cards: [],
  commitments: [
    { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 1500 },
    { id: 'sofa', name: 'Sofa', kind: 'installment', amount_rm: 300, ends: '2027-02' },
    { id: 'cover', name: 'Car cover', kind: 'insurance', amount_rm: 1800, due_months: [3] },
  ].map((c) => ({ variable: false, active: true, ...c })),
  everyday: [{ id: 'food', name: 'Food', amount_rm: 900, category: 'food' }],
}
const setup = (changes: object = {}): Setup => setupSchema.parse({ ...base, ...changes })
const MONTH = '2027-01'
const ahead = (s = setup(), events: Parameters<typeof monthsAhead>[2] = []) => monthsAhead(() => s, MONTH, events)
const at = (months: ReturnType<typeof ahead>, month: string) => months.find((m) => m.month === month)!
const full = (food: number, count: number) => Array.from({ length: count }, (_, i) => ({ month: `2026-${String(12 - i).padStart(2, '0')}`, categories: { food } }))

describe('the months ahead', () => {
  it('runs to the December of the sixth month, with what lands and ends in each', () => {
    const months = ahead()
    expect(months.map((m) => m.month)).toEqual(Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`))
    expect(at(months, '2027-02').ends).toEqual([{ name: 'Sofa', sen: 30000 }])
    expect(at(months, '2027-03').lands).toEqual([{ name: 'Car cover', sen: 180000 }])
    // 4000 - 1500 - 300 - 500 - 900.
    expect(at(months, '2027-01').left_sen).toBe(80000)
    expect(at(months, '2027-03').left_sen).toBe(-70000)
  })

  it('carries what earlier months leave, but nothing from this one', () => {
    const months = ahead()
    expect(at(months, '2027-01').kept_sen).toBeNull()
    expect(at(months, '2027-02').kept_sen).toBe(0)
    expect(at(months, '2027-03').kept_sen).toBe(80000)
    expect(at(months, '2027-03').short_sen).toBe(0)
  })

  it('names a dated cost beside its month and never takes it off the figure', () => {
    const months = ahead(setup(), [{ name: 'Trip', date: '2027-04-10', estimated_cost_rm: 2500, saved_rm: 500 }])
    expect(at(months, '2027-04')).toMatchObject({ left_sen: 110000, costs: [{ name: 'Trip', to_find_sen: 200000 }], short_sen: 0 })
    // February leaves 800, March takes 700, April leaves 1100: 1200 against 2000.
    expect(at(months, '2027-04').short_with_costs_sen).toBe(80000)
  })

  it('finds a yearly date again across December', () => {
    const months = monthsAhead(() => setup(), '2027-10', [{ name: 'Festival', date: '2027-02-01', estimated_cost_rm: 400, yearly: true }])
    expect(at(months, '2028-02').costs).toHaveLength(1)
  })

  it('claims nothing about short months without everyday spending', () => {
    expect(ahead(setup({ everyday: [] })).every((m) => m.short_sen === null && m.kept_sen === null)).toBe(true)
  })

  it('piles up what is spare, takes the dates out, and starts after this month', () => {
    // January keeps its own 800; February 800, March is 700 over, April 1,100 once the sofa has ended.
    expect(ahead().slice(0, 4).map((m) => m.spare_sen)).toEqual([80000, 80000, 10000, 120000])
    const trip = ahead(setup(), [{ name: 'Trip', date: '2027-04-10', estimated_cost_rm: 2000 }])
    expect(at(trip, '2027-04')).toMatchObject({ spare_sen: 0, short_with_costs_sen: 80000 })
    expect(at(ahead(setup({ everyday: [] })), '2027-02').spare_sen).toBeNull()
  })

  it('says which months a cost would take', () => {
    expect(takesMonths(ahead(), '2027-04', 100000)).toEqual({ months: ['2027-04'], covered: true })
    expect(takesMonths(ahead(), '2027-04', 120000)).toEqual({ months: ['2027-02', '2027-03', '2027-04'], covered: true })
    expect(takesMonths(ahead(), '2027-04', 900000)).toMatchObject({ covered: false })
    expect(takesMonths(ahead(), '2027-01', 100)).toBeNull()
  })

  it('says nothing of a cost being covered while another claims the same months', () => {
    const two = ahead(setup(), [{ name: 'Trip', date: '2027-02-10', estimated_cost_rm: 300 }, { name: 'Gift', date: '2027-04-10', estimated_cost_rm: 200 }])
    expect(takesMonths(two, '2027-04', 20000)).toBeNull()
    // Too dear even alone is still worth saying.
    expect(takesMonths(two, '2027-04', 900000)).toMatchObject({ covered: false })
    const spent = ahead(setup(), [{ name: 'Trip', date: '2027-02-10', estimated_cost_rm: 5000 }])
    expect(takesMonths(spent, '2027-02', 100)).toBeNull()
  })
})

describe('the plan beside what was really spent', () => {
  it('shows the months but judges nothing under six of them', () => {
    const food = planAgainstReal(setup(), MONTH, full(120000, 5)).kinds.find((k) => k.category === 'food')!
    expect(food).toMatchObject({ planned_sen: 90000, usual_sen: null, off: null, lines: ['food'] })
    expect(food.recent).toHaveLength(3)
  })

  it('marks a kind planned well under or over what is usual', () => {
    expect(planAgainstReal(setup(), MONTH, full(120000, 6)).kinds[0]).toMatchObject({ usual_sen: 120000, off: 'low', past: 6 })
    expect(planAgainstReal(setup(), MONTH, full(40000, 6)).kinds[0]).toMatchObject({ off: 'high', past: 6 })
    expect(planAgainstReal(setup(), MONTH, full(93000, 6)).kinds[0]).toMatchObject({ off: null })
  })

  it('counts the way to the office once', () => {
    const way = setup({ commute: { days_per_week: 3, chosen: 'train', options: [{ id: 'train', name: 'Train', monthly_rm: 50, per_day_rm: 0 }] } })
    expect(planAgainstReal(way, MONTH, []).kinds.find((k) => k.category === 'transport')!.planned_sen).toBe(5000)
  })

  it('compares the last closed month that kept a plan', () => {
    const closed = (month: string, everyday?: { amount_rm: number }[]) => ({ month, everyday, totals: { transaction_count: 3 }, variable_by_category_sen: { food: 95000, other: 5000 } })
    expect(howClose([closed('2026-11', [{ amount_rm: 900 }]), closed('2026-12')])).toEqual({ month: '2026-11', planned_sen: 90000, spent_sen: 100000 })
    expect(howClose([closed('2026-12')])).toBeNull()
  })
})

describe('trying a change', () => {
  const saved = setup()
  const snapshot = JSON.stringify(saved)
  const trial = (changes: Change[], month = MONTH) => planFor(applyChanges(saved, changes, month), month)

  it('adds a payment from its first month, and leaves the saved plan alone', () => {
    const changes: Change[] = [{ kind: 'payment', id: 'try-1', name: 'Gym', amount_rm: 100, from: '2027-02' }]
    expect(trial(changes).forecast.map((m) => m.left_sen).slice(0, 2)).toEqual([80000, 70000])
    expect(JSON.stringify(saved)).toBe(snapshot)
  })

  it('stops a line, changes one, and changes pay', () => {
    expect(trial([{ kind: 'stop', target: 'payment:rent' }]).totals.balance_sen! - planFor(saved, MONTH).totals.balance_sen!).toBe(150000)
    expect(trial([{ kind: 'amount', target: 'everyday:food', amount_rm: 1000 }]).totals.everyday_sen).toBe(100000)
    expect(trial([{ kind: 'pay', from: '2027-01', net_rm: 5000 }]).totals.pay_sen).toBe(500000)
  })

  it('starts a higher saving only once money comes free', () => {
    const change: Change = { kind: 'amount', target: 'saving:Rainy day', amount_rm: 800, from: '2027-03' }
    expect(trial([change], '2027-02').totals.savings_sen).toBe(50000)
    expect(trial([change], '2027-03').totals.savings_sen).toBe(80000)
  })

  it('treats a one-time cost as a dated cost, not a payment', () => {
    const changes: Change[] = [{ kind: 'once', name: 'Trip', amount_rm: 2000, month: '2027-04' }]
    expect(applyChanges(saved, changes, MONTH)).toEqual(saved)
    expect(triedCosts(changes)).toEqual([{ name: 'Trip', date: '2027-04-01', estimated_cost_rm: 2000 }])
  })
})

describe('the sentence and the tip', () => {
  const words = (s = setup(), events: Parameters<typeof monthsAhead>[2] = [], real = planAgainstReal(s, MONTH, [])) => planSentence(planFor(s, MONTH), ahead(s, events), real).text

  it('names the nearer trouble, not a smaller later one no cost is in', () => {
    const roof = setup({ commitments: [...base.commitments, { id: 'roof', name: 'Roof', kind: 'bill', variable: false, active: true, amount_rm: 5000, due_months: [6] }] })
    const months = ahead(roof, [{ name: 'Trip', date: '2027-02-10', estimated_cost_rm: 2500 }])
    expect(firstTrouble(months)).toMatchObject({ month: '2027-02', costs: ['Trip'] })
    expect(planSentence(planFor(roof, MONTH), months, null).text).toContain('With Trip, February')
  })

  it('says the first thing that is wrong', () => {
    expect(words(setup({ pay: [] }))).toBe('Add your pay in Setup to see what is left.')
    expect(words(setup({ everyday: [{ id: 'food', name: 'Food', amount_rm: 2000, category: 'food' }] }))).toContain('more than your take-home')
    const roof = setup({ commitments: [...base.commitments, { id: 'roof', name: 'Roof', kind: 'bill', variable: false, active: true, amount_rm: 5000, due_months: [3] }] })
    expect(words(roof)).toBe('March is RM 4,900.00 short, even if you keep what February leaves.')
    expect(words(setup(), [{ name: 'Trip', date: '2027-04-10', estimated_cost_rm: 2000 }])).toBe('With Trip, April is RM 800.00 short, even if you keep what February leaves.')
    // This month too: it has only what it leaves itself.
    expect(words(setup(), [{ name: 'Trip', date: '2027-01-20', estimated_cost_rm: 900 }])).toBe('With Trip, January is RM 100.00 short.')
    expect(words(setup(), [], planAgainstReal(setup(), MONTH, full(200000, 6)))).toContain('At your usual shopping')
    expect(words()).toBe('Every month to June fits.')
  })

  it('looks past the six months drawn', () => {
    const late = setup({ commitments: [...base.commitments, { id: 'roof', name: 'Roof', kind: 'installment', variable: false, active: true, amount_rm: 15000, started: '2027-11', ends: '2027-11' }] })
    expect(words(late)).toContain('November')
  })

  it('offers one tip, with a try when one line can take the usual', () => {
    const s = setup()
    const real = planAgainstReal(s, MONTH, full(120000, 6))
    expect(atUsualShopping(planFor(s, MONTH), real)).toBe(planFor(s, MONTH).totals.balance_sen! - 30000)
    expect(planTip(s, planFor(s, MONTH), ahead(s), real)!.change).toEqual({ kind: 'amount', target: 'everyday:food', amount_rm: 1200 })
    expect(planTip(s, planFor(s, MONTH), ahead(s), null)!.text).toContain('for yearly bills')
  })
})
