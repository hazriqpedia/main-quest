import { describe, expect, it } from 'vitest'
import { loansOf } from './loans.ts'
import { setupSchema, type Setup } from './schemas.ts'

// All invented.
const loan = (id: string, name: string, amount_rm: number, more: object = {}) => ({ id, name, kind: 'installment', amount_rm, active: true, variable: false, ...more })
const base = {
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 4000 }],
  savings_plan: [],
  cards: [{ id: 'blue', name: 'Blue card' }],
  commitments: [
    { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 900, active: true, variable: false },
    loan('lamp', 'Lamp', 37.5, { lender: 'PayLater', ends: '2026-12', card_id: 'blue' }),
    loan('desk', 'Desk', 62.5, { lender: ' paylater ', ends: '2027-03', card_id: 'blue' }),
    loan('bike', 'Bike', 210, { ends: '2027-06' }),
    loan('old', 'Old phone', 45, { ends: '2026-08' }),
    loan('rest', 'Resting plan', 80, { ends: '2027-01', active: false }),
  ],
}
const setup = (more: Partial<Record<keyof typeof base, unknown>> = {}): Setup => setupSchema.parse({ ...base, ...more })
const MONTH = '2026-11'

describe('loans worked out from the payment lines', () => {
  const loans = loansOf(setup(), MONTH)

  it('adds up what is paid each month and what is still owed, leaving out paused and finished ones', () => {
    expect(loans.monthly_sen).toBe(31000)
    // Lamp: Nov and Dec. Desk: Nov to Mar. Bike: Nov to Jun.
    expect(loans.owed_sen).toBe(3750 * 2 + 6250 * 5 + 21000 * 8)
    expect(loans.count).toBe(3)
    expect(loans.paused).toBe(1)
    expect(loans.finished).toEqual([{ id: 'old', name: 'Old phone', ends: '2026-08', monthly_sen: 4500, once: false, settled: null }])
  })

  it('joins one lender written two ways, puts loans with no lender last, and keeps a paused one in its list', () => {
    expect(loans.lenders.map((g) => [g.key, g.label, g.loans.map((l) => l.id), g.monthly_sen])).toEqual([
      ['paylater', 'PayLater', ['lamp', 'desk'], 10000],
      ['', '', ['rest', 'bike'], 21000],
    ])
  })

  it('says what share of pay it takes', () => {
    expect(loans.share_pct).toBe(8)
  })

  it('says when it is over, the month after the last payment', () => {
    expect(loans.debt_free).toBe('2027-07')
  })

  it('lists each month a loan makes its last payment, with what is left to pay after', () => {
    expect(loans.schedule).toEqual([
      { month: '2026-12', ends: ['Lamp'], freed_sen: 3750, monthly_after_sen: 27250, once: null, starts: [], added_sen: 0 },
      { month: '2027-03', ends: ['Desk'], freed_sen: 6250, monthly_after_sen: 21000, once: null, starts: [], added_sen: 0 },
      { month: '2027-06', ends: ['Bike'], freed_sen: 21000, monthly_after_sen: 0, once: null, starts: [], added_sen: 0 },
    ])
  })

  it('points at a loan ending soon, so the freed money gets a job', () => {
    expect(loans.checks.map((c) => c.code)).toEqual(['ends'])
  })
})

describe('loans without a last month', () => {
  const open = loansOf(setup({ commitments: [...base.commitments, loan('card', 'Open plan', 55)] }), MONTH)

  it('cannot say when you are free, and says so', () => {
    expect(open.debt_free).toBeNull()
    expect(open.open_ended).toBe(1)
    expect(open.checks.map((c) => c.code)).toContain('no_end')
  })

  it('still counts them in what is paid each month', () => {
    expect(open.monthly_sen).toBe(36500)
  })
})

describe('the share of pay', () => {
  it('is stated without a verdict of its own', () => {
    const big = loansOf(setup({ commitments: [loan('big', 'Big one', 900, { ends: '2028-01' })] }), MONTH)
    expect(big.share_pct).toBe(23)
    expect(big.checks).toEqual([])
  })
})

describe('progress and cost', () => {
  it('works out how far along a plan is from its first and last month', () => {
    const more = loansOf(setup({ commitments: [loan('tv', 'TV', 100, { started: '2026-08', ends: '2027-01', price_rm: 560 })] }), MONTH)
    const [tv] = more.lenders[0]!.loans
    // Aug, Sep and Oct are paid; six payments in all.
    expect(tv!.progress).toEqual({ paid: 3, of: 6, percent: 50 })
    expect(tv!.extra).toEqual({ sen: 4000, pct_of_price: 7.1, per_payment_pct: 1.19 })
  })

  it('says nothing about progress or cost when the months or the price are not given', () => {
    const [bike] = loans().lenders[1]!.loans
    expect(bike!.progress).toBeNull()
    expect(bike!.extra).toBeNull()
  })

  it('does not claim a negative cost when the price is more than the payments', () => {
    const cheap = loansOf(setup({ commitments: [loan('tv', 'TV', 10, { started: '2026-08', ends: '2027-01', price_rm: 560 })] }), MONTH)
    expect(cheap.lenders[0]!.loans[0]!.extra).toBeNull()
  })
})

function loans() {
  return loansOf(setup(), MONTH)
}

describe('nothing owed', () => {
  it('is an empty page, not an error', () => {
    const none = loansOf(setup({ commitments: [] }), MONTH)
    expect(none).toMatchObject({ count: 0, monthly_sen: 0, owed_sen: 0, debt_free: null, lenders: [], schedule: [], checks: [] })
  })
})

