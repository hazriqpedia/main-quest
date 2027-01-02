/** Reads the records for the habits: every Belanja export and every read card statement. */
import { amountFor } from './assemble.ts'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { addMonths, isMonth, lastDay } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { markBills, markUnlogged } from './bill-match.ts'
import { isComplete } from './complete.ts'
import { categorize, type Categorized } from './categorize.ts'
import { habitsFor, type Habits } from './habits.ts'
import { parseBelanja } from './parse.ts'
import { readBelanjaSync } from './belanja-sync.ts'
import type { MonthSpend } from './usual.ts'
import { merchantRulesSchema, setupSchema, type ClosedMonth, type Commitment, type DraftMonth } from './schemas.ts'
import { readLines } from './statement-file.ts'

/** What was being paid in a month, going by its dates. One removed since may still have been paid then. */
export const plannedIn = (commitments: Commitment[], month: string) => commitments.filter((c) => !(c.ends && c.ends < month) && !(c.started && c.started > month))

/** Recording that began after this day of the month left the start of it out. */
const FIRST_DAYS = 7

/** The month recording began, when it began too late in it to be a whole month. */
export function halfMonth(purchases: { date: string }[]): string | null {
  const first = purchases.map((p) => p.date).sort()[0]
  return first && Number(first.slice(8)) > FIRST_DAYS ? first.slice(0, 7) : null
}

/** A closed month keeps its figures: a bill found only by a newer rule stays the purchase it was then. */
function asClosed(rows: Categorized[], month: ClosedMonth): Categorized[] {
  const leftOut = new Set(month.excluded_as_commitment.map((m) => m.merchant.toLowerCase()))
  return rows.map((row) => (row.commitmentId && !leftOut.has(row.merchant.toLowerCase()) ? { ...row, commitmentId: undefined } : row))
}

/**
 * Each export counts for its own month only, as it does when a month is worked out. With `planned`, a month
 * that was never entered here has its bills found from Planning; without, its rows are left as they are.
 */
export function purchasesOf(paths: DataPaths, months: (DraftMonth | ClosedMonth)[], planned?: Commitment[]): Categorized[] {
  if (!existsSync(paths.rawBelanja)) return []
  const rules = existsSync(paths.merchantRules) ? readJson(paths.merchantRules, merchantRulesSchema).rules : []
  return readdirSync(paths.rawBelanja)
    .filter((name) => name.endsWith('.csv') && isMonth(basename(name, '.csv')))
    .sort()
    .flatMap((name) => {
      const month = basename(name, '.csv')
      try {
        const rows = parseBelanja(readFileSync(paths.csv(month), 'utf8'))
          .filter((p) => p.date.startsWith(`${month}-`))
          .map((p) => categorize(p, rules))
        const entered = months.find((m) => m.month === month)
        if (entered?.status === 'closed') return asClosed(markBills(rows, entered.commitments), entered)
        if (entered || !planned) return markBills(rows, entered?.commitments ?? [])
        return markUnlogged(rows, plannedIn(planned, month).map((c) => ({ id: c.id, name: c.name, amount_sen: Math.round(amountFor(c, month) * 100), variable: c.variable })))
      } catch {
        // A file that cannot be read is reported when its month is worked out; here it only costs the comparison.
        return []
      }
    })
}

const dayBefore = (date: string) => new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10)

/** How far a month's purchases go. A sync made during its last day counts that day only once it is over. */
export function reachOf(paths: DataPaths, month: string, last: string): string {
  let sync: ReturnType<typeof readBelanjaSync> = null
  try {
    sync = readBelanjaSync(paths, month)
  } catch {
    // A broken note is no note: the purchases themselves still say how far they go.
  }
  if (sync) return new Date(sync.synced_on).toLocaleDateString('en-CA') > sync.through ? sync.through : dayBefore(sync.through)
  return isComplete({ month, status: 'draft', spending: { recorded_to: last } }) ? `${month}-${lastDay(month)}` : last
}

/**
 * The months whose purchases are all in, and so can say what is usual: not the one recording began in
 * too late, and each synced through its last day or exported to near it.
 */
export function fullMonths(paths: DataPaths, purchases: Categorized[]): string[] {
  const half = halfMonth(purchases)
  return [...new Set(purchases.map((p) => p.date.slice(0, 7)))].sort().filter((month) => {
    if (month === half) return false
    const through = readBelanjaSync(paths, month)?.through
    const last = purchases.filter((p) => p.date.startsWith(month)).map((p) => p.date).sort().at(-1)!
    return isComplete({ month, status: 'draft', ...(through ? { belanja_sync: { through, month_ended: true } } : {}), spending: { recorded_to: last } })
  })
}

/** Purchases by kind of each complete month, bills left out. */
export function fullSpending(paths: DataPaths, months: (DraftMonth | ClosedMonth)[], planned: Commitment[]): MonthSpend[] {
  const purchases = purchasesOf(paths, months, planned)
  return fullMonths(paths, purchases).map((month) => {
    const categories: Record<string, number> = {}
    for (const p of purchases) if (!p.commitmentId && p.date.startsWith(`${month}-`)) categories[p.category] = (categories[p.category] ?? 0) + p.amountSen
    return { month, categories }
  })
}

/** The habits of each month given, from one reading of the records. `months` is every month known. */
export function loadHabits(paths: DataPaths, months: (DraftMonth | ClosedMonth)[]): Record<string, Habits> {
  if (!existsSync(paths.setup)) return {}
  const setup = readJson(paths.setup, setupSchema)
  const all = purchasesOf(paths, months, setup.commitments)
  // An older month brought in for comparison is no use as a "usual" when half of it is missing.
  const half = halfMonth(all)
  const purchases = half && !months.some((m) => m.month === half) ? all.filter((p) => !p.date.startsWith(half)) : all
  const known = [...setup.commitments.map((c) => c.name), ...(setup.savings_plan ?? []).map((s) => s.name), ...setup.cards.map((c) => c.name)]
  const full = fullMonths(paths, all)
  const list = [...months].sort((a, b) => a.month.localeCompare(b.month))
  const summary = list.map((m) => ({ month: m.month, income_sen: m.totals.income_sen, spend_sen: m.totals.spend_sen, saved_pct: m.shares?.saved_pct ?? null }))

  const result: Record<string, Habits> = {}
  for (const entry of list) {
    const { month } = entry
    const statements = Array.from({ length: 13 }, (_, i) => addMonths(month, -i)).flatMap((m) =>
      setup.cards.flatMap((card) => {
        const read = readLines(paths, m, card.id)
        return read ? [{ month: m, card: card.id, lines: read.lines }] : []
      }),
    )
    result[month] = habitsFor({ month, purchases, statements, months: summary, known, saved_target_pct: setup.budget.savings, running: !isComplete(entry), full })
  }
  return result
}
