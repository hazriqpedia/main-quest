import { describe, expect, it } from 'vitest'
import { everydayOf } from './everyday.ts'
import { planBasis } from './plan-facts.ts'
import { forecastTo, planFor, uncovered, type LastStatement } from './plan.ts'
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
    expect(plan.totals).toEqual({ pay_sen: 500000, commitments_sen: 184000, payments_sen: 164000, loans_sen: 20000, loans_once_sen: 0, spending_sen: 267000, savings_sen: 100000, back_sen: 0, left_sen: 216000, everyday_sen: 83000, balance_sen: 133000 })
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

describe('getting to the office', () => {
  // Invented prices, three office days a week: 13 days in an average month.
  const commute = {
    days_per_week: 3,
    options: [
      { id: 'train', name: 'Train', per_day_rm: 9.4 },
      { id: 'season', name: 'Season parking', monthly_rm: 150, per_day_rm: 18, card_id: 'blue' },
      { id: 'daily', name: 'Daily parking', per_day_rm: 30 },
    ],
  }

  it('prices each way for a month, and marks the cheapest', () => {
    const plan = planFor(setup({ commute }), MONTH)
    expect(plan.commute).toMatchObject({ days_per_week: 3, days_per_month: 13, chosen: null, cheapest: 'train' })
    expect(plan.commute!.options.map((o) => [o.id, o.monthly_sen, o.more_than_cheapest_sen])).toEqual([
      ['train', 12220, 0],
      ['season', 38400, 26180],
      ['daily', 39000, 26780],
    ])
  })

  it('shows each way at one to five office days a week', () => {
    const season = planFor(setup({ commute }), MONTH).commute!.options[1]!
    expect(season.by_days).toEqual([22800, 30600, 38400, 46200, 54000])
    // Season parking's fixed part pays off once the days add up: daily parking is 39,000 at three.
    const priced = planFor(setup({ commute: { ...commute, options: commute.options.slice(1) } }), MONTH).commute!
    expect(priced.cheapest_by_days).toEqual(['daily', 'daily', 'season', 'season', 'season'])
  })

  it('counts nothing until one is chosen', () => {
    expect(planFor(setup({ commute }), MONTH).totals.balance_sen).toBe(133000)
    expect(planFor(setup(), MONTH).commute).toBeNull()
  })

  it('counts the chosen way on its card and in what is left', () => {
    const plan = planFor(setup({ commute: { ...commute, chosen: 'season' } }), MONTH)
    expect(plan.cards.blue).toMatchObject({ everyday_sen: 118400, estimate_sen: 148400 })
    expect(plan.totals.balance_sen).toBe(94600)
    expect(plan.forecast[0]!.left_sen).toBe(planFor(setup({ commute }), MONTH).forecast[0]!.left_sen! - 38400)
    expect(plan.split!.lines.find((l) => l.key === 'commute')).toEqual({ key: 'commute', label: 'Season parking', sen: 38400, share: 'need', set: false })
  })

  describe('with its monthly part as a bill', () => {
    const bill = { id: 'pass', name: 'Season parking', kind: 'bill', utility: false, amount_rm: 150, card_id: 'blue', started: MONTH, active: true, variable: false }
    const linked = (change: object = {}, options: object = {}) =>
      setup({
        commute: { ...commute, chosen: 'season', options: commute.options.map((o) => (o.id === 'season' ? { ...o, bill_id: 'pass', ...options } : o)) },
        commitments: [...base.commitments, { ...bill, ...change }],
      })
    const estimate = planFor(setup({ commute: { ...commute, chosen: 'season' } }), MONTH)

    it('counts it once: the same is left, and only what each office day costs stays in everyday', () => {
      const plan = planFor(linked(), MONTH)
      expect(plan.totals.balance_sen).toBe(estimate.totals.balance_sen)
      expect(plan.totals.everyday_sen).toBe(estimate.totals.everyday_sen - 15000)
      expect(plan.cards.blue!.estimate_sen).toBe(estimate.cards.blue!.estimate_sen)
      expect(plan.forecast.map((m) => m.left_sen)).toEqual(estimate.forecast.map((m) => m.left_sen))
      // Still the whole price where ways are compared.
      expect(plan.commute!.options[1]!.monthly_sen).toBe(38400)
    })

    it('has no everyday line when the bill is all of it', () => {
      expect(everydayOf(linked({}, { per_day_rm: 0 }), MONTH).map((e) => e.id)).toEqual(['food', 'water'])
    })

    it('goes back to the estimate while the bill is paused, not started, or gone', () => {
      const line = (s: Setup, month = MONTH) => everydayOf(s, month).find((e) => e.id === 'commute')!.amount_rm
      expect(line(linked())).toBe(234)
      expect(line(linked({ active: false }))).toBe(384)
      expect(line(linked(), '2026-10')).toBe(384)
      expect(line(linked({}, { bill_id: 'nothing' }))).toBe(384)
    })
  })

  it('refuses a chosen way that is not listed', () => {
    expect(() => setup({ commute: { ...commute, chosen: 'bike' } })).toThrow()
    expect(() => setup({ commute: { ...commute, options: [{ id: 'x', name: 'X', per_day_rm: 1, card_id: 'green' }] } })).toThrow()
  })
})

