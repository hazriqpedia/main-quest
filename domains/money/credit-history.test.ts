import { describe, expect, it } from 'vitest'
import { bandRange, creditHistory, monthsBetween, themeOf } from './credit-history.ts'
import { creditFacts } from './credit.ts'
import { creditReportSchema, type CreditReport } from './schemas.ts'

// Every lender, date and figure here is invented.
const fac = (id: string, lender: string, kind: 'card' | 'car_loan', limit_rm: number, outstanding_rm: number, on: string, opened: string, instalment_rm = 0, late_months = 0) => ({
  id, lender, kind, secured: kind === 'car_loan', opened, limit_rm, outstanding_rm, balance_on: on, instalment_rm, late_months,
})
function report(id: string, date: string, score: number, factors: string[], facilities: ReturnType<typeof fac>[], over: Partial<CreditReport> = {}): CreditReport {
  return creditReportSchema.parse({
    id, report_date: date, source_sha: 'b'.repeat(64), confirmed: true, score, factors, bankruptcy: false, legal_cases: 0, special_attention: false, arrears_12m: false,
    applications_12m: { total: 0, approved: 0, pending: 0 }, trade_referee: false,
    outstanding_rm: facilities.reduce((t, f) => t + f.outstanding_rm, 0), limit_rm: facilities.reduce((t, f) => t + f.limit_rm, 0),
    facilities, secured_pct: 50, unsecured_pct: 30, card_use_6m_pct: 20, local_lenders: 2, foreign_lenders: 0, earliest_facility: '2015-01-01', ...over,
  })
}

// The Westbank card is the second facility in the first two reports and the third in the last, and begins again then.
const a = report('a', '2023-02-10', 701, ['Overall utilization of loans is higher than other users.', 'Too many accounts were applied for recently.', 'The date of the last enquiry is too recent to affect the score.'], [
  fac('f1', 'Northbank', 'card', 6000, 0, '2023-01-31', '2020-01-01'),
  fac('f2', 'Westbank', 'card', 9000, 1350, '2023-01-31', '2018-06-01'),
  fac('f3', 'Eastbank', 'car_loan', 40000, 38000, '2023-01-31', '2022-08-01', 690),
], { applications_12m: { total: 2, approved: 2, pending: 0 } })
const b = report('b', '2024-08-12', 688, ['Use of the credit limit on revolving/charge loans is higher than average.', 'Overall use of loans is higher than other credit users.'], [
  fac('f1', 'Northbank', 'card', 6000, 2100, '2024-07-31', '2020-01-01'),
  fac('f2', 'Westbank', 'card', 9000, 2700, '2024-07-31', '2018-06-01'),
  fac('f3', 'Eastbank', 'car_loan', 40000, 29000, '2024-07-31', '2022-08-01', 690),
])
const c = report('c', '2026-09-14', 731, ['Balance is high relative to the limit on revolving/charge accounts.', 'The number of credit enquiries is high compared with others.'], [
  fac('f1', 'Northbank', 'card', 6000, 1500, '2026-08-31', '2020-01-01'),
  fac('f2', 'Eastbank', 'car_loan', 40000, 19000, '2026-08-31', '2022-08-01', 690),
  fac('f3', 'Westbank', 'card', 9000, 3150, '2026-08-31', '2025-05-20', 300),
])

describe('bands and reasons', () => {
  it('says where a score sits in its band and what the next one asks for', () => {
    expect(bandRange(701)).toMatchObject({ name: 'Good', from: 697, to: 717, next: { name: 'Very good', from: 718 }, points_above_floor: 4, points_to_next: 17 })
    expect(bandRange(800)).toMatchObject({ name: 'Excellent', to: 850, next: null, points_to_next: null })
    expect(bandRange(300)).toMatchObject({ name: 'Poor', from: 300 })
  })

  it('gives a printed reason its theme, however it is worded', () => {
    expect(themeOf('Use of your credit limit on revolving/charge loans is higher than average.')).toBe('card_use')
    expect(themeOf('Proportion of balance to limit on revolving/charge accounts is too high.')).toBe('card_use')
    expect(themeOf('Too many accounts were applied for recently.')).toBe('enquiries')
    expect(themeOf('The number of credit enquiries is high.')).toBe('enquiries')
    expect(themeOf('The date of the last enquiry is too recent to affect your score.')).toBe('last_enquiry')
    expect(themeOf('Overall use of loans is higher than other users.')).toBe('loan_use')
    expect(themeOf('The accounts have been established a short time.')).toBe('account_age')
    expect(themeOf('Something else entirely')).toBe('other')
  })

  it('counts whole months', () => {
    expect(monthsBetween('2023-02-10', '2024-08-12')).toBe(18)
    expect(monthsBetween('2023-02-10', '2024-08-09')).toBe(17)
  })
})

