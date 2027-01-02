import { describe, expect, it } from 'vitest'
import { scanLoans } from './loan-scan.ts'
import type { Transaction } from './parse.ts'
import type { Commitment, CreditReport } from './schemas.ts'

// All invented.
const plan = (id: string, name: string, amount_rm: number, more: Partial<Commitment> = {}): Commitment => ({
  id, name, amount_rm, kind: 'installment', card_id: 'demo', active: true, variable: false, ...more,
})
const paid = (month: string, ...lines: [date: string, description: string, sen: number][]) => ({
  month, card_id: 'demo', charges: lines.map(([date, description, amount_sen]) => ({ date, description, amount_sen })),
})
const bought = (date: string, merchant: string, amountSen: number, more: Partial<Transaction> = {}): Transaction => ({ date, merchant, amountSen, rawCategory: 'shopping', ...more })
const facility = (kind: 'card' | 'car_loan' | 'other', more = {}) => ({ id: 'f1', lender: 'Sample Finance', kind, secured: false, opened: '2029-01-01', limit_rm: 9000, outstanding_rm: 4130, balance_on: '2031-04-30', instalment_rm: 413, late_months: 0, ...more })
const scan = (input: Partial<Parameters<typeof scanLoans>[0]>) => scanLoans({ month: '2031-05', commitments: [], statements: [], purchases: [], report: null, ...input })
const report = (...facilities: ReturnType<typeof facility>[]) => ({ report_date: '2031-05-02', facilities: facilities as CreditReport['facilities'] })

describe('instalments on a card statement', () => {
  const statements = [paid('2031-04', ['2031-04-18', 'DEMO LAMPS-XY - 3/12 INSTALMENT', 6113]), paid('2031-05', ['2031-05-18', 'DEMO LAMPS-XY - 4/ 12 INSTALMENT', 6113])]

  it('offers one plan with its months worked out from the latest count', () => {
    expect(scan({ statements }).add).toMatchObject([{ name: 'Demo Lamps', amount_sen: 6113, card_id: 'demo', started: '2031-02', ends: '2032-01', sure: true }])
  })

  it('reads a bare count too, but not any pair of numbers', () => {
    expect(scan({ statements: [paid('2031-05', ['2031-05-02', 'DEMO SOFA-Q7 :005/030', 7713], ['2031-05-02', 'KEDAI 24/7 CONTOH', 913], ['2031-05-02', 'KEDAI 24/7', 913])] }).add).toMatchObject([{ started: '2031-01', ends: '2033-06' }])
  })

  it('leaves out finished plans and ones gone from a later statement', () => {
    expect(scan({ statements: [paid('2031-04', ['2031-04-18', 'DEMO LAMPS 12/12 INSTALMENT', 6113])] }).add).toEqual([])
    expect(scan({ statements: [statements[0]!, paid('2031-05')] }).add).toEqual([])
  })

  it('needs a line for each of two equal plans', () => {
    const two = [paid('2031-05', ['2031-05-18', 'DEMO LAMPS 4/12 INSTALMENT', 6113], ['2031-05-18', 'DEMO LAMPS 2/12 INSTALMENT', 6113])]
    expect(scan({ statements: two, commitments: [plan('lamp', 'Lamp', 61.13, { started: '2031-02', ends: '2032-01' })] }).add).toHaveLength(1)
  })

  it('corrects the last month and fills in the first, and is quiet when both agree', () => {
    expect(scan({ statements, commitments: [plan('lamp', 'Lamp', 61.12, { ends: '2031-12' })] })).toMatchObject({ add: [], fix: [{ id: 'lamp', started: '2031-02', ends: '2032-01', why: expect.stringContaining('You have Dec 2031') }] })
    expect(scan({ statements, commitments: [plan('lamp', 'Lamp', 61.13, { ends: '2032-01', started: '2031-02' })] })).toMatchObject({ add: [], fix: [] })
    expect(scan({ statements, commitments: [plan('lamp', 'Lamp', 61.13, { active: false })] })).toMatchObject({ add: [], fix: [] })
  })
})

