/**
 * The credit reports the user has bought, worked out once so no review does its own sums: the band, the
 * trend from report to report, how much of each card's limit is used, what paying a card down to a
 * comfortable level would take, when each loan clears, and how the report matches the rest of the records.
 * Pure. Money is integer sen unless named `_rm`. Nothing identifying is ever read or written here.
 */
import { addMonths } from '../../core/month.ts'
import { sha256 } from '../../core/files.ts'
import { PUBLIC } from './benchmarks.ts'
import { bandRange, creditHistory, monthsBetween, themeOf } from './credit-history.ts'
import { loansOf } from './loans.ts'
import type { CreditFacility, CreditReport, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null)

/** A new report is worth buying about this many months after the last. */
export const REPORT_EVERY_MONTHS = 11

/** The published band a score falls in. */
export function bandOf(score: number): string {
  const bands = PUBLIC.credit.bands
  let name: string = bands[0].name
  for (const band of bands) if (score >= band.from) name = band.name
  return name
}

/** Changes only when a confirmed report does, so a written view can be marked as older. */
export function creditBasis(reports: CreditReport[]): string {
  const confirmed = reports.filter((r) => r.confirmed).sort((a, b) => a.report_date.localeCompare(b.report_date))
  return sha256(JSON.stringify(confirmed))
}

/** What does not add up in a report, in plain words. Empty when it does. Used when reading one and when showing it. */
export function reportProblems(report: CreditReport): string[] {
  const problems: string[] = []
  const owed = sum(report.facilities.map((f) => toSen(f.outstanding_rm)))
  const limit = sum(report.facilities.map((f) => toSen(f.limit_rm)))
  if (owed !== toSen(report.outstanding_rm)) problems.push('The facilities do not add up to the total outstanding the report gives.')
  if (limit !== toSen(report.limit_rm)) problems.push('The facilities do not add up to the total limit the report gives.')
  if (report.score < 300 || report.score > 850) problems.push('The score is outside 300 to 850.')
  return problems
}

/** The name a bank is known by: its first word, so "Maybank Islamic" and "Maybank" are one lender. */
function lenderKey(name: string): string {
  return (name.toLowerCase().match(/[a-z0-9]+/)?.[0]) ?? ''
}

const cardsOf = (facilities: CreditFacility[]) => facilities.filter((f) => f.kind === 'card')

function reportLine(report: CreditReport) {
  const cards = cardsOf(report.facilities)
  return {
    date: report.report_date,
    score: report.score,
    band: bandOf(report.score),
    outstanding_sen: toSen(report.outstanding_rm),
    limit_sen: toSen(report.limit_rm),
    card_owed_sen: sum(cards.map((c) => toSen(c.outstanding_rm))),
    card_limit_sen: sum(cards.map((c) => toSen(c.limit_rm))),
    /** Worked out from the facilities on the day of the report. */
    card_use_pct: pct(sum(cards.map((c) => toSen(c.outstanding_rm))), sum(cards.map((c) => toSen(c.limit_rm)))),
    /** As the report itself states it, averaged over six months. */
    card_use_6m_pct: report.card_use_6m_pct,
    applications_12m: report.applications_12m,
    secured_pct: report.secured_pct,
    unsecured_pct: report.unsecured_pct,
    instalments_sen: sum(report.facilities.map((f) => toSen(f.instalment_rm))),
    /** What CTOS named as pulling the score, in its words and as a theme that can be followed from report to report. */
    reasons: report.factors.map((text) => ({ text, theme: themeOf(text) })),
    facilities: report.facilities.length,
    problems: reportProblems(report),
  }
}

