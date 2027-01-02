import { describe, expect, it } from 'vitest'
import { checkLoans, latestOf, plansOn, saidOf } from './loan-check.ts'
import { regularPayments, type ReadStatement } from './regular.ts'
import { scanLoans } from './loan-scan.ts'
import type { AdviceFacts } from './insights.ts'
import { loansBasis, loansFacts } from './loans-facts.ts'
import { setupSchema, type Commitment } from './schemas.ts'

// All invented.
const loan = (id: string, name: string, amount_rm: number, more: Partial<Commitment> = {}): Commitment => ({
  id, name, amount_rm, kind: 'installment', card_id: 'demo', active: true, variable: false, ...more,
})
const paid = (month: string, ...lines: [description: string, sen: number][]): ReadStatement => ({
  month, card_id: 'demo', charges: lines.map(([description, amount_sen]) => ({ date: `${month}-08`, description, amount_sen })),
})
const check = (statements: ReadStatement[], commitments: Commitment[], month = '2031-05') => checkLoans({ month, commitments, plans: plansOn(statements), latest: latestOf(statements) })
const lamp = loan('lamp', 'Lamp', 88.1, { started: '2030-11', ends: '2031-10' })

describe('loans against the card statements', () => {
  it('agrees when the count, the months and the amount do', () => {
    const { checks, left } = check([paid('2031-05', ['LAMP HOUSE 7/12', 8810])], [lamp])
    expect(checks).toMatchObject([{ id: 'lamp', verdict: 'agrees', fix: null, count: { paid: 7, of: 12 }, why: 'Your card statement says the same: payment 7 of 12, paid in May 2031.' }])
    expect(left).toEqual([])
    expect(saidOf(checks)).toBe('Against your card statements: 1 agrees.')
  })

  it('never swaps two loans of one amount, whatever the order of the lines', () => {
    const sofa = loan('sofa', 'Sofa', 88.1, { started: '2031-03', ends: '2032-02' })
    const lines: [string, number][] = [['QX STORE 3/12', 8810], ['LAMP HOUSE 7/12', 8810]]
    for (const order of [lines, lines.toReversed()]) {
      expect(check([paid('2031-05', ...order)], [sofa, lamp]).checks.map((c) => [c.id, c.verdict]).sort()).toEqual([['lamp', 'agrees'], ['sofa', 'agrees']])
    }
  })

  it('cannot tell two apart with nothing to go by, and offers neither as new', () => {
    const two = [loan('a', 'First', 88.1), loan('b', 'Second', 88.1)]
    const statements = [paid('2031-05', ['QX STORE 3/12', 8810], ['ZED STORE 7/12', 8810])]
    expect(check(statements, two).checks.map((c) => [c.verdict, c.fix])).toEqual([['cannot_tell', null], ['cannot_tell', null]])
    expect(scanLoans({ month: '2031-05', commitments: two, statements, purchases: [], report: null })).toMatchObject({ add: [], fix: [] })
  })

  it('compares the first month too', () => {
    expect(check([paid('2031-05', ['LAMP HOUSE 7/12', 8810])], [{ ...lamp, started: '2030-09' }]).checks[0]).toMatchObject({ verdict: 'differs', fix: { started: '2030-11', ends: '2031-10', fills: false }, why: expect.stringMatching(/You have Sept? 2030/) })
  })

  it('says when both months are only counted from the day of the charge', () => {
    const early = check([paid('2031-05', ['LAMP HOUSE 7/12', 8810])], [{ ...lamp, started: '2030-10', ends: '2031-09' }]).checks[0]!
    expect([early.verdict, early.why]).toEqual(['differs', expect.stringContaining('counted from the day it was charged')])
  })

  it('treats a missing first month as something to fill in, not a mistake', () => {
    expect(check([paid('2031-05', ['LAMP HOUSE 7/12', 8810])], [loan('lamp', 'Lamp', 88.1, { ends: '2031-10' })]).checks[0]).toMatchObject({ verdict: 'agrees', fix: { started: '2030-11', fills: true } })
  })

  it('takes another amount as a difference, never as a new loan', () => {
    const statements = [paid('2031-05', ['LAMP HOUSE 7/12', 9140])]
    expect(scanLoans({ month: '2031-05', commitments: [lamp], statements, purchases: [], report: null })).toMatchObject({ add: [], fix: [{ id: 'lamp', amount_sen: 9140, why: expect.stringContaining('You have RM 88.10') }] })
  })

  it('does not ask for the last payment to equal the others', () => {
    expect(check([paid('2031-05', ['LAMP HOUSE 60/60', 8865])], [{ ...lamp, started: '2026-06', ends: '2031-05' }]).checks[0]).toMatchObject({ verdict: 'agrees', fix: null })
  })

  it('knows nothing from the amount alone on another card', () => {
    expect(check([paid('2031-05', ['QX STORE 3/12', 8810])], [{ ...lamp, card_id: 'other' }]).checks[0]).toMatchObject({ verdict: 'cannot_tell', fix: null })
  })

  it('says when a loan that is due is gone from the latest statement, and not for pay later or a paid-off one', () => {
    const gone = [paid('2031-04', ['LAMP HOUSE 6/12', 8810]), paid('2031-05', ['CONTOH CAFE', 910])]
    expect(check(gone, [lamp, loan('desk', 'Desk', 41.7, { ends: '2031-09' })]).checks.map((c) => [c.id, c.verdict])).toEqual([['lamp', 'absent'], ['desk', 'absent']])
    expect(check(gone, [loan('fan', 'Fan', 41.7, { lender: 'Demo Later' }), { ...lamp, settled: { on: '2031-04-20', planned_ends: '2031-10' } }]).checks).toEqual([])
    expect(check(gone, [loan('desk', 'Desk', 41.7)], '2031-09').checks).toEqual([])
  })

  it('offers what reads like insurance to be looked at, never as a sure loan', () => {
    const { add } = scanLoans({ month: '2031-05', commitments: [], statements: [paid('2031-05', ['CONTOH TAKAFUL :005/036', 4170])], purchases: [], report: null })
    expect(add).toMatchObject([{ sure: false, why: expect.stringContaining('insurance') }])
  })
})

