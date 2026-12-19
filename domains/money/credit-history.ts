/**
 * What several credit reports say together: how each card and loan moved from report to report, what
 * changed between one report and the next, which of CTOS's reasons come back and which go, and whether
 * the record stayed clean. Worked out once so a review reads the whole journey and never adds anything
 * up itself. Pure. Money is integer sen. Facilities are matched across reports by lender and kind, never
 * by id: an id is only the order a report printed them in.
 */
import { addMonths } from '../../core/month.ts'
import { PUBLIC } from './benchmarks.ts'
import type { CreditFacility, CreditReport } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null)

/** Whole months between two dates (`YYYY-MM-DD`), counting a month only once its day has come. */
export function monthsBetween(from: string, to: string): number {
  return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) - (to.slice(8) < from.slice(8) ? 1 : 0)
}

/** Where a score sits in its band, and what the next band up asks for. */
export function bandRange(score: number) {
  const bands = PUBLIC.credit.bands
  const at = bands.findLastIndex((b) => score >= b.from)
  const band = bands[Math.max(at, 0)]!
  const next = bands[at + 1] ?? null
  return {
    name: band.name,
    from: band.from,
    to: next ? next.from - 1 : PUBLIC.credit.score_range.max,
    next: next ? { name: next.name, from: next.from } : null,
    points_above_floor: score - band.from,
    points_to_next: next ? next.from - score : null,
  }
}

/** The things CTOS lists as pulling a score, as the words it prints vary from report to report. */
export const THEMES = {
  card_use: 'Card balances are high against their limits',
  enquiries: 'Many recent credit applications or enquiries',
  last_enquiry: 'The last enquiry is too recent to count either way',
  loan_use: 'Loan balance is high against the amount borrowed',
  account_age: 'Accounts are new',
  other: 'Another reason',
} as const
export type Theme = keyof typeof THEMES

/** The theme of one printed reason. The order matters: a card line also says "loans". */
export function themeOf(text: string): Theme {
  const t = text.toLowerCase()
  if (/too recent to (affect|count)/.test(t)) return 'last_enquiry'
  if (/revolving|charge|credit card|card/.test(t)) return 'card_use'
  if (/enquir|applied|application/.test(t)) return 'enquiries'
  if (/loan/.test(t)) return 'loan_use'
  if (/established|short time|age of|new account/.test(t)) return 'account_age'
  return 'other'
}

const sorted = (reports: CreditReport[]) => [...reports].sort((a, b) => a.report_date.localeCompare(b.report_date))
const cardsOf = (facilities: CreditFacility[]) => facilities.filter((f) => f.kind === 'card')
const cardUse = (r: CreditReport) => pct(sum(cardsOf(r.facilities).map((c) => toSen(c.outstanding_rm))), sum(cardsOf(r.facilities).map((c) => toSen(c.limit_rm))))
const instalments = (r: CreditReport) => sum(r.facilities.map((f) => toSen(f.instalment_rm)))

/** One facility followed through every report it appears in. */
function seriesOf(reports: CreditReport[]) {
  const seen = new Map<string, { lender: string; kind: CreditFacility['kind']; secured: boolean; points: { date: string; limit_sen: number; outstanding_sen: number; instalment_sen: number; opened: string; balance_on: string }[] }>()
  for (const report of reports) {
    // Two of the same lender and kind in one report are told apart by their order.
    const count = new Map<string, number>()
    for (const f of report.facilities) {
      const base = `${f.kind}|${f.lender.toLowerCase()}`
      const n = (count.get(base) ?? 0) + 1
      count.set(base, n)
      const key = n === 1 ? base : `${base}#${n}`
      const entry = seen.get(key) ?? { lender: f.lender, kind: f.kind, secured: f.secured, points: [] }
      entry.points.push({ date: report.report_date, limit_sen: toSen(f.limit_rm), outstanding_sen: toSen(f.outstanding_rm), instalment_sen: toSen(f.instalment_rm), opened: f.opened, balance_on: f.balance_on })
      seen.set(key, entry)
    }
  }
  return [...seen.entries()].map(([key, s]) => ({ key, ...s }))
}

