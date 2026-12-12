import { describe, expect, it } from 'vitest'
import { bandOf, creditBasis, creditFacts, reportProblems } from './credit.ts'
import { creditFileSchema, creditReportSchema, setupSchema, type CreditReport } from './schemas.ts'

// Every name and figure here is invented.
const facility = (id: string, lender: string, kind: 'card' | 'car_loan' | 'other', limit_rm: number, outstanding_rm: number, instalment_rm = 0) => ({
  id,
  lender,
  kind,
  secured: kind === 'car_loan',
  opened: '2021-03-04',
  limit_rm,
  outstanding_rm,
  balance_on: '2026-09-30',
  instalment_rm,
  late_months: 0,
})

function report(over: Partial<CreditReport> = {}): CreditReport {
  const facilities = [facility('one', 'Northbank Islamic', 'card', 7300, 2190.5), facility('two', 'Southbank', 'card', 11700, 6435), facility('three', 'Eastbank Islamic', 'car_loan', 48000, 23457, 777)]
  return creditReportSchema.parse({
    id: 'r1',
    report_date: '2025-06-15',
    source_sha: 'a'.repeat(64),
    confirmed: true,
    score: 701,
    factors: ['Card use is high.'],
    bankruptcy: false,
    legal_cases: 0,
    special_attention: false,
    arrears_12m: false,
    applications_12m: { total: 1, approved: 1, pending: 0 },
    trade_referee: false,
    outstanding_rm: 32082.5,
    limit_rm: 67000,
    facilities,
    secured_pct: 49,
    unsecured_pct: 45,
    card_use_6m_pct: 31.5,
    local_lenders: 3,
    foreign_lenders: 0,
    earliest_facility: '2012-02-01',
    ...over,
  })
}

const later = report({ id: 'r2', report_date: '2026-07-10', score: 745, outstanding_rm: 21000, facilities: [facility('one', 'Northbank Islamic', 'card', 7300, 1000), facility('two', 'Southbank', 'card', 11700, 3000), facility('three', 'Eastbank Islamic', 'car_loan', 48000, 17000, 777)], limit_rm: 67000 })
const setup = setupSchema.parse({
  schema_version: 1,
  cards: [{ id: 'a', name: 'Northbank card' }, { id: 'b', name: 'Southbank card' }],
  commitments: [{ id: 'c', name: 'Car', kind: 'installment', amount_rm: 777, lender: 'Eastbank', active: true, started: '2024-01', ends: '2028-06' }],
})

describe('bands', () => {
  it('puts a score in the published band', () => {
    expect(bandOf(300)).toBe('Poor')
    expect(bandOf(528)).toBe('Poor')
    expect(bandOf(529)).toBe('Low')
    expect(bandOf(696)).toBe('Fair')
    expect(bandOf(701)).toBe('Good')
    expect(bandOf(743)).toBe('Very good')
    expect(bandOf(744)).toBe('Excellent')
    expect(bandOf(850)).toBe('Excellent')
  })
})

describe('what is kept from a report', () => {
  it('refuses an IC number anywhere in the copied words, with or without dashes', () => {
    // Put together here so no IC-shaped text sits in the file for the guard to find.
    const dashed = ['801212', '14', '5678'].join('-')
    const bare = ['801212', '145678'].join('')
    expect(() => report({ factors: [`Owner ${dashed}`] })).toThrow(/IC number/)
    expect(() => report({ factors: [bare] })).toThrow(/IC number/)
    expect(() => report({ facilities: [facility('x', ['801212', '14', '5678'].join(' '), 'card', 1000, 10)] })).toThrow(/IC number/)
  })

  it('has no place for a name, address or number of a report: unknown fields are refused', () => {
    expect(() => creditReportSchema.parse({ ...report(), name: 'Someone', address: 'Somewhere', report_no: 'X-1' })).toThrow()
  })

  it('refuses two reports on one day or sharing an id', () => {
    expect(creditFileSchema.safeParse({ schema_version: 1, reports: [report(), report({ id: 'r9' })] }).success).toBe(false)
    expect(creditFileSchema.safeParse({ schema_version: 1, reports: [report(), report({ report_date: '2026-01-02' })] }).success).toBe(false)
    expect(creditFileSchema.safeParse({ schema_version: 1, reports: [report(), later] }).success).toBe(true)
  })

  it('says when the facilities do not add up to the totals the report gives', () => {
    expect(reportProblems(report())).toEqual([])
    expect(reportProblems(report({ outstanding_rm: 1 }))).toHaveLength(1)
    expect(reportProblems(report({ limit_rm: 1, outstanding_rm: 2 }))).toHaveLength(2)
  })
})

describe('the credit facts Claude reads', () => {
  const facts = creditFacts({ today: '2026-12-12', reports: [report(), later], setup })
  if (!facts.latest) throw new Error('expected a latest report')

  it('uses the newest confirmed report and the trend across them', () => {
    expect(facts.latest).toMatchObject({ date: '2026-07-10', score: 745, band: 'Excellent' })
    expect(facts.trend.map((t) => t.score)).toEqual([701, 745])
    expect(facts.change).toMatchObject({ since: '2025-06-15', score: 44, outstanding_sen: -1108250, card_use_pts: -24 })
  })

  it('works out card use, what paying down would take, and when a loan clears', () => {
    expect(facts.latest.card_use_pct).toBe(21)
    expect(facts.latest.facilities[1]).toMatchObject({ use_pct: 26 })
    // The comfortable level is 30% of the limit: nothing to pay down on a card under it, the excess over it otherwise.
    expect(facts.latest.cards_to_comfortable.map((c) => c.pay_down_sen)).toEqual([0, 0])
    const heavy = creditFacts({ today: '2026-12-12', reports: [report()], setup })
    expect(heavy.latest?.cards_to_comfortable.map((c) => c.pay_down_sen)).toEqual([50, 292500])
    expect(facts.latest.facilities[2]?.clears).toBe('2028-07')
    expect(facts.latest.facilities[0]?.clears).toBeNull()
  })

  it('knows how old the report is and when another is due', () => {
    expect(facts.age_months).toBe(5)
    expect(facts.new_report_due).toBe(false)
    expect(creditFacts({ today: '2027-06-10', reports: [report(), later], setup }).new_report_due).toBe(true)
  })

  it('leaves out a report the user has not looked over, and names it', () => {
    const open = creditFacts({ today: '2026-12-12', reports: [report(), { ...later, confirmed: false }], setup })
    expect(open.latest?.date).toBe('2025-06-15')
    expect(open.unconfirmed_reports).toEqual(['2026-07-10'])
    expect(creditBasis([report(), { ...later, confirmed: false }])).toBe(creditBasis([report()]))
    expect(creditBasis([report(), later])).not.toBe(creditBasis([report()]))
  })

  it('asks about a facility whose lender is nowhere in the records, but not about one that is', () => {
    expect(facts.against_records?.not_in_records).toEqual([])
    const odd = report({ facilities: [...report().facilities, facility('four', 'Westbank', 'other', 500, 0)], limit_rm: 67500 })
    expect(creditFacts({ today: '2026-12-12', reports: [odd], setup }).against_records?.not_in_records).toEqual([{ lender: 'Westbank', kind: 'other' }])
  })

  it('has nothing to say before a report is confirmed', () => {
    expect(creditFacts({ today: '2026-12-12', reports: [], setup }).latest).toBeNull()
  })
})
