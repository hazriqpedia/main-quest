/**
 * What is usual for each kind of spending, and whether it has really gone up. Pure. Money is integer sen.
 *
 * Usual is the middle of up to twelve earlier months whose records are complete. Spending swings from month
 * to month, so one high month is not news: a kind is "above usual" only after two in a row, each well past
 * the ordinary swing. The method and how often it is wrong: docs/data-science.md section 3.
 */
import { addMonths } from '../../core/month.ts'

export const USUAL = {
  /** Fewer complete months than this and nothing is judged. */
  from: 6,
  months: 12,
  /** How far past the ordinary swing, measured on a log scale so a doubling counts the same at any size. */
  spreads: 2,
  /** A kind that never moves still gets this much room. */
  floor: 0.15,
  overSen: 5000,
}

export interface MonthSpend {
  month: string
  categories: Record<string, number>
}

export interface KindUsual {
  usual_sen: number
  above: boolean
  /** The smaller of the two months' amounts over usual: what has repeated. Zero unless above. */
  excess_sen: number
}

export interface CategoryUsual {
  /** The complete months it rests on. */
  months: string[]
  /** Empty under `USUAL.from` months. */
  categories: Record<string, KindUsual>
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2
}
const log = (sen: number) => Math.log(Math.max(sen, 1))

/** What the shops usually get in a month, all kinds together, or null under `USUAL.from` complete months. */
export function shopUsual(month: string, full: MonthSpend[]): { sen: number; months: number } | null {
  const past = full.filter((m) => m.month < month).sort((a, b) => a.month.localeCompare(b.month)).slice(-USUAL.months)
  if (past.length < USUAL.from) return null
  return { sen: Math.round(median(past.map((m) => Object.values(m.categories).reduce((total, sen) => total + sen, 0)))), months: past.length }
}

/** How a kind's months have gone: the middle one, and whether an amount is well past its ordinary swing. */
function swing(values: number[]) {
  const usual = Math.round(median(values))
  const middle = median(values.map(log))
  const spread = Math.max(1.4826 * median(values.map((v) => Math.abs(log(v) - middle))), USUAL.floor)
  const high = (sen: number) => usual > 0 && sen - usual > USUAL.overSen && log(sen) > log(usual) + USUAL.spreads * spread
  return { usual, high }
}

/**
 * The kind furthest past what it usually takes in a whole month, on one month alone. It fires by chance in
 * about a quarter of months, so it is only ever said as a fact, never as “above usual”.
 */
export function pastUsual(month: string, current: Record<string, number>, full: MonthSpend[]) {
  const past = full.filter((m) => m.month < month).sort((a, b) => a.month.localeCompare(b.month)).slice(-USUAL.months)
  if (past.length < USUAL.from) return null
  const found = Object.entries(current).flatMap(([category, now_sen]) => {
    const { usual, high } = swing(past.map((m) => m.categories[category] ?? 0))
    return high(now_sen) ? [{ category, now_sen, usual_sen: usual, months: past.length }] : []
  })
  return found.sort((a, b) => b.now_sen - b.usual_sen - (a.now_sen - a.usual_sen))[0] ?? null
}

/** `full` is every month with complete records; only those before `month` are read. */
export function categoryUsual(month: string, current: Record<string, number>, full: MonthSpend[]): CategoryUsual {
  const past = full.filter((m) => m.month < month).sort((a, b) => a.month.localeCompare(b.month)).slice(-USUAL.months)
  const months = past.map((m) => m.month)
  if (past.length < USUAL.from) return { months, categories: {} }
  const previous = past.find((m) => m.month === addMonths(month, -1))

  const names = new Set([...Object.keys(current), ...past.flatMap((m) => Object.keys(m.categories))])
  const categories = [...names].map((name): [string, KindUsual] => {
    const values = past.map((m) => m.categories[name] ?? 0)
    const { usual, high } = swing(values)
    const now = current[name] ?? 0
    const last = previous?.categories[name] ?? 0
    const above = previous !== undefined && high(now) && high(last)
    return [name, { usual_sen: usual, above, excess_sen: above ? Math.min(now, last) - usual : 0 }]
  })
  return { months, categories: Object.fromEntries(categories) }
}