describe('needs, wants and savings in the plan', () => {
  it('splits the plan by what each line is, beside the target', () => {
    const split = planFor(setup(), MONTH).split!
    // Needs: rent, power, sofa, road tax spread, water. Wants: music and food.
    expect(split.parts).toEqual([
      { share: 'need', sen: 185000, pct: 37, target_pct: 50 },
      { share: 'want', sen: 82000, pct: 16, target_pct: 30 },
      { share: 'savings', sen: 100000, pct: 20, target_pct: 20 },
    ])
    expect(split.left_sen).toBe(133000)
    expect(split.lines[0]).toEqual({ key: 'payment:rent', label: 'Rent', sen: 150000, share: 'need', set: false })
    expect(planFor(setup({ pay: [] }), MONTH).split).toBeNull()
  })

  it('follows what the user says a line is', () => {
    const changed = setup({
      commitments: base.commitments.map((c) => (c.id === 'music' ? { ...c, share: 'need' } : c)),
      everyday: base.everyday.map((e) => (e.id === 'food' ? { ...e, share: 'need' } : e)),
    })
    const split = planFor(changed, MONTH).split!
    expect(split.parts[0]).toMatchObject({ share: 'need', sen: 267000 })
    expect(split.parts[1]).toMatchObject({ share: 'want', sen: 0 })
    expect(split.lines.find((l) => l.key === 'everyday:food')).toMatchObject({ share: 'need', set: true })
  })

  it('says when wants run well over their share', () => {
    const more = setup({ everyday: base.everyday.map((e) => (e.id === 'food' ? { ...e, amount_rm: 1800 } : e)) })
    expect(planFor(more, MONTH).checks[0]).toEqual({ code: 'wants_over', message: 'Wants are 36% of take-home, above your 30%.' })
    expect(codes(setup())).not.toContain('wants_over')
  })
})

describe('paid for someone else', () => {
  // The sofa is bought for a relative, who usually gives back 150 of its 200.
  const forRelative = setup({ commitments: base.commitments.map((c) => (c.id === 'sofa' ? { ...c, for_someone: { who: 'Cousin', back_rm: 150 } } : c)) })
  const plan = planFor(forRelative, MONTH)

  it('counts only your part in what is left and in the split', () => {
    expect(plan.totals).toMatchObject({ back_sen: 15000, left_sen: 231000, balance_sen: 148000 })
    expect(plan.split!.lines.find((l) => l.key === 'payment:sofa')!.sen).toBe(5000)
    expect(plan.forecast[0]!.left_sen).toBe(planFor(setup(), MONTH).forecast[0]!.left_sen! + 15000)
  })

  it('keeps the full amount on the card, because the lender is owed all of it', () => {
    expect(plan.cards.blue!.estimate_sen).toBe(planFor(setup(), MONTH).cards.blue!.estimate_sen)
    expect(plan.commitments.sofa).toMatchObject({ monthly_sen: 20000, back_sen: 15000 })
  })

  it('never counts more coming back than is paid', () => {
    const generous = setup({ commitments: base.commitments.map((c) => (c.id === 'sofa' ? { ...c, for_someone: { who: 'Cousin', back_rm: 500 } } : c)) })
    expect(planFor(generous, MONTH).commitments.sofa!.back_sen).toBe(20000)
  })
})

