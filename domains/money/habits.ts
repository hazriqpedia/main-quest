/**
 * How the money is really spent, over many months: the figures an advisor would want that the
 * month's own totals cannot give. Worked out here so Claude (and the fun facts) never have to
 * do sums. Pure. Money is integer sen. Only purchases from Belanja and read card statements are
 * used, so everything is as complete as those records are.
 */
import { addMonths } from '../../core/month.ts'
import type { Categorized } from './categorize.ts'
import { categoryUsual } from './usual.ts'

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
  /** The month's purchases are not all in, so nothing in it can be a low yet. */
  running?: boolean
  /** The months with complete records. Left out, every month with purchases counts as one. */
  full?: string[]
}

/** A purchase under this is "small". */
export const SMALL_SEN = 2000
const LOOK_BACK = 12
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
  // Part months would make anything look high or low, so only complete ones are compared with.
  const whole = input.full ? before.filter((m) => input.full!.includes(m)) : before
  const yearAgo = addMonths(month, -12)

  const usual = categoryUsual(month, byCategory(month), whole.map((m) => ({ month: m, categories: byCategory(m) })))
  const categories = Object.entries(byCategory(month))
    .sort(([, a], [, b]) => b - a)
    .map(([category, this_sen]) => {
      const kind = usual.categories[category]
      const all = whole.map((m) => byCategory(m)[category] ?? 0)
      return {
        category,
        this_sen,
        share_pct: now.length ? pct(this_sen, total(now)) : 0,
        /** Null until there are enough complete months (`usual.ts`). */
        usual_sen: kind?.usual_sen ?? null,
        usual_months: usual.months.length,
        /** Above usual two months running. Nothing else may be called that. */
        above_usual: kind?.above ?? false,
        repeated_excess_sen: kind?.excess_sen ?? 0,
        /** Higher than every earlier month on record (at least three of them). */
        highest_ever: all.length >= 3 && this_sen > Math.max(...all),
        lowest_ever: !input.running && all.length >= 3 && this_sen < Math.min(...all),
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

  // Small human things, for the light facts only.
  const timed24 = [...timed].sort((a, b) => a.time!.localeCompare(b.time!))
  const early = timed24.find((p) => p.time! >= '05:00')
  const amounts = new Map<number, number>()
  for (const p of bought) amounts.set(p.amountSen, (amounts.get(p.amountSen) ?? 0) + 1)
  const twin = [...amounts.entries()].sort(([a, n], [b, m]) => m - n || b - a)[0]
  const meals = timed.filter((p) => p.category === 'food')
  const mealTimes = ([['breakfast', '05:00', '11:00'], ['lunch', '11:00', '15:00'], ['tea time', '15:00', '18:00'], ['dinner', '18:00', '22:00']] as const)
    .map(([name, from, to]) => ({ name, count: meals.filter((p) => p.time! >= from && p.time! < to).length }))
    .sort((a, b) => b.count - a.count)
  const called = (words: RegExp) => bought.filter((p) => words.test(p.merchant))
  const steady = withData.length >= 2
    ? [...places.entries()].filter(([key, p]) => ['food', 'shopping', 'entertainment'].includes(p.rows[0]!.category) && key !== '(no note)' && before.every((m) => inMonth(m).some((x) => norm(x.merchant) === key))).sort(([, a], [, b]) => b.rows.length - a.rows.length)[0]?.[1]
    : undefined
  const moments = {
    coffee_stops: called(/coffee|kopi|espresso|\bcafe\b|\bkafe\b|latte/i).length,
    bakery_stops: called(/baker|pastry|donut|\bcakes?\b|\broti\b/i).length,
    shared_bills: now.filter((p) => p.shared).length,
    pets_sen: total(bought.filter((p) => /^pets?$/i.test(p.rawCategory))),
    learning_sen: total(bought.filter((p) => /^education$/i.test(p.rawCategory))),
    earliest: early && early.time! < '08:00' ? { time: early.time!, date: early.date, merchant: early.merchant } : null,
    same_amount: twin && twin[1] >= 4 ? { sen: twin[0], count: twin[1] } : null,
    exact_ringgit: { count: bought.filter((p) => p.amountSen % 100 === 0).length, of: bought.length },
    meal: meals.length >= 8 && mealTimes[0]!.count > mealTimes[1]!.count ? { ...mealTimes[0]!, of: meals.length } : null,
    regular_place: steady ? { merchant: steady.merchant, months: withData.length } : null,
  }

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
      .filter((c) => c.above_usual)
      .map((c) => ({
        id: `category:${c.category}`,
        title: `${c.category} ran above your usual two months running`,
        per_year_sen: c.repeated_excess_sen * 12,
        basis: `at least ${c.repeated_excess_sen} sen above usual in each of the last two months, if it happened every month`,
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
    moments,
  }
}

export type Habits = ReturnType<typeof habitsFor>
