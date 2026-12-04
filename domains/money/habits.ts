/**
 * How the money is really spent, over many months: the figures an advisor would want that the
 * month's own totals cannot give. Worked out here so Claude (and the fun facts) never have to
 * do sums. Pure. Money is integer sen. Only purchases from Belanja and read card statements are
 * used, so everything is as complete as those records are.
 */
import { addMonths } from '../../core/month.ts'
import type { Categorized } from './categorize.ts'

export interface StatementLine {
  date: string
  description: string
  /** RM. Charges are positive; payments and refunds negative. */
  amount_rm: number
  kind: 'purchase' | 'fee' | 'payment' | 'refund'
}

export interface HabitsInput {
  /** The month being looked at. */
  month: string
  /** Every purchase of every month, without the ones that are really a fixed payment. */
  purchases: Categorized[]
  /** Read card statements, by the month they were paid. */
  statements: { month: string; card: string; lines: StatementLine[] }[]
  /** Income and money out by month, oldest first. */
  months: { month: string; income_sen: number | null; spend_sen: number; saved_pct: number | null }[]
  /** Names of payments already planned, so they are not found again as "quiet" ones. */
  known: string[]
  /** The saving goal, in percent of income. */
  saved_target_pct: number
}

/** A purchase under this is "small". */
export const SMALL_SEN = 2000
const LOOK_BACK = 12
const USUAL_MONTHS = 6
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const toSen = (rm: number) => Math.round(rm * 100)
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
const dayOf = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
const pct = (part: number, whole: number) => Math.round((part / whole) * 100)
const tenth = (now: number, before: number) => Math.round(((now - before) / before) * 1000) / 10

export interface Opportunity {
  id: string
  /** Plain words, ready to show. */
  title: string
  /** What it comes to in a year if it carries on. */
  per_year_sen: number
  /** How that was worked out, so a reader can judge it. */
  basis: string
}