describe('a purchase paid on a later bill', () => {
  const beans = { id: 'beans', name: 'Beans', kind: 'installment', amount_rm: 33, card_id: 'blue', started: '2027-01', ends: '2027-01', variable: false, active: true }
  const plain = planFor(setup(), MONTH)
  const plan = planFor(setup({ commitments: [...base.commitments, beans] }), MONTH)

  it('changes only the month it is due', () => {
    expect(plan.totals).toEqual(plain.totals)
    expect(plan.cards.blue!.estimate_sen).toBe(plain.cards.blue!.estimate_sen)
    expect(plan.forecast.map((m, i) => plain.forecast[i]!.left_sen! - m.left_sen!)).toEqual([0, 0, 3300, 0, 0, 0])
    expect(plan.forecast[2]!.due).toContain('Beans')
  })

  it('is never called money freed', () => {
    expect(plan.ahead).toEqual(plain.ahead)
    expect(plan.forecast.map((m) => [m.finished, m.freed_sen])).toEqual(plain.forecast.map((m) => [m.finished, m.freed_sen]))
  })
})

describe('months nothing covers, to December', () => {
  it('leaves a yearly bill alone when earlier months cover it, and names it when they do not', () => {
    expect(uncovered([{ month: 'a', left_sen: 500 }, { month: 'b', left_sen: -700 }, { month: 'c', left_sen: 100 }, { month: 'd', left_sen: -100 }]).map((m) => m.short_sen)).toEqual([0, 200, 0, 0])
    // Enough is left in a usual month, so road tax is no trouble.
    expect(planFor(setup(), MONTH).short).toEqual({ through: '2027-12', months: [], total_sen: 0 })
    const big = setup({ commitments: [...base.commitments, { id: 'roof', name: 'Roof', kind: 'bill', variable: false, active: true, amount_rm: 9000, due_months: [2] }] })
    const { short } = planFor(big, MONTH)
    expect(short!.months.map((m) => m.month)).toEqual(['2027-02'])
  })

  it('looks past the six months on the page, to the December they end in', () => {
    const late = setup({ commitments: [...base.commitments, { id: 'trip', name: 'Trip', kind: 'bill', variable: false, active: true, amount_rm: 40000, due_months: [11] }] })
    expect(planFor(late, '2026-12').short!.months.map((m) => m.month)).toEqual(['2027-11'])
    expect(forecastTo(late, '2026-12', '2027-12')).toHaveLength(13)
  })

  it('does not say to save more while a month is short, and knows nothing without everyday spending', () => {
    const tight = setup({ savings_plan: [{ name: 'Rainy day', amount_rm: 900 }], commitments: [...base.commitments, { id: 'roof', name: 'Roof', kind: 'bill', variable: false, active: true, amount_rm: 9000, due_months: [2] }] })
    expect(codes(tight)).not.toContain('savings')
    expect(planFor(setup({ everyday: [] }), MONTH).short).toBeNull()
  })
})

describe('saving more', () => {
  it('is not suggested while the months ahead are unknown', () => {
    expect(codes(setup({ savings_plan: [], everyday: [] }))).not.toContain('savings')
    expect(codes(setup({ savings_plan: [] }))).toContain('savings')
  })
})

describe('what lands in a month', () => {
  it('is everything not paid monthly, at its full amount', () => {
    const plan = planFor(setup(), MONTH)
    expect(plan.forecast.find((m) => m.month === '2027-01')!.lands).toEqual([{ name: 'Road tax', sen: 24000 }])
    expect(plan.commitments.tax!.yearly_sen).toBe(24000)
    expect(plan.commitments.music!.yearly_sen).toBe(24000)
  })
})

describe('what earlier months leave', () => {
  it('is carried forward after each month', () => {
    expect(uncovered([{ month: 'a', left_sen: 500 }, { month: 'b', left_sen: -200 }, { month: 'c', left_sen: -400 }]).map((m) => m.kept_sen)).toEqual([500, 300, 0])
  })
})
