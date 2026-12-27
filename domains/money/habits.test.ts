import { describe, expect, it } from 'vitest'
import type { Categorized } from './categorize.ts'
import { habitsFor, type HabitsInput } from './habits.ts'

const buy = (date: string, merchant: string, rm: number, category: Categorized['category'] = 'food', extra: Partial<Categorized> = {}): Categorized => ({
  date,
  merchant,
  rawCategory: category,
  amountSen: Math.round(rm * 100),
  category,
  unmatched: false,
  ...extra,
})
const habits = (purchases: Categorized[], more: Partial<HabitsInput> = {}) =>
  habitsFor({ month: '2026-10', purchases, statements: [], months: [], known: [], saved_target_pct: 20, ...more })

describe('places', () => {
  it('counts visits and what they came to, most visited first', () => {
    const h = habits([buy('2026-10-03', 'Kedai Kopi Contoh', 18.5), buy('2026-10-09', 'kedai  kopi contoh', 20), buy('2026-10-22', 'Kedai Kopi Contoh', 22), buy('2026-10-05', 'Sample Burger', 32.9)])
    expect(h.shops[0]).toMatchObject({ merchant: 'Kedai Kopi Contoh', visits: 3, total_sen: 6050, average_sen: 2017 })
    expect(h.shops[1]).toMatchObject({ visits: 1 })
  })

  it('leaves out a payment that is really a fixed one, and refunds do not count as visits', () => {
    const h = habits([buy('2026-10-03', 'Demo Electric', 120, 'bills', { commitmentId: 'electric' }), buy('2026-10-04', 'Contoh Mart', -12, 'groceries'), buy('2026-10-05', 'Contoh Mart', 40, 'groceries')])
    expect(h.shops).toHaveLength(1)
    expect(h.shops[0]!.visits).toBe(1)
  })

  it('names places not seen in any earlier month, once there is an earlier month', () => {
    expect(habits([buy('2026-10-03', 'New Place', 10)]).new_shops).toEqual([])
    const h = habits([buy('2026-09-03', 'Old Place', 10), buy('2026-10-03', 'Old Place', 10), buy('2026-10-04', 'New Place', 10)])
    expect(h.new_shops).toEqual(['New Place'])
  })
})

describe('payments you did not plan', () => {
  const monthly = (name: string, amounts: number[]) => ['2026-08', '2026-09', '2026-10'].map((m, i) => buy(`${m}-12`, name, amounts[i]!, 'entertainment'))

  it('finds a shop charged once a month at the same amount, and sizes it for a year', () => {
    const h = habits(monthly('Stream Plus', [29.9, 29.9, 29.9]))
    expect(h.quiet_payments).toEqual([{ merchant: 'Stream Plus', monthly_sen: 2990, months: 3, per_year_sen: 35880 }])
    expect(h.opportunities[0]).toMatchObject({ id: 'quiet:stream plus', per_year_sen: 35880 })
  })

  it('ignores one that is already planned, that changes amount, or that is not monthly', () => {
    expect(habits(monthly('Stream Plus', [29.9, 29.9, 29.9]), { known: ['Stream Plus'] }).quiet_payments).toEqual([])
    expect(habits(monthly('Stream Plus', [29.9, 39.9, 29.9])).quiet_payments).toEqual([])
    expect(habits([...monthly('Kopi', [5, 5, 5]), buy('2026-10-20', 'Kopi', 5)]).quiet_payments).toEqual([])
  })
})

