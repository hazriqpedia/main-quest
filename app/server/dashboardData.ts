/** Read-only: this module never writes to the data folder. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from '../../core/files.ts'
import { narrativeSchema } from '../../core/schemas.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { preview } from '../../domains/money/pipeline.ts'
import { statementsOf, type CardStatement } from '../../domains/money/statement-file.ts'
import { closedMonthSchema } from '../../domains/money/schemas.ts'
import { storyOf } from '../../domains/money/story.ts'
import type { Story } from '../../domains/money/story.ts'
import type { Advice, MonthView } from '../shared.ts'
import { versionOf } from './records.ts'

const monthsIn = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((name) => name.endsWith('.json') && isMonth(name.slice(0, -5)))
        .map((name) => name.slice(0, -5))
    : []

/** Closed months as saved, and a fresh preview of any entered month that is still open. */
export function loadMonths(paths: DataPaths): {
  months: MonthView[]
  stories: Record<string, Story>
  advice: Record<string, Advice>
  /** Of the shop rules file, to save categories against. */
  rules_version: string | null
  problems: string[]
  statements: Record<string, CardStatement[]>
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

  return {
    statements,
    months,
    stories: Object.fromEntries(months.map((m) => [m.month, storyOf(m)])),
    advice,
    rules_version: versionOf(paths.merchantRules),
    problems,
  }
}
