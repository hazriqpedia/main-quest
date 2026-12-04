/** Starting a new year. Looking writes nothing; applying writes only the items that were chosen. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import { lookBackYear } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema } from '../../core/schemas.ts'
import { applyRollover, planRollover, type RolloverInput } from '../../domains/home/rollover.ts'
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
  return { ...planRollover(input), today: input.today }
}

/** Applies the chosen items, working them out again from the records as they are now. */
export function applyRolloverFiles(paths: DataPaths, body: { year?: unknown; ids?: unknown }, now = new Date()) {
  if (typeof body.year !== 'number' || !Number.isInteger(body.year)) throw new RequestError(400, 'Say which year is ending (year).')
  if (!Array.isArray(body.ids) || !body.ids.every((id) => typeof id === 'string')) throw new RequestError(400, 'Say which items to apply (ids).')

  const input = gather(paths, body.year, now)
  const next = applyRollover(input, body.ids)
  if (next.applied.length > 0) {
    // `save` keeps a copy of the file it replaces, and writes nothing when a file is unchanged.
    if (next.life !== input.life) save(paths, paths.life, next.life, versionOf(paths.life))
    if (existsSync(paths.accounts)) save(paths, paths.accounts, { ...readJson(paths.accounts, accountsFileSchema), accounts: next.accounts }, versionOf(paths.accounts))
    if (existsSync(paths.goals)) save(paths, paths.goals, { ...readJson(paths.goals, goalsFileSchema), events: next.events }, versionOf(paths.goals))
  }
  return { applied: next.applied, ...readRollover(paths, body.year, now) }
}
