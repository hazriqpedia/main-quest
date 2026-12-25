/** The years side by side: one column a year, each row shaded against its own lowest and highest. Pure. */
import { moreThanSteps, type ActivityDay } from './activity.ts'
import type { YearGoals } from './goals.ts'
import { NIGHTS_FROM, nightsOf, type Pay } from './life-year.ts'
import type { WeighIn } from './weight.ts'

const MOST_YEARS = 10
/** Fewer recorded months than this and a year is shown, but not compared. */
const MONTHS_FROM = 6

export interface YearCell {
  value: number | null
  /** 0 when it is not compared; 1 to 4, brighter the closer to the highest of its row. */
  shade: number
  /** Why it is not compared. */
  mark: 'thin' | 'stale' | null
}
export interface YearRow {
  id: 'pay' | 'put_by' | 'sleep' | 'walking' | 'weight'
  cells: YearCell[]
}
export interface YearsTable {
  years: number[]
  rows: YearRow[]
  goals: { done: number; total: number }[]
  jobs: (string | null)[]
}

export interface Money {
  unit: 'RM' | 'g'
  series: { month: string; balance: number }[]
  history: { date: string }[]
}

/** Money put by at the end of a year, and whether most of it was last looked at in an earlier year. */
export function putBy(accounts: Money[], year: number, today: string): { sen: number; stale: boolean } | null {
  const end = `${year}-12` < today.slice(0, 7) ? `${year}-12` : today.slice(0, 7)
  if (!end.startsWith(String(year))) return null
  const held = accounts.filter((a) => a.unit === 'RM').flatMap((a) => {
    const point = a.series.filter((p) => p.month <= end).at(-1)
    return point ? [{ sen: point.balance, looked: a.history.some((h) => h.date.startsWith(`${year}-`)) }] : []
  })
  const sen = held.reduce((total, h) => total + h.sen, 0)
  // Nothing looked at all year is a figure from another year, not this one.
  if (sen <= 0 || !held.some((h) => h.looked)) return null
  const old = held.filter((h) => !h.looked).reduce((total, h) => total + h.sen, 0)
  return { sen, stale: old * 2 > sen }
}

function shaded(cells: Omit<YearCell, 'shade'>[]): YearCell[] {
  const fair = cells.flatMap((c) => (c.value !== null && c.mark === null ? [c.value] : []))
  const [low, high] = [Math.min(...fair), Math.max(...fair)]
  return cells.map((c) => ({ ...c, shade: c.value === null || c.mark !== null || fair.length < 3 || high === low ? 0 : 1 + Math.min(3, Math.floor(((c.value - low) / (high - low)) * 4)) }))
}

export function yearsTable(input: {
  today: string
  days: ActivityDay[]
  weigh_ins: WeighIn[]
  pay: Pay[]
  accounts: Money[]
  goals: Pick<YearGoals, 'year' | 'done' | 'total'>[]
  career: { from: string; to?: string; employer: string }[]
}): YearsTable | null {
  const now = Number(input.today.slice(0, 4))
  // A phone counts steps for years before anything else was recorded; those are not years of records.
  const days = input.days.filter(moreThanSteps)
  const known = [...days.map((d) => d.date), ...input.weigh_ins.map((w) => w.date), ...input.accounts.flatMap((a) => a.history.map((h) => h.date))].map((d) => Number(d.slice(0, 4)))
  known.push(...input.goals.filter((g) => g.total > 0).map((g) => g.year))
  const first = Math.max(Math.min(now, ...known), now - MOST_YEARS + 1)
  const years = Array.from({ length: now - first + 1 }, (_, i) => first + i)
  if (years.length < 2) return null

  const pay = [...input.pay].sort((a, b) => a.from.localeCompare(b.from))
  const nights = nightsOf(days)
  const monthsWith = (dates: string[], from: number) => {
    const count = new Map<string, number>()
    for (const d of dates) count.set(d.slice(0, 7), (count.get(d.slice(0, 7)) ?? 0) + 1)
    return new Set([...count].filter(([, n]) => n >= from).map(([month]) => month))
  }
  const row = (id: YearRow['id'], of: (year: number) => Omit<YearCell, 'shade'>): YearRow => ({ id, cells: shaded(years.map(of)) })
  const none = { value: null, mark: null }

  const rows = [
    row('pay', (y) => {
      const paid = pay.filter((p) => p.from <= `${y}-12` && p.from <= input.today.slice(0, 7)).at(-1)
      return paid ? { value: Math.round(paid.net_rm * 100), mark: null } : none
    }),
    row('put_by', (y) => {
      const held = putBy(input.accounts, y, input.today)
      return held ? { value: held.sen, mark: held.stale ? 'stale' : null } : none
    }),
    row('sleep', (y) => {
      const own = nights.filter((n) => n.date.startsWith(`${y}-`))
      if (own.length < NIGHTS_FROM) return none
      const full = monthsWith(own.map((n) => n.date), NIGHTS_FROM)
      // The same nights as the figure at the top of the page: those of months with enough of them.
      const counted = full.size ? own.filter((n) => full.has(n.date.slice(0, 7))) : own
      return { value: Math.round((counted.reduce((t, n) => t + n.min, 0) / counted.length / 60) * 100) / 100, mark: full.size < MONTHS_FROM ? 'thin' : null }
    }),
    row('walking', (y) => {
      const own = days.filter((d) => d.date.startsWith(`${y}-`))
      const months = new Set(own.map((d) => d.date.slice(0, 7))).size
      if (!months) return none
      return { value: Math.round(own.reduce((t, d) => t + (d.walk_min ?? 0), 0) / months), mark: months < MONTHS_FROM ? 'thin' : null }
    }),
    row('weight', (y) => ({ value: input.weigh_ins.filter((w) => w.date.startsWith(`${y}-`)).at(-1)?.kg ?? null, mark: null })),
  ].filter((r) => r.cells.some((c) => c.value !== null))
  if (rows.length === 0) return null

  return {
    years,
    rows,
    goals: years.map((y) => {
      const own = input.goals.find((g) => g.year === y)
      return { done: own?.done ?? 0, total: own?.total ?? 0 }
    }),
    // The one held at the end of the year, or now.
    jobs: years.map((y) => {
      const end = y === now ? input.today.slice(0, 7) : `${y}-12`
      return input.career.filter((j) => j.from <= end && (!j.to || j.to > end)).at(-1)?.employer ?? null
    }),
  }
}
