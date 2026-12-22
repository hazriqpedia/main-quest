/** Read-only: this module never writes to the data folder. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from '../../core/files.ts'
import { narrativeSchema } from '../../core/schemas.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { fillFun, funFacts } from '../../domains/money/funfacts.ts'
import { loadHabits } from '../../domains/money/habits-file.ts'
import { transfersFrom } from '../../domains/money/accounts.ts'
import { monthLogs, preview, scoreSettings } from '../../domains/money/pipeline.ts'
import { scoreMonths, type ScoreView } from '../../domains/money/score.ts'
import type { RegularPayments } from '../../domains/money/regular.ts'
import { regularFor, statementsOf, type CardStatement } from '../../domains/money/statement-file.ts'
import { accountsFileSchema, closedMonthSchema, setupSchema, yearViewSchema } from '../../domains/money/schemas.ts'
import { yearForReview } from '../../domains/money/year.ts'
import { storyOf } from '../../domains/money/story.ts'
import type { Story } from '../../domains/money/story.ts'
import type { Advice, FunLine, MonthView, YearCard } from '../shared.ts'
import { versionOf } from './records.ts'

const monthsIn = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((name) => name.endsWith('.json') && isMonth(name.slice(0, -5)))
        .map((name) => name.slice(0, -5))
    : []

/** One year's sums with Claude's view of it, if one was written. A view that cannot be read is reported, not fatal. */
export function yearCard(paths: DataPaths, facts: ReturnType<typeof yearForReview>, problems: string[]): YearCard {
  let view: YearCard['view'] = null
  try {
    if (existsSync(paths.yearView(facts.year))) view = readJson(paths.yearView(facts.year), yearViewSchema)
  } catch (error) {
    problems.push((error as Error).message)
  }
  return {
    year: facts.year,
    months_closed: facts.months_closed,
    partial: facts.partial,
    income_sen: facts.totals.income_sen,
    saved_sen: facts.totals.saved_sen,
    saved_pct: facts.totals.saved_pct,
    view,
    outdated: view !== null && view.based_on !== facts.based_on,
  }
}

/** Closed months as saved, and a fresh preview of any entered month that is still open. */
export function loadMonths(paths: DataPaths, now = new Date()): {
  fun: Record<string, FunLine[]>
  years: Record<string, YearCard>
  months: MonthView[]
  stories: Record<string, Story>
  advice: Record<string, Advice>
  /** Of the shop rules file, to save categories against. */
  rules_version: string | null
  problems: string[]
  statements: Record<string, CardStatement[]>
  regular: Record<string, RegularPayments>
  scores: Record<string, ScoreView>
  score_run: ReturnType<typeof scoreMonths>['run'] | null
} {
  const months: MonthView[] = []
  const problems: string[] = []
  const closed = new Set(monthsIn(paths.months))

  for (const month of new Set([...closed, ...monthsIn(paths.logs)])) {
    try {
      months.push(
        closed.has(month)
          ? readJson(join(paths.months, `${month}.json`), closedMonthSchema)
          : preview(paths, month),
      )
    } catch (error) {
      // A broken closed file is reported, never replaced by a preview of the record.
      problems.push((error as Error).message)
    }
  }

  months.sort((a, b) => a.month.localeCompare(b.month))
  const advice: Record<string, Advice> = {}
  for (const view of months) {
    try {
      if (view.status === 'closed') advice[view.month] = { narrative: view.narrative, outdated: false }
      else if (existsSync(paths.narrative(view.month))) {
        const narrative = readJson(paths.narrative(view.month), narrativeSchema)
        advice[view.month] = { narrative, outdated: narrative.based_on !== view.fingerprint }
      }
    } catch (error) {
      problems.push((error as Error).message)
    }
  }

  const statements: Record<string, CardStatement[]> = {}
  for (const { month } of months) {
    try {
      statements[month] = statementsOf(paths, month)
    } catch (error) {
      problems.push((error as Error).message)
    }
  }

  let regular: Record<string, RegularPayments> = {}
  try {
    regular = regularFor(paths, months.map((m) => m.month))
  } catch (error) {
    problems.push((error as Error).message)
  }

  // Light facts: the ones Claude chose with its quips, else a few picked for today.
  const fun: Record<string, FunLine[]> = {}
  try {
    const seed = now.toLocaleDateString('en-CA')
    const habits = loadHabits(paths, months)
    for (const { month } of months) {
      // What the most important point is worth a year: the figure comes from the habits, never from the text.
      const ref = advice[month]?.narrative.top?.ref
      const size = ref ? habits[month]?.opportunities.find((o) => o.id === ref)?.per_year_sen : undefined
      if (size !== undefined) advice[month]!.top_per_year_sen = size
      const candidates = habits[month] ? funFacts(habits[month]!) : []
      const chosen = advice[month]?.narrative.fun ?? []
      const written = chosen.flatMap((c) => {
        const fact = candidates.find((f) => f.id === c.id)
        return fact ? [{ ...fact, ...(c.quip ? { quip: c.quip } : {}) }] : []
      })
      // A closed month keeps one set for good; an open one changes from day to day.
      fun[month] = fillFun(written, candidates, months.find((m) => m.month === month)!.status === 'closed' ? month : `${seed}${month}`)
    }
  } catch (error) {
    problems.push((error as Error).message)
  }

  // Each year with enough closed months to look back on, with Claude's view of it if one was written.
  const years: Record<string, YearCard> = {}
  const closedOnly = months.filter((m): m is Extract<MonthView, { status: 'closed' }> => m.status === 'closed')
  for (const year of new Set(closedOnly.map((m) => Number(m.month.slice(0, 4))))) {
    const facts = yearForReview(year, closedOnly)
    if (!facts.enough) continue
    years[year] = yearCard(paths, facts, problems)
  }

  // How each month went, with what changed since the month before. Without savings records it is scored on the month alone.
  let scored: ReturnType<typeof scoreMonths> | null = null
  try {
    const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
    const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
    scored = scoreMonths(months, accounts, transfersFrom(monthLogs(paths), setup), scoreSettings(paths))
  } catch (error) {
    problems.push((error as Error).message)
  }

  return {
    fun,
    years,
    scores: scored?.views ?? {},
    score_run: scored?.run ?? null,
    statements,
    regular,
    months,
    stories: Object.fromEntries(months.map((m) => [m.month, storyOf(m)])),
    advice,
    rules_version: versionOf(paths.merchantRules),
    problems,
  }
}