export function creditHistory(all: CreditReport[]) {
  const reports = sorted(all)
  const first = reports[0]
  const last = reports.at(-1)
  if (!first || !last) return null
  const dates = reports.map((r) => r.report_date)

  const intervals = reports.slice(1).map((to, i) => {
    const from = reports[i]!
    const months = Math.max(1, monthsBetween(from.report_date, to.report_date))
    const seriesBefore = seriesOf([from, to])
    const loans = seriesBefore.filter((s) => s.kind !== 'card' && s.points.length === 2)
    return {
      from: from.report_date,
      to: to.report_date,
      months,
      score: to.score - from.score,
      outstanding_sen: toSen(to.outstanding_rm) - toSen(from.outstanding_rm),
      card_use_pts: cardUse(to) !== null && cardUse(from) !== null ? cardUse(to)! - cardUse(from)! : null,
      card_use_6m_pts: to.card_use_6m_pct !== null && from.card_use_6m_pct !== null ? Math.round((to.card_use_6m_pct - from.card_use_6m_pct) * 10) / 10 : null,
      applications_12m: to.applications_12m.total,
      /** Paid off the loans that are on both reports. Negative when one grew. */
      loans_paid_sen: sum(loans.map((s) => s.points[0]!.outstanding_sen - s.points[1]!.outstanding_sen)),
      accounts_added: seriesBefore.filter((s) => s.points.length === 1 && s.points[0]!.date === to.report_date).map((s) => ({ lender: s.lender, kind: s.kind })),
      accounts_gone: seriesBefore.filter((s) => s.points.length === 1 && s.points[0]!.date === from.report_date).map((s) => ({ lender: s.lender, kind: s.kind })),
    }
  })

  const series = seriesOf(reports)
  const cards = series
    .filter((s) => s.kind === 'card')
    .map((s) => {
      const latest = s.points.at(-1)!
      return {
        key: s.key,
        lender: s.lender,
        in_latest: latest.date === last.report_date,
        limit_sen: latest.limit_sen,
        use_pct: pct(latest.outstanding_sen, latest.limit_sen),
        points: s.points.map((p) => ({ date: p.date, outstanding_sen: p.outstanding_sen, limit_sen: p.limit_sen, use_pct: pct(p.outstanding_sen, p.limit_sen), instalment_sen: p.instalment_sen })),
        /** The report dates the card began again (a new card number, perhaps): a new account age, and an enquiry. */
        reissued: s.points.flatMap((p, i) => (i > 0 && p.opened !== s.points[i - 1]!.opened ? [{ on: p.date, was_opened: s.points[i - 1]!.opened, now_opened: p.opened }] : [])),
      }
    })
  const loans = series
    .filter((s) => s.kind !== 'card')
    .map((s) => {
      const firstPoint = s.points[0]!
      const latest = s.points.at(-1)!
      const months = monthsBetween(firstPoint.balance_on, latest.balance_on)
      const paid = firstPoint.outstanding_sen - latest.outstanding_sen
      return {
        key: s.key,
        lender: s.lender,
        kind: s.kind,
        in_latest: latest.date === last.report_date,
        borrowed_sen: latest.limit_sen,
        owed_sen: latest.outstanding_sen,
        /** Share of the amount borrowed that is paid off, on the latest report. */
        paid_off_pct: pct(latest.limit_sen - latest.outstanding_sen, latest.limit_sen),
        instalment_sen: latest.instalment_sen,
        /** Paid off between the first and last report this loan is on, and per month on average over that stretch. */
        paid_since_first_sen: s.points.length > 1 ? paid : null,
        paid_per_month_sen: s.points.length > 1 && months > 0 ? Math.round(paid / months) : null,
        first_seen: firstPoint.date,
        clears: latest.instalment_sen > 0 && latest.outstanding_sen > 0 ? addMonths(latest.balance_on.slice(0, 7), Math.ceil(latest.outstanding_sen / latest.instalment_sen)) : null,
        points: s.points.map((p) => ({ date: p.date, outstanding_sen: p.outstanding_sen })),
      }
    })

  // Each theme, and in which reports CTOS named it.
  const reasons = Object.keys(THEMES)
    .map((theme) => {
      const named = reports.filter((r) => r.factors.some((f) => themeOf(f) === theme)).map((r) => r.report_date)
      return {
        theme: theme as Theme,
        label: THEMES[theme as Theme],
        in: named,
        status: (named.length === 0
          ? null
          : named.length === reports.length
            ? 'every report'
            : named.length === 1 && named[0] === last.report_date
              ? 'new in the latest'
              : !named.includes(last.report_date)
                ? 'gone from the latest'
                : 'on and off') as 'every report' | 'new in the latest' | 'gone from the latest' | 'on and off' | null,
      }
    })
    .filter((r) => r.status !== null)

  const all_clear = (test: (r: CreditReport) => boolean) => reports.every(test)
  return {
    first_report: first.report_date,
    reports: reports.length,
    span_months: monthsBetween(first.report_date, last.report_date),
    dates,
    since_first:
      reports.length > 1
        ? {
            from: first.report_date,
            score: last.score - first.score,
            outstanding_sen: toSen(last.outstanding_rm) - toSen(first.outstanding_rm),
            card_use_pts: cardUse(last) !== null && cardUse(first) !== null ? cardUse(last)! - cardUse(first)! : null,
            instalments_sen: instalments(last) - instalments(first),
          }
        : null,
    highest: reports.reduce((best, r) => (r.score > best.score ? r : best)),
    lowest: reports.reduce((worst, r) => (r.score < worst.score ? r : worst)),
    intervals,
    cards,
    loans,
    reasons,
    /** True only if it was true on every report: the record has been clean the whole time. */
    clean: {
      no_late_payments: all_clear((r) => !r.arrears_12m && r.facilities.every((f) => f.late_months === 0)),
      no_legal_cases: all_clear((r) => r.legal_cases === 0),
      no_bankruptcy: all_clear((r) => !r.bankruptcy),
      no_special_attention: all_clear((r) => !r.special_attention),
      no_trade_referee: all_clear((r) => !r.trade_referee),
    },
    next_report_from: addMonths(last.report_date.slice(0, 7), 11),
  }
}