describe('pay later', () => {
  const statements = [paid('2031-05', ['2031-05-06', 'SPAYLATER REPAYMENT', 9713])]
  const listed = plan('fan', 'Fan', 70, { lender: ' spaylater ' })

  it('offers what the repayment covers beyond the plans listed', () => {
    expect(scan({ statements, commitments: [listed] }).add).toMatchObject([{ amount_sen: 2713, lender: 'SPayLater', card_id: 'demo', ends: null, sure: false }])
  })

  it('says so when it matches, or when a plan seems to have ended', () => {
    expect(scan({ statements, commitments: [{ ...listed, amount_rm: 97.13 }] })).toMatchObject({ add: [], notes: [expect.stringContaining('matches your plans')] })
    expect(scan({ statements, commitments: [{ ...listed, amount_rm: 150 }] })).toMatchObject({ add: [], notes: [expect.stringContaining('ended early')] })
  })

  it('knows a repayment that is just what was bought that day', () => {
    const found = scan({ statements, purchases: [bought('2031-05-06', 'Cup', 3713), bought('2031-05-06', 'Bag', 6000), bought('2031-05-06', 'Tea', 713)] })
    expect(found.add).toEqual([])
    expect(found.notes[0]).toContain('Cup and Bag')
  })
})

describe('the credit report and Belanja', () => {
  it('offers a loan from the report, with the last month worked out, and never a card', () => {
    expect(scan({ report: report(facility('car_loan'), facility('card', { id: 'f2' })) }).add).toMatchObject([{ name: 'Car loan (Sample Finance)', amount_sen: 41300, ends: '2032-02', sure: true }])
  })

  it('knows one already listed, by lender or by about the same amount', () => {
    expect(scan({ report: report(facility('car_loan')), commitments: [plan('van', 'Van', 420)] }).add).toEqual([])
    expect(scan({ report: report(facility('car_loan')), commitments: [plan('van', 'Van (Sample Finance)', 300)] }).add).toEqual([])
  })

  it('offers a loan entry once, whatever source has it first', () => {
    const purchases = [bought('2031-04-03', '(no note)', 41300, { subcategory: 'Van Loan' }), bought('2031-05-03', '(no note)', 41300, { subcategory: 'Van Loan' })]
    expect(scan({ purchases }).add).toMatchObject([{ name: 'Van Loan', sure: false, why: expect.stringContaining('2 months') }])
    expect(scan({ purchases, report: report(facility('car_loan')) }).add).toHaveLength(1)
    expect(scan({ purchases, commitments: [plan('van', 'Van', 413)] }).add).toEqual([])
  })
})

describe('receipts, and a listed amount that differs from the report', () => {
  const receipt = (more = {}) => ({ date: '2031-05-04', merchant: 'Atome', amount_rm: 33.13, what: 'Payment 1', status: 'new' as const, ...more })

  it('offers a pay-later receipt no statement shows, once', () => {
    expect(scan({ receipts: [receipt(), receipt({ date: '2031-04-04' })] }).add).toMatchObject([{ name: 'Atome', lender: 'Atome', amount_sen: 3313, sure: false }])
    expect(scan({ receipts: [receipt()], commitments: [plan('cup', 'Cup', 33.13)] }).add).toEqual([])
    expect(scan({ receipts: [receipt({ merchant: 'Kedai Contoh', what: 'Lunch' })] })).toMatchObject({ add: [], fix: [], notes: [] })
  })

  it('only mentions one that was dismissed or is paid in full', () => {
    for (const more of [{ status: 'dismissed' as const }, { what: 'Postpaid bill' }]) {
      expect(scan({ receipts: [receipt(more)] })).toMatchObject({ add: [], notes: [expect.stringContaining('not offered')] })
    }
  })

  it('mentions a listed amount the report puts lower, and never corrects it', () => {
    const input = { report: report(facility('car_loan')), commitments: [plan('van', 'Van', 420)] }
    expect(scan(input)).toMatchObject({ add: [], fix: [], notes: [expect.stringContaining('Check which one you pay')] })
    expect(scan({ ...input, purchases: [bought('2031-05-03', 'Van', 42000)] }).notes[0]).toContain('nothing to change')
  })
})
