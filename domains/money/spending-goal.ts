/**
 * A goal to keep one kind of spending under a limit each month, followed from real purchases. A month is
 * called under only when every day of it is known to be in and it was written down like other months:
 * what is missing is never money not spent. A running month is never called under. Pure, in sen.
 */
import { addMonths, lastDay } from '../../core/month.ts'
import { CATEGORIES, type Category } from './categories.ts'
import { USUAL, categoryUsual } from './usual.ts'

/** A limit set by this day counts for that month; later, from the next. */
export const SET_BY_DAY = 7
/** When usual months have this many times the entries of a month, its logging changed and it cannot be told (as in `food-days.ts`). */
const LOGGED_ALIKE = 1.5
/** Fewer earlier months than this cannot say how many entries are usual. */
const LEAST_TO_COMPARE = 3
/** A kind with this many entries in a usual month and none in this one was probably renamed. */
const USUAL_ENTRIES = 4
/** With fewer other entries than this in a usual month, they say too little alone and the kind itself is counted too. */
const ENOUGH_OTHERS = 8
/** The suggested limit is one this share of those months already kept. Our choice, not a published figure. */
const KEPT_ALREADY = 0.25
const ROUND_TO = 1000

export interface SpendRecord {
  /** Purchases without bills, refunds below zero, none after today. */
  purchases: { date: string; category: Category; amount_sen: number }[]
  /** The last day each month is known to be in. A month not in it is not known at all. */
  reached: Record<string, string>
  /** Full months by the rule `usual.ts` rests on, which allows a hand-made export a few quiet last days. */
  full: string[]
  /** The month recording began in too late to be whole. */
  half: string | null
}

export interface SpendingLink {
  kind: 'spending'
  category: Category
  limit_rm: number
  /** The day it began to be followed. */
  since?: string | undefined
  was?: { until: string; limit_rm: number }[] | undefined
  /** What was usual when it began, kept as it was. */
  before?: { usual_rm: number; months: number; from: string; to: string } | undefined
}

export interface SpendingMonth {
  month: string
  limit_sen: number
  /** Null when nothing of that month is on record. */
  spent_sen: number | null
  /** The last day that is in. */
  through: string | null
  state: 'under' | 'over' | 'unknown' | 'running'
}