export function creditFacts({ today, reports, setup }: { today: string; reports: CreditReport[]; setup: Setup | null }) {
  const confirmed = reports.filter((r) => r.confirmed).sort((a, b) => a.report_date.localeCompare(b.report_date))
  const waiting = reports.filter((r) => !r.confirmed).map((r) => r.report_date)
  const latest = confirmed.at(-1) ?? null
  const before = confirmed.length > 1 ? confirmed[confirmed.length - 2] : null
  const month = today.slice(0, 7)
  const age = latest ? monthsBetween(latest.report_date, today) : null

  const base = { today, based_on: creditBasis(reports), public: PUBLIC.credit, unconfirmed_reports: waiting }
  if (!latest) {
    return {
      ...base,
      latest: null,
      previous: null,
      change: null,
      history: null,
      trend: [] as ReturnType<typeof reportLine>[],
      age_months: null as number | null,
      new_report_due: false,
      against_records: null as { records_monthly_sen: number; records_owed_sen: number; not_in_records: { lender: string; kind: string }[] } | null,
    }
  }

  const cards = cardsOf(latest.facilities)
  const comfortable = PUBLIC.credit.utilisation_comfortable_pct
  const line = reportLine(latest)
  const previous = before ? reportLine(before) : null

  const loans = setup ? loansOf(setup, month) : null
  const setupLoans = loans ? loans.lenders.flatMap((g) => g.loans.map((l) => ({ name: l.name, lender: l.lender, owed_sen: l.left?.sen ?? null, monthly_sen: l.monthly_sen }))) : []
  const setupKeys = new Set([...(setup?.cards ?? []).map((c) => lenderKey(c.name)), ...setupLoans.map((l) => lenderKey(l.lender ?? l.name))].filter(Boolean))
  const unknown = latest.facilities.filter((f) => setup && !setupKeys.has(lenderKey(f.lender)))

  return {
    ...base,
    latest: {
      ...line,
      id: latest.id,
      band_range: bandRange(latest.score),
      factors: latest.factors,
      secured_pct: latest.secured_pct,
      unsecured_pct: latest.unsecured_pct,
      snapshot: {
        bankruptcy: latest.bankruptcy,
        legal_cases: latest.legal_cases,
        special_attention: latest.special_attention,
        arrears_12m: latest.arrears_12m,
        trade_referee: latest.trade_referee,
        local_lenders: latest.local_lenders,
        foreign_lenders: latest.foreign_lenders,
        earliest_facility: latest.earliest_facility,
      },
      /** Every facility with the use of its limit, what is left on a loan and when the last payment falls (from the report's own balance and instalment). */
      facilities: latest.facilities.map((f) => ({
        id: f.id,
        lender: f.lender,
        kind: f.kind,
        secured: f.secured,
        opened: f.opened,
        limit_sen: toSen(f.limit_rm),
        outstanding_sen: toSen(f.outstanding_rm),
        use_pct: pct(toSen(f.outstanding_rm), toSen(f.limit_rm)),
        instalment_sen: toSen(f.instalment_rm),
        late_months: f.late_months,
        balance_on: f.balance_on,
        clears: f.kind !== 'card' && f.instalment_rm > 0 && f.outstanding_rm > 0 ? addMonths(f.balance_on.slice(0, 7), Math.ceil(f.outstanding_rm / f.instalment_rm)) : null,
      })),
      /** What it would take to bring each card to the comfortable level. Zero when it is there already. */
      cards_to_comfortable: cards.map((c) => ({
        id: c.id,
        lender: c.lender,
        use_pct: pct(toSen(c.outstanding_rm), toSen(c.limit_rm)),
        pay_down_sen: Math.max(0, toSen(c.outstanding_rm) - Math.floor((toSen(c.limit_rm) * comfortable) / 100)),
      })),
      comfortable_pct: comfortable,
      instalments_sen: sum(latest.facilities.map((f) => toSen(f.instalment_rm))),
    },
    previous,
    /** Every confirmed report followed together: each card and loan, what changed between reports, the reasons CTOS gave, and the whole record. */
    history: creditHistory(confirmed),
    change: previous ? { since: previous.date, score: line.score - previous.score, outstanding_sen: line.outstanding_sen - previous.outstanding_sen, card_use_pts: line.card_use_pct !== null && previous.card_use_pct !== null ? line.card_use_pct - previous.card_use_pct : null } : null,
    /** Every confirmed report, oldest first. */
    trend: confirmed.map(reportLine),
    age_months: age,
    /** A new report is worth buying about once a year. */
    new_report_due: age !== null && age >= REPORT_EVERY_MONTHS,
    against_records: setup
      ? {
          /** What the Loans screen holds, for the same loans. Not the same moment as the report: read it as a check. */
          records_monthly_sen: loans!.monthly_sen,
          records_owed_sen: loans!.owed_sen,
          /** On the report, with no card or loan of that lender in Setup: ask whether it is the user's. */
          not_in_records: unknown.map((f) => ({ lender: f.lender, kind: f.kind })),
        }
      : null,
  }
}