describe('categories over time', () => {
  const past = [buy('2026-07-05', 'A', 100), buy('2026-08-05', 'A', 120), buy('2026-09-05', 'A', 110)]

  const older = [buy('2026-04-05', 'A', 110), buy('2026-05-05', 'A', 100), buy('2026-06-05', 'A', 120)]

  it('judges nothing under six months, but still says when it is the highest on record', () => {
    const h = habits([...past, buy('2026-10-05', 'A', 300)])
    expect(h.categories[0]).toMatchObject({ category: 'food', this_sen: 30000, usual_sen: null, usual_months: 3, above_usual: false, highest_ever: true, lowest_ever: false })
    expect(h.opportunities.find((o) => o.id === 'category:food')).toBeUndefined()
  })

  it('calls a kind above usual only after two months running, and sizes it by the smaller', () => {
    const one = habits([...older, ...past, buy('2026-10-05', 'A', 300)])
    expect(one.categories[0]).toMatchObject({ usual_sen: 11000, usual_months: 6, above_usual: false })
    const two = habits([...older, ...past.slice(0, 2), buy('2026-09-05', 'A', 260), buy('2026-10-05', 'A', 300)])
    expect(two.categories[0]!.above_usual).toBe(true)
    const found = two.opportunities.find((o) => o.id === 'category:food')!
    expect(found.per_year_sen).toBe((26000 - two.categories[0]!.usual_sen!) * 12)
  })

  it('does not compare with a month whose records are not complete', () => {
    const h = habits([...older, ...past, buy('2026-10-05', 'A', 300)], { full: ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08'] })
    expect(h.categories[0]).toMatchObject({ usual_sen: null, usual_months: 5 })
  })

  it('says when it is the lowest, and gives the same month last year', () => {
    const h = habits([buy('2025-10-05', 'A', 200), ...past, buy('2026-10-05', 'A', 50)])
    expect(h.categories[0]).toMatchObject({ lowest_ever: true, same_month_last_year_sen: 20000 })
  })

  it('does not call a month the lowest while it is still running', () => {
    expect(habits([...past, buy('2026-10-05', 'A', 50)], { running: true }).categories[0]!.lowest_ever).toBe(false)
    expect(habits([...past, buy('2026-10-05', 'A', 300)], { running: true }).categories[0]!.highest_ever).toBe(true)
  })

  it('does not call anything a record with fewer than three months to compare', () => {
    expect(habits([buy('2026-09-05', 'A', 10), buy('2026-10-05', 'A', 300)]).categories[0]!.highest_ever).toBe(false)
  })
})

describe('the shape of the month', () => {
  it('counts small purchases, and the biggest and busiest', () => {
    const h = habits([buy('2026-10-03', 'A', 5), buy('2026-10-03', 'B', 12), buy('2026-10-10', 'C', 250, 'shopping')])
    expect(h.small).toEqual({ under_sen: 2000, count: 2, total_sen: 1700 })
    expect(h.biggest).toMatchObject({ merchant: 'C', amount_sen: 25000, date: '2026-10-10' })
    expect(h.busiest_day).toEqual({ date: '2026-10-10', total_sen: 25000, count: 1 })
  })

  it('finds the longest run of days with nothing bought, only up to the last day recorded', () => {
    const h = habits([buy('2026-10-01', 'A', 5), buy('2026-10-02', 'A', 5), buy('2026-10-08', 'A', 5)])
    expect(h.quiet_streak).toEqual({ days: 5, from: '2026-10-03', to: '2026-10-07' })
    expect(habits([buy('2026-10-01', 'A', 5), buy('2026-10-03', 'A', 5)]).quiet_streak).toBeNull()
  })

  it('needs ten purchases before it says anything about weekdays', () => {
    expect(habits([buy('2026-10-03', 'A', 5)]).weekdays).toBeNull()
    const rows = Array.from({ length: 10 }, (_, i) => buy(`2026-10-${String(i + 1).padStart(2, '0')}`, `S${i}`, 10))
    expect(habits(rows).weekdays).toMatchObject({ weekend_pct: 30 }) // the 3rd, 4th and 10th are weekend days
  })

  it('reads late nights and cash only when the export says', () => {
    expect(habits([buy('2026-10-03', 'A', 5)]).late_night).toBeNull()
    expect(habits([buy('2026-10-03', 'A', 5)]).cash_share_pct).toBeNull()
    const h = habits([buy('2026-10-03', 'A', 10, 'food', { time: '23:30', method: 'cash' }), buy('2026-10-04', 'B', 30, 'food', { time: '12:00', method: 'card' })])
    expect(h.late_night).toEqual({ count: 1, of: 2 })
    expect(h.cash_share_pct).toBe(25)
  })

  it('has nothing to say about a month with no purchases', () => {
    const h = habits([])
    expect(h).toMatchObject({ shops: [], categories: [], biggest: null, busiest_day: null, quiet_streak: null, card: null, opportunities: [] })
  })
})

describe('the card statement', () => {
  const lines = [
    { date: '2026-09-02', description: 'GRAB FOOD', amount_rm: 20, kind: 'purchase' as const },
    { date: '2026-09-09', description: 'Grab Food', amount_rm: 30, kind: 'purchase' as const },
    { date: '2026-09-12', description: 'SHOP B', amount_rm: 10, kind: 'purchase' as const },
    { date: '2026-09-15', description: 'INTEREST', amount_rm: 8.5, kind: 'fee' as const },
    { date: '2026-09-20', description: 'REFUND', amount_rm: -15, kind: 'refund' as const },
  ]

  it('sums what was used, the most-used shop, refunds and fees', () => {
    const h = habits([], { statements: [{ month: '2026-10', card: 'c', lines }] })
    expect(h.card).toEqual({
      purchases: 3,
      average_sen: 2000,
      most_used: { description: 'GRAB FOOD', count: 2, total_sen: 5000 },
      smallest: { description: 'SHOP B', sen: 1000 },
      refunds_sen: 1500,
      fees_sen: 850,
    })
    expect(h.fees_last_12_months_sen).toBe(850)
    expect(h.opportunities.find((o) => o.id === 'fees')!.per_year_sen).toBe(850)
  })

  it('adds up fees over the year from earlier statements too', () => {
    const h = habits([], { statements: [{ month: '2026-10', card: 'c', lines }, { month: '2026-04', card: 'c', lines }, { month: '2025-01', card: 'c', lines }] })
    expect(h.fees_last_12_months_sen).toBe(1700) // January 2025 is too old
  })
})

describe('against pay, and against the saving goal', () => {
  const m = (month: string, income: number, spend: number, saved: number | null) => ({ month, income_sen: income, spend_sen: spend, saved_pct: saved })

  it('compares the latest three months with the same three a year ago', () => {
    const months = [
      m('2025-08', 500000, 300000, 20), m('2025-09', 500000, 300000, 20), m('2025-10', 500000, 300000, 20),
      m('2026-08', 550000, 360000, 20), m('2026-09', 550000, 360000, 20), m('2026-10', 550000, 360000, 20),
    ]
    expect(habits([], { months }).spending_vs_pay).toEqual({ spending_change_pct: 20, pay_change_pct: 10 })
  })

  it('says nothing without a full year behind it', () => {
    expect(habits([], { months: [m('2026-10', 550000, 360000, 20)] }).spending_vs_pay).toBeNull()
  })

  it('counts months in a row that met the goal, from this one back', () => {
    const months = [m('2026-07', 1, 1, 10), m('2026-08', 1, 1, 25), m('2026-09', 1, 1, 20), m('2026-10', 1, 1, 21)]
    expect(habits([], { months }).saved_goal_months_in_row).toBe(3)
    expect(habits([], { months: [...months.slice(0, 3), m('2026-10', 1, 1, 5)] }).saved_goal_months_in_row).toBe(0)
  })
})

describe('what is worth most', () => {
  it('lists opportunities biggest a year first, with how each was sized', () => {
    const h = habits([
      buy('2026-08-12', 'Stream Plus', 29.9, 'entertainment'), buy('2026-09-12', 'Stream Plus', 29.9, 'entertainment'), buy('2026-10-12', 'Stream Plus', 29.9, 'entertainment'),
      ...Array.from({ length: 8 }, (_, i) => buy(`2026-10-${String(i + 15).padStart(2, '0')}`, `Kiosk ${i}`, 10)),
    ])
    // Food is new this month: two earlier months are too few to call that unusual.
    expect(h.opportunities.map((o) => o.id)).toEqual(['small', 'quiet:stream plus'])
    expect(h.opportunities.map((o) => o.per_year_sen)).toEqual([96000, 35880])
    expect(h.opportunities.find((o) => o.id === 'small')).toMatchObject({ per_year_sen: 8 * 1000 * 12 })
    expect(h.opportunities.every((o) => o.basis.length > 0)).toBe(true)
  })
})
