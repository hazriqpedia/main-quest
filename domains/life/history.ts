/**
 * Everything on record that helps plan a year: each earlier year side by side (goals, how they
 * ended, money, health, wins, what Claude said then), goals that came back year after year, and
 * the worked-out facts files for money and life. Scripts do the sums; Claude only reads.
 */
import { existsSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'
import type { DataPaths } from '../../core/paths.ts'
import { startYear } from '../../core/month.ts'
import { closedMonths, facts as monthFacts, savingsFacts, writeCreditFacts, writeLoansFacts, writePlanFacts, writeTaxFacts, writeYearFacts } from '../money/pipeline.ts'
import { goalKey, learningDone, type YearGoals } from './goals.ts'
import type { Life } from './schemas.ts'

const quietly = <T>(run: () => T): T | null => {
  try {
    return run()
  } catch {
    return null
  }
}

/** The text fields of a view file, whatever its kind: enough to know what was said then. */
function saidIn(path: string) {
  const view = quietly(() => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>) : null))
  if (!view) return null
  const goals = view.goals as Record<string, unknown> | undefined
  const from = goals ?? view
  return { written_on: view.written_on ?? null, summary: from.summary ?? null, next: from.next ?? null }
}

/** Goals that share a name across years, with how each year ended. */
export function goalThreads(life: Pick<Life, 'goals'>, before: number) {
  const threads = new Map<string, Life['goals']>()
  for (const goal of life.goals.filter((g) => g.year < before)) {
    const key = goalKey(goal).trim().toLowerCase()
    threads.set(key, [...(threads.get(key) ?? []), goal])
  }
  return [...threads.values()].map((goals) => {
    const years = goals.toSorted((a, b) => a.year - b.year)
    const last = years.at(-1)!
    return {
      title: last.title,
      area: last.area,
      finished_in: years.find((g) => g.done)?.year ?? null,
      years_unfinished: years.filter((g) => !g.done).length,
      years: years.map((g) => ({
        year: g.year,
        done: g.done,
        let_go: g.let_go ?? false,
        someday: g.someday ?? false,
        why: g.why ?? null,
        first_step: g.first_step ?? null,
        slipped: g.slipped ?? null,
        steps_done: (g.steps ?? []).filter((s) => s.done_on).length,
      })),
    }
  })
}

export function planHistory(
  paths: DataPaths,
  year: number,
  now: Date,
  records: {
    life: Life
    today: string
    years: YearGoals[]
    snapshots: unknown[]
    weigh_ins: { date: string; kg: number }[]
  },
) {
  const { life, today, years, snapshots, weigh_ins } = records
  const closed = quietly(() => closedMonths(paths)) ?? []
  const month = today.slice(0, 7)
  const thisYear = Number(today.slice(0, 4))

  const known = new Set<number>([
    ...life.goals.map((g) => g.year),
    ...life.happened.map((h) => h.year),
    ...life.themes.map((t) => t.year),
    ...life.wins.map((w) => Number(w.date.slice(0, 4))),
    ...closed.map((m) => Number(m.month.slice(0, 4))),
    ...weigh_ins.map((w) => Number(w.date.slice(0, 4))),
  ])

  const every_year = [...known]
    .filter((y) => y < year)
    .sort((a, b) => a - b)
    .map((y) => {
      const at = years.findIndex((entry) => entry.year === y)
      const entry = years[at]
      const weights = weigh_ins.filter((w) => w.date.startsWith(`${y}-`))
      const money = closed.some((m) => m.month.startsWith(`${y}-`)) ? quietly(() => writeYearFacts(paths, y)) : null
      return {
        year: y,
        theme: life.themes.find((t) => t.year === y)?.text ?? null,
        done: entry?.done ?? 0,
        total: entry?.total ?? 0,
        put_in_someday: entry?.set_aside ?? 0,
        goals: (entry?.goals ?? []).map((g) => ({
          title: g.title,
          area: g.area,
          done: g.done,
          done_on: g.done_on ?? null,
          let_go: g.let_go ?? false,
          carried_from: g.carried_from ?? null,
          why: g.why ?? null,
          first_step: g.first_step ?? null,
          /** What was done, with dates, and what was left. `from: claude` was taken from a plan of yours. */
          steps: g.steps ?? [],
          slipped: g.slipped ?? null,
          progress: g.progress,
        })),
        happened: (entry?.happened ?? []).map((h) => h.text),
        wins: life.wins.filter((w) => w.date.startsWith(`${y}-`)).map((w) => w.text),
        learning_finished: learningDone(life).filter((l) => l.done_on.startsWith(`${y}-`)).map((l) => l.title),
        that_year: snapshots[at] ?? null,
        money: money && { months_closed: money.months_closed, totals: money.totals, score: money.score },
        weight: weights.length ? { first_kg: weights[0]!.kg, last_kg: weights.at(-1)!.kg } : null,
        said_then: { goals: saidIn(paths.lifeYearView(y)), money_year: saidIn(paths.yearView(y)) },
      }
    })

  // Worked out fresh, so none of them is stale; one that cannot be is simply not listed.
  quietly(() => savingsFacts(paths, now))
  quietly(() => writePlanFacts(paths, now))
  quietly(() => writeLoansFacts(paths, now))
  quietly(() => writeCreditFacts(paths, now))
  quietly(() => writeTaxFacts(paths, thisYear, now))
  quietly(() => monthFacts(paths, month, now))

  const listed = (files: [string, string][]) =>
    files.filter(([path]) => existsSync(path)).map(([path, holds]) => ({ file: relative(paths.base, path), holds }))

  return {
    every_year,
    goal_threads: goalThreads(life, year),
    /** Read every one of these: they are the rest of what is on record. */
    read_too: listed([
      [paths.lifeFacts, 'this year: goals with numbers, readiness if pay stopped, habits, weight, work and skills, money this month'],
      [paths.savingsFacts, 'savings, net worth, safety money, Hajj, money health score, each account'],
      [paths.planFacts, 'the monthly plan beside what really happened'],
      [paths.loansFacts, 'loans and instalments, and when money is freed'],
      [paths.creditFacts, 'credit report figures'],
      [paths.taxFacts(thisYear), 'tax reliefs used and room left'],
      [paths.facts(month), 'this month in detail'],
      [paths.habitsFacts, 'how money is really spent'],
      [paths.profile, 'work history, education, skills'],
      [paths.goals, 'dates ahead'],
    ]),
    /** What earlier reviews told them: agree, or say why not. */
    advice_so_far: listed(
      [
        [paths.lifeView, 'goals, career and health'],
        [paths.savingsView, 'savings'],
        [paths.planView, 'the monthly plan'],
        [paths.loansView, 'loans'],
        [paths.creditView, 'credit'],
        [paths.taxView(thisYear), 'tax'],
      ],
    ),
    starting_now: startYear(today) === year,
  }
}
