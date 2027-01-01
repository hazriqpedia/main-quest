/** Read-only: this module never writes to the data folder. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from '../../core/files.ts'
import { lastSuggestions, type LastSuggestion } from '../../domains/money/suggestions-file.ts'
import { narrativeSchema } from '../../core/schemas.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { fillFun, funFacts } from '../../domains/money/funfacts.ts'
import { loadHabits } from '../../domains/money/habits-file.ts'
import { transfersFrom } from '../../domains/money/accounts.ts'
import { monthLogs, preview, scoreSettings, yearBuying } from '../../domains/money/pipeline.ts'
import { scoreMonths, type ScoreView } from '../../domains/money/score.ts'
import { categoryUsual } from '../../domains/money/usual.ts'
import type { RegularPayments } from '../../domains/money/regular.ts'
import type { Check } from '../../domains/money/checks.ts'
import { checksOf } from '../../domains/money/checks-file.ts'
import { regularFor, statementsOf, type CardStatement } from '../../domains/money/statement-file.ts'
import { accountsFileSchema, closedMonthSchema, setupSchema, snapshotSchema, yearViewSchema } from '../../domains/money/schemas.ts'
import { yearForReview } from '../../domains/money/year.ts'
import { everydayOf } from '../../domains/money/everyday.ts'
import { storyOf } from '../../domains/money/story.ts'
import { addMonths } from '../../core/month.ts'
import { aheadFor } from '../../domains/money/ahead-file.ts'
import type { Ahead } from '../../domains/money/ahead.ts'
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

/** How far on an empty month still says what it can hold. */
const MONTHS_AHEAD = 6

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
  checks: Record<string, Check[]>
  last_suggestions: Record<string, LastSuggestion[]>
  /** By month: what the user noted about it. */
  notes: Record<string, string>
  /** By page month: what a month has to spend and what to hold it to. */
  ahead: Record<string, Ahead>
  /** This month, when purchases are in but its payments are not started. Never one of `months`. */
  opening?: MonthView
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

  // A closed month is settled: its lists are still there, but it asks for nothing.
  const checks: Record<string, Check[]> = {}
  for (const { month, status } of months) {
    if (status === 'closed') continue
    try {
      const found = checksOf(paths, month, statements[month] ?? [], regular[month] ?? null)
      if (found.length) checks[month] = found
    } catch (error) {
      problems.push((error as Error).message)
    }
  }

  // Asked while the month is open: after that its review is written.
  const last_suggestions: Record<string, LastSuggestion[]> = {}
  for (const { month, status } of months) {
    if (status === 'closed') continue
    try {
      const asked = lastSuggestions(paths, month)
      if (asked.length) last_suggestions[month] = asked
    } catch (error) {
      problems.push((error as Error).message)
    }
  }

  const notes: Record<string, string> = {}
  try {
    for (const log of monthLogs(paths)) if (log.notes) notes[log.month] = log.notes
  } catch {
    // A broken entry is already reported where its month is read.
  }

  // What was planned for everyday spending: as it stood when a month was closed, and today's plan for an open one.
  const planned: Record<string, number> = {}
  for (const { month, status } of months) {
    try {
      const file = status === 'closed' ? paths.snapshot(month) : paths.setup
      if (!existsSync(file)) continue
      const everyday = status === 'closed' ? (readJson(file, snapshotSchema).everyday ?? []) : everydayOf(readJson(file, setupSchema), month)
      planned[month] = everyday.reduce((sum, e) => sum + Math.round(e.amount_rm * 100), 0)
    } catch {
      // The month is still told, only without its plan.
    }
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
    let basis: unknown = null
    try {
      basis = yearBuying(paths, year, now, months).basis
    } catch (error) {
      problems.push((error as Error).message)
    }
    const facts = yearForReview(year, closedOnly, basis)
    if (!facts.enough) continue
    years[year] = yearCard(paths, facts, problems)
  }

  // How each month went, with what changed since the month before. Without savings records it is scored on the month alone.
  let scored: ReturnType<typeof scoreMonths> | null = null
  try {
    const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
    const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
    const settings = scoreSettings(paths)
    scored = scoreMonths(months, accounts, transfersFrom(monthLogs(paths), setup), settings)
    // Months closed before usual by kind was saved are compared the same way, so the page has one "usual".
    months.forEach((m, i) => {
      if (!m.category_usual) months[i] = { ...m, category_usual: categoryUsual(m.month, m.variable_by_category_sen, settings.full) }
    })
  } catch (error) {
    problems.push((error as Error).message)
  }

  // Looking ahead: the latest finished month's page is about this one, and this month or a later one with nothing entered is about itself.
  const ahead: Record<string, Ahead> = {}
  let opening: MonthView | undefined
  try {
    const current = now.toLocaleDateString('en-CA').slice(0, 7)
    const byMonth = new Map(months.map((m) => [m.month, m]))
    const before = months.filter((m) => m.month < current || (m.month === current && m.status === 'closed')).at(-1)
    const pages: [page: string, about: string][] = []
    // Only the latest finished month looks ahead: an older one's next month has already happened.
    if (before && before.month >= addMonths(current, -1)) pages.push([before.month, addMonths(before.month, 1)])
    for (let i = 0; i <= MONTHS_AHEAD; i++) {
      const month = addMonths(current, i)
      if (before?.month !== month) pages.push([month, month])
    }
    if (existsSync(paths.setup)) {
      const full = scoreSettings(paths).full
      for (const [page, about] of pages) {
        const record = byMonth.get(about)
        const view = record ?? preview(paths, about, now)
        // Running once something is in it, entered here or bought according to Belanja: before that there is only the plan.
        const bought = page === current && !record && view.totals.transaction_count > 0
        if (bought && view.status === 'draft') opening = view
        const running = bought || (page === current && record?.status === 'draft') ? { today: now.toLocaleDateString('en-CA'), full } : undefined
        ahead[page] = aheadFor(paths, view, before && before.month < about ? before : undefined, before && advice[before.month]?.narrative.top?.ref, running)
      }
    }
  } catch (error) {
    problems.push((error as Error).message)
  }

  return {
    ahead,
    ...(opening ? { opening } : {}),
    fun,
    years,
    scores: scored?.views ?? {},
    score_run: scored?.run ?? null,
    statements,
    regular,
    checks,
    last_suggestions,
    notes,
    months,
    stories: Object.fromEntries(months.map((m, i) => [m.month, storyOf(m, months[i - 1], planned[m.month])])),
    advice,
    rules_version: versionOf(paths.merchantRules),
    problems,
  }
}