describe('a plan that has finished', () => {
  it('is not called missing on the next statement, which still has charges of its last month', () => {
    const next: ReadStatement = { month: '2031-06', card_id: 'demo', charges: [{ date: '2031-05-02', description: 'CONTOH CAFE', amount_sen: 910 }, { date: '2031-05-27', description: 'CONTOH CAFE', amount_sen: 910 }] }
    expect(regularPayments('2031-06', [next], [{ ...lamp, ends: '2031-05' }])!.missing).toEqual([])
    expect(regularPayments('2031-06', [next], [lamp])!.missing).toMatchObject([{ id: 'lamp' }])
  })
})

describe('what Claude is told', () => {
  it('has the verdict on each loan, null when nothing was compared, and goes out of date when it changes', () => {
    const setup = setupSchema.parse({ schema_version: 1, cards: [{ id: 'demo', name: 'Demo card' }], commitments: [lamp, loan('fan', 'Fan', 41.7, { ends: '2031-09', lender: 'Demo Later' })] })
    const { checks } = check([paid('2031-05', ['LAMP HOUSE 7/12', 8810])], setup.commitments)
    const facts = loansFacts({ month: '2031-05', setup, worked: { you: null, pay: null, frees_up: [] } as unknown as AdviceFacts, months: [], accounts: [], checks })
    const said = Object.fromEntries(facts.by_lender.flatMap((g) => g.plans.map((p) => [p.name, p.statement])))
    expect(said).toMatchObject({ Lamp: { verdict: 'agrees', card: 'Demo card', paid_in: '2031-05', bank_count: { paid: 7, of: 12 } }, Fan: null })
    expect(loansBasis(setup, '2031-05', checks)).not.toBe(loansBasis(setup, '2031-05'))
  })
})