export function habitsFor(input: HabitsInput) {
  const { month, purchases, statements, months, known } = input
  const spendable = purchases.filter((p) => !p.commitmentId)
  const inMonth = (m: string) => spendable.filter((p) => p.date.startsWith(`${m}-`))
  const withData = Array.from({ length: LOOK_BACK + 1 }, (_, i) => addMonths(month, i - LOOK_BACK)).filter((m) => inMonth(m).length > 0)
  const before = withData.filter((m) => m < month)
  const now = inMonth(month)
  const bought = now.filter((p) => p.amountSen > 0)

  const total = (rows: Categorized[]) => sum(rows.map((p) => p.amountSen))
  const byCategory = (m: string) => {
    const result: Record<string, number> = {}
    for (const p of inMonth(m)) result[p.category] = (result[p.category] ?? 0) + p.amountSen
    return result
  }

  const monthly = withData.map((m) => ({ month: m, total_sen: total(inMonth(m)), categories: byCategory(m) }))
  const usualMonths = before.slice(-USUAL_MONTHS)
  const yearAgo = addMonths(month, -12)

  const categories = Object.entries(byCategory(month))
    .sort(([, a], [, b]) => b - a)
    .map(([category, this_sen]) => {
      const past = usualMonths.map((m) => byCategory(m)[category] ?? 0)
      const usual = past.length ? Math.round(sum(past) / past.length) : null
      const all = before.map((m) => byCategory(m)[category] ?? 0)
      return {
        category,
        this_sen,
        share_pct: now.length ? pct(this_sen, total(now)) : 0,
        usual_sen: usual,
        usual_months: past.length,
        /** Higher than every earlier month on record (at least three of them). */
        highest_ever: all.length >= 3 && this_sen > Math.max(...all),
        lowest_ever: all.length >= 3 && this_sen < Math.min(...all),
        same_month_last_year_sen: before.includes(yearAgo) ? (byCategory(yearAgo)[category] ?? 0) : null,
      }
    })

  // Places, by how often they were visited this month.
  const places = new Map<string, { merchant: string; rows: Categorized[] }>()
  for (const p of bought) {
    const key = norm(p.merchant)
    places.set(key, { merchant: places.get(key)?.merchant ?? p.merchant, rows: [...(places.get(key)?.rows ?? []), p] })
  }
  const shops = [...places.values()]
    .map(({ merchant, rows }) => ({
      merchant,
      category: rows[0]!.category,
      visits: rows.length,
      total_sen: total(rows),
      average_sen: Math.round(total(rows) / rows.length),
    }))
    .sort((a, b) => b.visits - a.visits || b.total_sen - a.total_sen)
    .slice(0, 10)

  const seenBefore = new Set(before.flatMap((m) => inMonth(m).map((p) => norm(p.merchant))))
  const newShops = before.length ? [...places.entries()].filter(([key]) => !seenBefore.has(key)).map(([, v]) => v.merchant).slice(0, 8) : []

  // Payments that come once a month at about the same amount but are not in Planning.
  const recent = [month, addMonths(month, -1), addMonths(month, -2)]
  const quiet = [...new Set(spendable.filter((p) => p.date >= `${recent[2]}-01` && p.date <= `${month}-31`).map((p) => norm(p.merchant)))]
    .flatMap((key) => {
      if (known.some((name) => norm(name).includes(key) || key.includes(norm(name)))) return []
      const rows = recent.map((m) => inMonth(m).filter((p) => norm(p.merchant) === key && p.amountSen > 0))
      if (!rows.every((r) => r.length === 1)) return []
      const amounts = rows.map((r) => r[0]!.amountSen)
      const high = Math.max(...amounts)
      if (high - Math.min(...amounts) > high * 0.05) return []
      return [{ merchant: rows[0]![0]!.merchant, monthly_sen: amounts[0]!, months: 3, per_year_sen: amounts[0]! * 12 }]
    })
    .sort((a, b) => b.per_year_sen - a.per_year_sen)

  const small = bought.filter((p) => p.amountSen < SMALL_SEN)
  const biggest = [...bought].sort((a, b) => b.amountSen - a.amountSen)[0]
  const days = new Map<string, Categorized[]>()
  for (const p of bought) days.set(p.date, [...(days.get(p.date) ?? []), p])
  const busiest = [...days.entries()].map(([date, rows]) => ({ date, total_sen: total(rows), count: rows.length })).sort((a, b) => b.total_sen - a.total_sen)[0]

  const perWeekday = WEEKDAYS.map((name, i) => ({ name, total_sen: total(bought.filter((p) => dayOf(p.date).getDay() === i)) }))
  const weekend = perWeekday[0]!.total_sen + perWeekday[6]!.total_sen
  const weekdays = bought.length >= 10
    ? { weekend_pct: pct(weekend, total(bought)), busiest: [...perWeekday].sort((a, b) => b.total_sen - a.total_sen)[0]!.name, quietest: [...perWeekday].sort((a, b) => a.total_sen - b.total_sen)[0]!.name }
    : null

  // The longest run of days with nothing bought, up to the last day recorded.
  const lastRecorded = bought.map((p) => p.date).sort().at(-1)
  let streak: { days: number; from: string; to: string } | null = null
  if (lastRecorded) {
    let run = 0
    for (let day = 1; day <= Number(lastRecorded.slice(8)); day++) {
      const date = `${month}-${String(day).padStart(2, '0')}`
      run = days.has(date) ? 0 : run + 1
      if (run >= 3 && (!streak || run > streak.days)) streak = { days: run, from: `${month}-${String(day - run + 1).padStart(2, '0')}`, to: date }
    }
  }

  const timed = bought.filter((p) => p.time)
  const late = timed.filter((p) => p.time! >= '22:00' || p.time! < '05:00')
  const paid = bought.filter((p) => p.method)
  const cash = paid.filter((p) => p.method === 'cash')

  // The card statement paid this month.
  const lines = statements.filter((s) => s.month === month).flatMap((s) => s.lines)
  const charges = lines.filter((l) => l.kind === 'purchase')
  const repeat = new Map<string, { description: string; count: number; total_sen: number }>()
  for (const l of charges) {
    const key = norm(l.description)
    const was = repeat.get(key)
    repeat.set(key, { description: was?.description ?? l.description, count: (was?.count ?? 0) + 1, total_sen: (was?.total_sen ?? 0) + toSen(l.amount_rm) })
  }
  const cheapest = [...charges].sort((a, b) => a.amount_rm - b.amount_rm)[0]
  const feeLines = (m: string) => statements.filter((s) => s.month === m).flatMap((s) => s.lines.filter((l) => l.kind === 'fee'))
  const feeMonths = Array.from({ length: LOOK_BACK }, (_, i) => addMonths(month, -i))
  const card = lines.length
    ? {
        purchases: charges.length,
        average_sen: charges.length ? Math.round(sum(charges.map((l) => toSen(l.amount_rm))) / charges.length) : null,
        most_used: [...repeat.values()].filter((r) => r.count >= 2).sort((a, b) => b.count - a.count || b.total_sen - a.total_sen)[0] ?? null,
        smallest: cheapest ? { description: cheapest.description, sen: toSen(cheapest.amount_rm) } : null,
        refunds_sen: Math.abs(sum(lines.filter((l) => l.kind === 'refund').map((l) => toSen(l.amount_rm)))),
        fees_sen: sum(feeLines(month).map((l) => toSen(l.amount_rm))),
      }
    : null
  const fees12 = sum(feeMonths.flatMap((m) => feeLines(m)).map((l) => toSen(l.amount_rm)))

  // Did spending grow faster than pay? The latest three months against the same three a year ago.
  const have = (m: string) => months.find((x) => x.month === m && x.income_sen !== null && x.income_sen > 0)
  const nowThree = [month, addMonths(month, -1), addMonths(month, -2)].map(have)
  const thenThree = [-12, -13, -14].map((i) => have(addMonths(month, i)))
  const growth =
    nowThree.every(Boolean) && thenThree.every(Boolean)
      ? {
          spending_change_pct: tenth(sum(nowThree.map((m) => m!.spend_sen)), sum(thenThree.map((m) => m!.spend_sen))),
          pay_change_pct: tenth(sum(nowThree.map((m) => m!.income_sen!)), sum(thenThree.map((m) => m!.income_sen!))),
        }
      : null

  // Months in a row (counting back from this one) that met the saving goal.
  let savedRun = 0
  for (const m of [...months].filter((x) => x.month <= month).reverse()) {
    if (m.saved_pct === null || m.saved_pct < input.saved_target_pct) break
    savedRun += 1
  }

  const opportunities: Opportunity[] = [
    ...quiet.map((q) => ({
      id: `quiet:${norm(q.merchant)}`,
      title: `${q.merchant} comes out every month and is not in your plan`,
      per_year_sen: q.per_year_sen,
      basis: `${q.monthly_sen} sen a month, three months in a row, times 12`,
    })),
    ...categories
      .filter((c) => c.usual_sen !== null && c.this_sen - c.usual_sen > 5000 && c.this_sen - c.usual_sen > c.usual_sen * 0.25)
      .map((c) => ({
        id: `category:${c.category}`,
        title: `${c.category} ran above your usual`,
        per_year_sen: (c.this_sen - c.usual_sen!) * 12,
        basis: `${c.this_sen - c.usual_sen!} sen above usual this month, if it happened every month`,
      })),
    ...(fees12 > 0 ? [{ id: 'fees', title: 'Fees and interest on your cards', per_year_sen: fees12, basis: 'Added up over the last 12 months of read statements' }] : []),
    ...(small.length >= 8
      ? [{ id: 'small', title: 'Small purchases add up', per_year_sen: total(small) * 12, basis: `${small.length} purchases under RM20 this month, times 12` }]
      : []),
  ].sort((a, b) => b.per_year_sen - a.per_year_sen)

  return {
    month,
    /** Months of purchases the comparisons are drawn from. */
    months_of_purchases: withData.length,
    monthly,
    categories,
    shops,
    new_shops: newShops,
    quiet_payments: quiet,
    small: { under_sen: SMALL_SEN, count: small.length, total_sen: total(small) },
    biggest: biggest ? { merchant: biggest.merchant, amount_sen: biggest.amountSen, date: biggest.date, category: biggest.category } : null,
    busiest_day: busiest ?? null,
    weekdays,
    quiet_streak: streak,
    late_night: timed.length ? { count: late.length, of: timed.length } : null,
    cash_share_pct: paid.length ? pct(total(cash), total(paid)) : null,
    card,
    fees_last_12_months_sen: fees12,
    spending_vs_pay: growth,
    saved_goal_months_in_row: savedRun,
    opportunities,
  }
}

export type Habits = ReturnType<typeof habitsFor>
