import { describe, expect, it } from 'vitest'
import { amountFor, usualFrom } from './assemble.ts'
import { loansOf } from './loans.ts'
import { planFor } from './plan.ts'
import { setupSchema } from './schemas.ts'

// All invented. One figure for "loans a month", wherever it is shown.
const loan = (id: string, amount_rm: number, more: object = {}) => ({ id, name: id, kind: 'installment', amount_rm, active: true, variable: false, ...more })
const MONTH = '2026-11'
const setup = setupSchema.parse({
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 5000 }],
  savings_plan: [],
  cards: [],
  commitments: [
    loan('running', 120, { ends: '2027-06' }),
    loan('quarterly', 90, { ends: '2027-12', due_months: [2, 5, 8, 11] }),
    loan('once', 33, { started: MONTH, ends: MONTH }),
    loan('cleared', 45, { started: '2026-08', ends: MONTH, settled: { on: '2026-11-09', planned_ends: '2027-03' } }),
    loan('later', 70, { started: '2027-02', ends: '2027-04' }),
    loan('resting', 80, { active: false, ends: '2027-05' }),
    loan('gone', 60, { ends: '2026-09' }),
  ],
})

describe('the loans figure tallies', () => {
  const plan = planFor(setup, MONTH)
  const loans = loansOf(setup, MONTH)

  it('is the same on Planning as on Loans', () => {
    expect(plan.totals.loans_sen).toBe(loans.monthly_sen)
    expect(loans.monthly_sen).toBe(12000 + 3000)
  })

  it('keeps what is paid this month only apart, so the month still adds up', () => {
    expect(plan.totals.loans_once_sen).toBe(3300 + 4500)
    expect(plan.totals.commitments_sen).toBe(plan.totals.payments_sen + plan.totals.loans_sen + plan.totals.loans_once_sen)
  })

  it('names them apart where the month is listed out', () => {
    const line = (label: string) => plan.spread.find((s) => s.label === label)?.sen
    expect([line('Installments'), line('Loan payments, this month only')]).toEqual([loans.monthly_sen, 7800])
  })

  it('moves at once when a payment is changed', () => {
    const changed = { ...setup, commitments: setup.commitments.map((c) => (c.id === 'running' ? { ...c, amount_rm: 150 } : c)) }
    expect(planFor(changed, MONTH).totals.loans_sen).toBe(loansOf(changed, MONTH).monthly_sen)
    expect(planFor(changed, MONTH).totals.loans_sen).toBe(plan.totals.loans_sen + 3000)
  })
})

describe('the other places that add up loans', () => {
  it('still-to-pay on Savings matches Loans', async () => {
    const { isOwed } = await import('./assemble.ts')
    const plan = planFor(setup, MONTH)
    const savings = setup.commitments.filter((c) => c.kind === 'installment' && isOwed(c, MONTH)).reduce((total, c) => total + (plan.commitments[c.id]?.left?.sen ?? 0), 0)
    expect(savings).toBe(loansOf(setup, MONTH).owed_sen)
  })
})

describe('an amount typed for one month', () => {
  const typed = { running: 127, quarterly: 500 }
  const plan = planFor(setup, MONTH, [], typed)
  const loans = loansOf(setup, MONTH, plan)

  it('shows at once on both screens, and names what differs', () => {
    expect([plan.totals.loans_sen, loans.monthly_sen]).toEqual([15700, 15700])
    expect([loans.usual_monthly_sen, loans.differs]).toEqual([15000, [{ id: 'running', name: 'running', sen: 12700, usual_sen: 12000 }]])
    expect(plan.totals.left_sen).toBe(planFor(setup, MONTH).totals.left_sen! - 700)
  })

  it('leaves what is still to pay and every later month at the usual', () => {
    const usual = loansOf(setup, MONTH)
    expect([loans.owed_sen, loans.schedule]).toEqual([usual.owed_sen, usual.schedule])
    expect(plan.forecast[1]).toEqual(planFor(setup, MONTH).forecast[1])
  })
})

describe('a new usual amount from a month on', () => {
  const line = setup.commitments.find((c) => c.id === 'running')!
  const changed = usualFrom(line, MONTH, 150, '2026-11-09')

  it('keeps the old amount for the months before, and no others', () => {
    expect(changed).toMatchObject({ amount_rm: 150, was: [{ amount_rm: 120, until: '2026-10', on: '2026-11-09' }] })
    expect(['2026-09', '2026-10', MONTH, '2027-01'].map((m) => amountFor(changed, m))).toEqual([120, 120, 150, 150])
    expect(usualFrom(changed, MONTH, 160, '2026-11-10').was).toEqual([{ amount_rm: 120, until: '2026-10', on: '2026-11-10' }])
  })

  it('reprices no payment already made', () => {
    const priced = { ...line, started: '2026-09', ends: '2026-12', price_rm: 400 }
    const of = (c: typeof priced) => loansOf({ ...setup, commitments: [c] }, MONTH).lenders[0]!.loans[0]!.extra!.sen
    // Two at 120 and two at 150, over 400.
    expect(of(usualFrom(priced, MONTH, 150, '2026-11-09') as typeof priced)).toBe(14000)
  })

  it('has nothing to remember for a plan that starts this month', () => {
    expect(usualFrom({ ...line, started: MONTH }, MONTH, 150, '2026-11-09')).not.toHaveProperty('was')
  })
})