export interface SpendingTrack {
  category: Category
  limit_sen: number
  /** The first month that counts. */
  from: string
  months: SpendingMonth[]
  /** The running month, once it counts. */
  now: SpendingMonth | null
  /** Ended months, by how they went. */
  under: number
  over: number
  unknown: number
  /** The day the running month went over, while it is. */
  over_since: string | null
  before: SpendingLink['before'] | null
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const sorted = (values: number[]) => values.toSorted((a, b) => a - b)
function median(values: number[]): number {
  const s = sorted(values)
  const half = s.length >> 1
  return s.length % 2 ? s[half]! : Math.round((s[half - 1]! + s[half]!) / 2)
}
/** Every day of it is in. Stricter than `full`: a goal is not met by days nobody wrote down. */
const isIn = (record: SpendRecord, month: string) => month !== record.half && record.reached[month] === `${month}-${lastDay(month)}`

/** The first month a goal set on a day can be judged for. */
export const firstMonth = (year: number, since: string | undefined): string => {
  const start = `${year}-01`
  if (!since) return start
  const month = since.slice(0, 7)
  const first = Number(since.slice(8)) <= SET_BY_DAY ? month : addMonths(month, 1)
  return first > start ? first : start
}

/** The limit a month is held to: one raised later in it does not save it. */
const limitIn = (link: SpendingLink, month: string) =>
  Math.round(((link.was ?? []).toSorted((a, b) => a.until.localeCompare(b.until)).find((w) => w.until > `${month}-0${SET_BY_DAY}`)?.limit_rm ?? link.limit_rm) * 100)

/** Entries of a month, of one kind or of every other. */
const entriesIn = (record: SpendRecord, month: string, category: Category, others = false) =>
  record.purchases.filter((p) => p.date.startsWith(`${month}-`) && p.amount_sen > 0 && (p.category === category) !== others).length

/**
 * Whether a month was written down like usual ones. The other kinds tell: fewer entries of this one is what the
 * goal is for. None at all where there are usually several is a kind renamed, or not written down.
 */
function loggedLike(record: SpendRecord, month: string, known: string[], category: Category): boolean {
  const own = (m: string) => entriesIn(record, m, category)
  const others = (m: string) => entriesIn(record, m, category, true)
  const enough = median(known.map(others)) >= ENOUGH_OTHERS
  const count = (m: string) => others(m) + (enough ? 0 : own(m))
  return count(month) * LOGGED_ALIKE >= median(known.map(count)) && (own(month) > 0 || median(known.map(own)) < USUAL_ENTRIES)
}

/** Compared with months from before the goal, so that logging less and less does not become the usual. */
function toldBy(record: SpendRecord, month: string, from: string, category: Category): boolean {
  const earlier = record.full.filter((m) => m < from)
  const known = (earlier.length >= LEAST_TO_COMPARE ? earlier : record.full.filter((m) => m < month)).slice(-USUAL.months)
  return known.length < LEAST_TO_COMPARE || loggedLike(record, month, known, category)
}

/** The day spending last went past the limit, or null while it is within it. */
function crossed(rows: SpendRecord['purchases'], limit: number): string | null {
  let total = 0
  let since: string | null = null
  for (const row of rows.toSorted((a, b) => a.date.localeCompare(b.date))) {
    total += row.amount_sen
    if (total <= limit) since = null
    else since ??= row.date
  }
  return since
}

export function spendingTrack(link: SpendingLink, { year, set_on }: { year: number; set_on?: string | undefined }, record: SpendRecord, today: string): SpendingTrack {
  const running = today.slice(0, 7)
  const from = firstMonth(year, link.since ?? set_on)
  const end = running < `${year}-12` ? running : `${year}-12`
  const months: SpendingMonth[] = []
  let over_since: string | null = null
  for (let month = from; month <= end; month = addMonths(month, 1)) {
    const limit_sen = limitIn(link, month)
    const through = record.reached[month] ?? null
    const rows = record.purchases.filter((p) => p.category === link.category && p.date.startsWith(`${month}-`))
    const spent_sen = through === null ? null : sum(rows.map((p) => p.amount_sen))
    const over = spent_sen !== null && spent_sen > limit_sen
    // Over is over even when some of a month is missing. Under needs all of it.
    const state = over ? 'over' : month === running ? 'running' : isIn(record, month) && toldBy(record, month, from, link.category) ? 'under' : 'unknown'
    if (month === running && over) over_since = crossed(rows, limit_sen)
    months.push({ month, limit_sen, spent_sen, through, state })
  }
  const ended = months.filter((m) => m.month < running)
  const count = (state: SpendingMonth['state']) => ended.filter((m) => m.state === state).length
  return {
    category: link.category,
    limit_sen: Math.round(link.limit_rm * 100),
    from,
    months,
    now: months.find((m) => m.month === running) ?? null,
    under: count('under'),
    over: count('over'),
    unknown: count('unknown'),
    over_since,
    before: link.before ?? null,
  }
}

export interface SpendingKind {
  category: Category
  /** What `usual.ts` calls usual now, or why it cannot: too few full months, or this kind is not in most of them. */
  usual: { usual_sen: number; months: number; from: string; to: string } | 'few_months' | 'rare'
  /** A limit below usual, and in how many of those months spending stayed within it. Null when none stands out. */
  suggested: { limit_sen: number; kept: number; of: number } | null
}

/** Each kind of spending, with its usual month and a limit already kept in some of them. */
export function spendingKinds(record: SpendRecord, today: string): SpendingKind[] {
  const spentIn = (month: string, category: Category) => sum(record.purchases.filter((p) => p.category === category && p.date.startsWith(`${month}-`)).map((p) => p.amount_sen))
  const full = record.full.map((month) => ({ month, categories: Object.fromEntries(CATEGORIES.map((c) => [c, spentIn(month, c)])) }))
  const { months, categories } = categoryUsual(today.slice(0, 7), {}, full)
  return CATEGORIES.map((category) => {
    const usual_sen = categories[category]?.usual_sen ?? 0
    if (usual_sen <= 0) return { category, usual: months.length < USUAL.from ? 'few_months' : 'rare', suggested: null }
    // A month hardly written down would suggest a limit nobody kept.
    const spent = months.filter((m) => loggedLike(record, m, months, category)).map((m) => spentIn(m, category))
    const level = sorted(spent)[Math.ceil(spent.length * KEPT_ALREADY) - 1] ?? 0
    const limit_sen = Math.ceil(level / ROUND_TO) * ROUND_TO
    return {
      category,
      usual: { usual_sen, months: months.length, from: months[0]!, to: months.at(-1)! },
      suggested: spent.length >= USUAL.from && limit_sen > 0 && limit_sen < usual_sen ? { limit_sen, kept: spent.filter((v) => v <= limit_sen).length, of: spent.length } : null,
    }
  })
}
