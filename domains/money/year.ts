/** A year of closed months in one place, for the year-end review. Pure. Money is integer sen. */
import { sha256 } from '../../core/files.ts'
import { PUBLIC } from './benchmarks.ts'
import type { ClosedMonth } from './schemas.ts'

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const pct = (part: number, whole: number) => Math.round((part / whole) * 100)
const tenth = (now: number, before: number) => Math.round(((now - before) / before) * 1000) / 10

/** No closed month, no year to look back on. A part of a year is fine, and is marked `partial`. */
export const MIN_MONTHS = 1

export function yearFacts(year: number, closed: ClosedMonth[]) {
  const inYear = (y: number) => closed.filter((m) => m.month.startsWith(`${y}-`)).sort((a, b) => a.month.localeCompare(b.month))
  const months = inYear(year)
  const before = inYear(year - 1)
  const paid = months.filter((m) => m.totals.income_sen !== null)

  const income = sum(paid.map((m) => m.totals.income_sen!))
  const saved = sum(paid.map((m) => m.totals.savings_sen))
  const spend = sum(paid.map((m) => m.totals.spend_sen))

  const byCategory = (list: ClosedMonth[]) => {
    const totals: Record<string, number> = {}
    for (const m of list) for (const [category, sen] of Object.entries(m.variable_by_category_sen)) totals[category] = (totals[category] ?? 0) + sen
    return totals
  }
  const thisYear = byCategory(months)
  const lastYear = byCategory(before)
  const all = sum(Object.values(thisYear))
  // Only fair when both years have the same months of purchases to compare.
  const comparable = before.filter((m) => m.totals.transaction_count > 0).length === months.filter((m) => m.totals.transaction_count > 0).length

  const places = new Map<string, { merchant: string; total_sen: number; visits: number }>()
  for (const m of months) {
    for (const p of m.top_merchants) {
      const was = places.get(p.merchant.toLowerCase())
      places.set(p.merchant.toLowerCase(), { merchant: was?.merchant ?? p.merchant, total_sen: (was?.total_sen ?? 0) + p.total_sen, visits: (was?.visits ?? 0) + p.count })
    }
  }

  const left = paid.filter((m) => m.totals.left_over_sen !== null).map((m) => ({ month: m.month, left_sen: m.totals.left_over_sen! }))
  const first = paid[0]?.totals.income_sen
  const last = paid.at(-1)?.totals.income_sen

  return {
    year,
    months_closed: months.length,
    enough: months.length >= MIN_MONTHS,
    /** Fewer than twelve closed months, so the sums cover only part of the year. */
    partial: months.length < 12,
    months: months.map((m) => ({
      month: m.month,
      income_sen: m.totals.income_sen,
      spend_sen: m.totals.spend_sen,
      savings_sen: m.totals.savings_sen,
      left_sen: m.totals.left_over_sen,
      saved_pct: m.shares?.saved_pct ?? null,
    })),
    totals: { income_sen: income, money_out_sen: spend, saved_sen: saved, saved_pct: income > 0 ? pct(saved, income) : null },
    saving_goal_met_months: paid.filter((m) => m.shares && m.shares.saved_status === 'met').length,
    most_left: [...left].sort((a, b) => b.left_sen - a.left_sen)[0] ?? null,
    least_left: [...left].sort((a, b) => a.left_sen - b.left_sen)[0] ?? null,
    pay: first != null && last != null ? { first_month_sen: first, last_month_sen: last, change_pct: first > 0 ? tenth(last, first) : null } : null,
    /** From the purchases recorded in Belanja; months without an export are not in it. */
    categories: Object.entries(thisYear)
      .sort(([, a], [, b]) => b - a)
      .map(([category, total_sen]) => ({
        category,
        total_sen,
        share_pct: all > 0 ? pct(total_sen, all) : 0,
        last_year_sen: comparable && lastYear[category] !== undefined ? lastYear[category]! : null,
        change_pct: comparable && lastYear[category] ? tenth(total_sen, lastYear[category]!) : null,
      })),
    /** Each month only lists its top shops, so this is a floor, not a full count. */
    top_places: [...places.values()].sort((a, b) => b.total_sen - a.total_sen).slice(0, 5),
    months_with_purchases: months.filter((m) => m.totals.transaction_count > 0).length,
    /** Compared with last year only when both years have the same months of purchases. */
    compared_with_last_year: comparable && before.length > 0,
  }
}

export type YearFacts = ReturnType<typeof yearFacts>

/**
 * The facts as written for Claude, with a mark that changes whenever the year's records do. `more` is
 * anything outside the closed months the review also rests on (whole months of buying, Worth it? answers).
 */
export function yearForReview(year: number, closed: ClosedMonth[], more: unknown = null) {
  const worked = yearFacts(year, closed)
  return { based_on: sha256(JSON.stringify(more === null ? worked : { worked, more })), ...worked, /** Public relief caps, with their caveats. */ public_tax: PUBLIC.tax }
}
