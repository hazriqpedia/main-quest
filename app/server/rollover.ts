/** Starting a new year. Looking writes nothing; applying writes only the items that were chosen. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import { lookBackYear } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema } from '../../core/schemas.ts'
import { applyRollover, planRollover, type CarryChoices, type RolloverInput } from '../../domains/home/rollover.ts'
import { MAX_OPEN_GOALS, openGoals } from '../../domains/life/goals.ts'
import { lifeOverview, readLifeFile } from '../../domains/life/pipeline.ts'
import { PUBLIC } from '../../domains/money/benchmarks.ts'
import { savings } from '../../domains/money/pipeline.ts'
import { accountsFileSchema, setupSchema } from '../../domains/money/schemas.ts'
import type { RolloverData } from '../shared.ts'
import { RequestError, save, versionOf } from './records.ts'

/** The records as they are now, and what the app knows of the year's end. */
function gather(paths: DataPaths, year: number | undefined, now: Date): RolloverInput {
  const overview = lifeOverview(paths, now)
  const { today } = overview
  const ending = year ?? lookBackYear(today) ?? Number(today.slice(0, 4))
  const money = savings(paths, now)
  const at = `${ending}-12`
  const balance = (id: string) => money.overview.accounts.find((a) => a.id === id)?.series.filter((p) => p.month <= at).at(-1)?.balance ?? null
  return {
    year: ending,
    today,
    life: readLifeFile(paths),
    yearGoals: overview.years.find((y) => y.year === ending)?.goals ?? [],
    events: existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema).events : [],
    accounts: existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : [],
    held: balance,
    commitments: existsSync(paths.setup) ? readJson(paths.setup, setupSchema).commitments : [],
    public: { as_of: PUBLIC.as_of, tax_year: PUBLIC.tax.year },
  }
}

export function readRollover(paths: DataPaths, year?: number, now = new Date()): RolloverData {
  const input = gather(paths, year, now)
  return { ...planRollover(input), finished: input.yearGoals.filter((g) => g.done).map((g) => g.title), today: input.today }
}

/** How each carried goal goes over: to Someday or not, and why it slipped. Anything else is refused. */
function carryChoices(value: unknown): CarryChoices {
  if (value === undefined) return {}
  const bad = () => new RequestError(400, 'Say what happens to each goal (goals): at most one of someday, done or let_go, and why it slipped in at most 200 letters.')
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw bad()
  const choices: CarryChoices = {}
  for (const [id, choice] of Object.entries(value)) {
    if (typeof choice !== 'object' || choice === null || Array.isArray(choice)) throw bad()
    const { someday, done, let_go, slipped, ...rest } = choice as Record<string, unknown>
    if (Object.keys(rest).length > 0) throw bad()
    if ([someday, done, let_go].some((flag) => flag !== undefined && typeof flag !== 'boolean')) throw bad()
    if ([someday, done, let_go].filter(Boolean).length > 1) throw bad()
    if (slipped !== undefined && (typeof slipped !== 'string' || slipped.trim().length > 200)) throw bad()
    choices[id] = {
      ...(someday ? { someday: true } : {}),
      ...(done ? { done: true } : {}),
      ...(let_go ? { let_go: true } : {}),
      ...(typeof slipped === 'string' && slipped.trim() ? { slipped: slipped.trim() } : {}),
    }
  }
  return choices
}

/** Applies the chosen items, working them out again from the records as they are now. */
export function applyRolloverFiles(paths: DataPaths, body: { year?: unknown; ids?: unknown; goals?: unknown }, now = new Date()) {
  if (typeof body.year !== 'number' || !Number.isInteger(body.year)) throw new RequestError(400, 'Say which year is ending (year).')
  if (!Array.isArray(body.ids) || !body.ids.every((id) => typeof id === 'string')) throw new RequestError(400, 'Say which items to apply (ids).')
  const choices = carryChoices(body.goals)

  const input = gather(paths, body.year, now)
  const next = applyRollover(input, body.ids, undefined, choices)
  const before = openGoals(input.life.goals, input.year + 1).length
  // A year holds at most five open goals. One already over is left alone, but carrying never adds to it.
  if (next.open_next > MAX_OPEN_GOALS && next.open_next > before) {
    throw new RequestError(400, `${input.year + 1} can hold ${MAX_OPEN_GOALS} open goals and would have ${next.open_next}. Put ${next.open_next - Math.max(before, MAX_OPEN_GOALS)} in Someday.`)
  }
  if (next.applied.length > 0) {
    // `save` keeps a copy of the file it replaces, and writes nothing when a file is unchanged.
    if (next.life !== input.life) save(paths, paths.life, next.life, versionOf(paths.life))
    if (existsSync(paths.accounts)) save(paths, paths.accounts, { ...readJson(paths.accounts, accountsFileSchema), accounts: next.accounts }, versionOf(paths.accounts))
    if (existsSync(paths.goals)) save(paths, paths.goals, { ...readJson(paths.goals, goalsFileSchema), events: next.events }, versionOf(paths.goals))
  }
  return { applied: next.applied, ...readRollover(paths, body.year, now) }
}
