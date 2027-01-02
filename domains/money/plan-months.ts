/**
 * The coming months as Planning draws them: what each leaves, what lands and ends in it, its dated
 * costs, and what nothing covers. A dated cost is named beside a month and never taken off its
 * figure, since it may already be a planned payment. Pure. Money is integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { datedCosts, type DatedCost } from '../life/fit.ts'
import { isCurrent, isOnce } from './assemble.ts'
import { forecastTo, uncovered, type Plan, type Typed } from './plan.ts'
import type { Setup } from './schemas.ts'

/** How many months are drawn; the rest, to December, are only searched for trouble. */
export const SHOWN = 6

export type PlanEvent = Parameters<typeof datedCosts>[0][number]

export interface MonthAhead {
  month: string
  left_sen: number | null
  lands: { name: string; sen: number }[]
  /** Installments making their last payment, and what each frees from the month after. */
  ends: { name: string; sen: number }[]
  /** A new take-home starts. */
  pay_from_sen: number | null
  costs: DatedCost[]
  /** What the months before leave, if untouched. Null for this month, which stands alone, or when unknown. */
  kept_sen: number | null
  /** What nothing covers. Null when pay or everyday spending is missing. */
  short_sen: number | null
  /** The same with dated costs counted. Null when unknown. */
  short_with_costs_sen: number | null
  /**
   * What would be in hand at the end of the month if nothing else were spent: what the months before
   * leave, plus this one, less its dated costs. This month's is its own and is not carried on.
   */
  spare_sen: number | null
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const toSen = (rm: number) => Math.round(rm * 100)

/** This month stands alone: part of it is spent, so nothing of it is carried forward. */
const shortOf = (known: { month: string; left_sen: number }[]) => [...uncovered(known.slice(0, 1)), ...uncovered(known.slice(1))]

/**
 * Every month from this one to the December of the sixth. `setupAt` is the setup as it would be in a
 * month, which is the same one each time except while something is being tried.
 */
export function monthsAhead(setupAt: (month: string) => Setup, month: string, events: PlanEvent[], typed: Typed = {}): MonthAhead[] {
  const through = `${addMonths(month, SHOWN - 1).slice(0, 4)}-12`
  const setups: Setup[] = []
  const forecast: Plan['forecast'] = []
  for (let at = month; at <= through; at = addMonths(at, 1)) {
    const setup = setupAt(at)
    setups.push(setup)
    forecast.push(forecastTo(setup, month, at, typed).at(-1)!)
  }
  const years = [...new Set(forecast.map((m) => Number(m.month.slice(0, 4))))]
  const costs = years.flatMap((year) => datedCosts(events, year, `${month}-01`))
  const costsOf = (at: string) => costs.filter((c) => c.month === at)

  const known = forecast.flatMap(({ month: at, left_sen }) => (left_sen === null ? [] : [{ month: at, left_sen }]))
  const judged = known.length === forecast.length && setups.every((s) => s.everyday.length > 0)
  const short = judged ? shortOf(known) : null
  const withCosts = judged ? shortOf(known.map((m) => ({ ...m, left_sen: m.left_sen - sum(costsOf(m.month).map((c) => c.to_find_sen ?? 0)) }))) : null

  let carried = 0
  return forecast.map((m, i) => {
    const spare = judged ? Math.max((i > 1 ? carried : 0) + m.left_sen! - sum(costsOf(m.month).map((c) => c.to_find_sen ?? 0)), 0) : null
    carried = spare ?? 0
    const setup = setups[i]!
    const newPay = setup.pay.find((p) => p.from === m.month && setup.pay.some((before) => before.from < m.month))
    return {
      month: m.month,
      left_sen: m.left_sen,
      lands: m.lands,
      ends: setup.commitments
        .filter((c) => c.kind === 'installment' && c.ends === m.month && isCurrent(c, m.month) && !isOnce(c))
        .map((c) => ({ name: c.name, sen: toSen(c.amount_rm) })),
      pay_from_sen: newPay ? toSen(newPay.net_rm) : null,
      costs: costsOf(m.month),
      kept_sen: short && i > 0 ? (i === 1 ? 0 : short[i - 1]!.kept_sen) : null,
      short_sen: short ? short[i]!.short_sen : null,
      short_with_costs_sen: withCosts ? withCosts[i]!.short_sen : null,
      spare_sen: spare,
    }
  })
}

/**
 * The months whose leftovers a cost in month `at` would take, counting back from it and never into
 * this month. `covered` is false when even all of them are not enough. Nothing is said of a cost being
 * covered when another dated cost claims the same months, since the leftovers cannot pay both.
 */
export function takesMonths(months: MonthAhead[], at: string, cost_sen: number): { months: string[]; covered: boolean } | null {
  const index = months.findIndex((m) => m.month === at)
  if (index < 1 || months.slice(1, index + 1).some((m) => m.left_sen === null)) return null
  const claimed = months.slice(1, index + 1).reduce((count, m) => count + m.costs.length, 0) > 1 || (months[index]!.short_with_costs_sen ?? 0) > 0
  let total = 0
  for (let i = index; i >= 1; i--) {
    total += months[i]!.left_sen!
    if (total >= cost_sen) return claimed ? null : { months: months.slice(i, index + 1).map((m) => m.month), covered: true }
  }
  return { months: months.slice(1, index + 1).map((m) => m.month), covered: false }
}