describe('a loan taken for someone else', () => {
  it('still counts in full, because it is owed in full, and says who it is for', () => {
    const one = setup({ pay: [{ from: '2026-01', net_rm: 4000 }], commitments: [loan('gift', 'Gift plan', 120, { ends: '2027-02', for_someone: { who: 'Uncle', back_rm: 70 } })] })
    const loans = loansOf(one, MONTH)
    expect(loans.monthly_sen).toBe(12000)
    expect(loans.lenders[0]!.loans[0]!.for_someone).toEqual({ who: 'Uncle', back_sen: 7000 })
  })
})

describe('a purchase paid on the next bill', () => {
  const beans = loan('beans', 'Beans', 33, { lender: 'PayLater', started: '2027-01', ends: '2027-01', card_id: 'blue' })
  const loans = loansOf(setup({ commitments: [...base.commitments, beans] }), MONTH)
  const before = loansOf(setup(), MONTH)

  it('is owed once, and not paid in the months before it is due', () => {
    expect(loans.owed_sen).toBe(before.owed_sen + 3300)
    expect(loans.monthly_sen).toBe(before.monthly_sen)
    expect(loans.count).toBe(4)
    const found = loans.lenders[0]!.loans.find((l) => l.id === 'beans')!
    expect(found).toMatchObject({ status: 'upcoming', starts: '2027-01', once: true, left: { months: 1, sen: 3300 }, progress: null, extra: null })
  })

  it('counts in the month it is due', () => {
    const due = (month: string) => loansOf(setup({ commitments: [beans] }), month)
    expect(due('2026-12').monthly_sen).toBe(0)
    // Paid on one bill, so it is named beside the monthly figure and not part of it.
    expect(due('2027-01')).toMatchObject({ monthly_sen: 0, once_sen: 3300, once_names: ['Beans'], share_pct: 0 })
    expect(due('2027-02')).toMatchObject({ monthly_sen: 0, owed_sen: 0, count: 0, finished: [{ id: 'beans', once: true }] })
  })

  it('never frees money each month, but does move the month you are free', () => {
    expect(loans.schedule.find((s) => s.month === '2027-01')).toEqual({ month: '2027-01', ends: [], freed_sen: 0, monthly_after_sen: 27250, once: { names: ['Beans'], sen: 3300 }, starts: [], added_sen: 0 })
    const only = loansOf(setup({ commitments: [beans] }), MONTH)
    expect(only.debt_free).toBe('2027-02')
    expect(only.checks).toEqual([])
  })
})

describe('a plan that starts later', () => {
  it('is owed from now, and paid each month only from its first payment', () => {
    const chair = loan('chair', 'Chair', 40, { started: '2027-01', ends: '2027-03' })
    const at = (month: string) => loansOf(setup({ commitments: [chair] }), month)
    expect(at(MONTH)).toMatchObject({ monthly_sen: 0, owed_sen: 12000, count: 1, debt_free: '2027-04' })
    expect(at('2027-02')).toMatchObject({ monthly_sen: 4000, owed_sen: 8000 })
  })
})

describe('a plan due in some months only', () => {
  const half = loan('half', 'Half-yearly plan', 120, { started: '2026-06', ends: '2027-12', due_months: [6, 12], price_rm: 450 })
  const [found] = loansOf(setup({ commitments: [half] }), MONTH).lenders[0]!.loans

  it('counts the payments it has, not every month', () => {
    // Dec 2026, Jun 2027 and Dec 2027.
    expect(found!.left).toEqual({ months: 3, sen: 36000 })
    // Jun 2026 is paid, of four.
    expect(found!.progress).toEqual({ paid: 1, of: 4, percent: 25 })
    expect(found!.extra).toEqual({ sen: 3000, pct_of_price: 6.7, per_payment_pct: 1.67 })
  })
})

describe('a plan that starts later, on the way out', () => {
  it('is a line of its own, with what it adds', () => {
    const chair = loan('chair', 'Chair', 40, { started: '2027-01', ends: '2027-03' })
    const one = loansOf(setup({ commitments: [loan('bike', 'Bike', 210, { ends: '2027-06' }), chair] }), MONTH)
    expect(one.schedule[0]).toMatchObject({ month: '2027-01', starts: ['Chair'], added_sen: 4000, ends: [], monthly_after_sen: 25000 })
  })
})

describe('a plan paid off early', () => {
  const paidOff = loan('desk', 'Desk', 62.5, { ends: '2026-11', settled: { on: '2026-11-09', planned_ends: '2027-03', paid_rm: 250 } })
  const loans = loansOf(setup({ commitments: [paidOff, loan('bike', 'Bike', 210, { ends: '2027-06' })] }), MONTH)

  it('is cleared at once, even in the month whose instalment was paid', () => {
    expect(loans).toMatchObject({ count: 1, monthly_sen: 21000, owed_sen: 21000 * 8 })
    expect(loans.finished).toEqual([{ id: 'desk', name: 'Desk', ends: '2026-11', monthly_sen: 6250, once: false, settled: { on: '2026-11-09', planned_ends: '2027-03', paid_sen: 25000 } }])
    expect(loans.schedule.map((s) => s.month)).toEqual(['2027-06'])
  })

  it('is not read as a one-off bill when only its first payment was made', () => {
    const first = loan('desk', 'Desk', 62.5, { started: '2026-11', ends: '2026-11', settled: { on: '2026-11-09', planned_ends: '2027-03' } })
    expect(loansOf(setup({ commitments: [first] }), '2026-12').finished[0]).toMatchObject({ once: false })
  })
})