describe('the whole run of reports', () => {
  const h = creditHistory([c, a, b])!

  it('has nothing to follow before a report exists, and no change from one report', () => {
    expect(creditHistory([])).toBeNull()
    expect(creditHistory([a])!.since_first).toBeNull()
    expect(creditHistory([a])!.intervals).toEqual([])
  })

  it('puts the reports in order and says what changed between each pair and since the first', () => {
    expect(h.dates).toEqual(['2023-02-10', '2024-08-12', '2026-09-14'])
    expect(h.intervals.map((i) => [i.from, i.to, i.score])).toEqual([['2023-02-10', '2024-08-12', -13], ['2024-08-12', '2026-09-14', 43]])
    expect(h.intervals[0]).toMatchObject({ months: 18, card_use_pts: 23, applications_12m: 0, loans_paid_sen: 900000 })
    expect(h.since_first).toMatchObject({ from: '2023-02-10', score: 30, card_use_pts: 22 })
    expect(h.since_first!.outstanding_sen).toBe((1500 + 3150 + 19000 - (0 + 1350 + 38000)) * 100)
    expect(h.highest.score).toBe(731)
    expect(h.lowest.score).toBe(688)
  })

  it('follows a card by lender, not by the place the report printed it, and sees it begin again', () => {
    const west = h.cards.find((x) => x.lender === 'Westbank')!
    expect(west.points.map((p) => p.date)).toEqual(['2023-02-10', '2024-08-12', '2026-09-14'])
    expect(west.points.map((p) => p.use_pct)).toEqual([15, 30, 35])
    expect(west.reissued).toEqual([{ on: '2026-09-14', was_opened: '2018-06-01', now_opened: '2025-05-20' }])
    expect(west).toMatchObject({ in_latest: true, use_pct: 35 })
    expect(h.cards.find((x) => x.lender === 'Northbank')!.reissued).toEqual([])
  })

  it('follows a loan: what is paid off, how fast, and when it clears', () => {
    const loan = h.loans[0]!
    expect(loan).toMatchObject({ lender: 'Eastbank', borrowed_sen: 4000000, owed_sen: 1900000, paid_off_pct: 53, paid_since_first_sen: 1900000, first_seen: '2023-02-10' })
    // 19,000 over the 43 months from 31 Jan 2023 to 31 Aug 2026.
    expect(loan.paid_per_month_sen).toBe(Math.round(1900000 / 43))
    expect(loan.clears).toBe('2028-12')
  })

  it('names which reasons stay, come, and go', () => {
    const by = Object.fromEntries(h.reasons.map((r) => [r.theme, r.status]))
    expect(by).toEqual({ card_use: 'on and off', enquiries: 'on and off', last_enquiry: 'gone from the latest', loan_use: 'gone from the latest' })
    expect(h.reasons.find((r) => r.theme === 'card_use')!.in).toEqual(['2024-08-12', '2026-09-14'])
  })

  it('says the record is clean only if it was on every report, and when to buy the next', () => {
    expect(h.clean).toEqual({ no_late_payments: true, no_legal_cases: true, no_bankruptcy: true, no_special_attention: true, no_trade_referee: true })
    const late = creditHistory([a, report('d', '2025-01-01', 650, [], [fac('f1', 'Northbank', 'card', 6000, 0, '2024-12-31', '2020-01-01', 0, 1)])])!
    expect(late.clean.no_late_payments).toBe(false)
    expect(h.next_report_from).toBe('2027-08')
  })
})

describe('the facts carry the history, and only for confirmed reports', () => {
  it('reaches Claude through the facts file', () => {
    const facts = creditFacts({ today: '2026-12-01', reports: [a, b, c], setup: null })
    expect(facts.history?.since_first?.score).toBe(30)
    expect(facts.latest?.band_range).toMatchObject({ name: 'Very good', points_to_next: 13 })
    expect(facts.trend[0]).toMatchObject({ instalments_sen: 69000 })
    expect(facts.trend[1]!.reasons.map((r) => r.theme)).toEqual(['card_use', 'loan_use'])
    const open = creditFacts({ today: '2026-12-01', reports: [a, b, { ...c, confirmed: false }], setup: null })
    expect(open.history?.dates).toEqual(['2023-02-10', '2024-08-12'])
    expect(creditFacts({ today: '2026-12-01', reports: [], setup: null }).history).toBeNull()
  })
})
