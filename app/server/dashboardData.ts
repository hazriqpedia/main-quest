/** Read-only: this module never writes to the data folder. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from '../../core/files.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { preview } from '../../domains/money/pipeline.ts'
import { closedMonthSchema } from '../../domains/money/schemas.ts'
import type { MonthView } from '../shared.ts'

const monthsIn = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((name) => name.endsWith('.json') && isMonth(name.slice(0, -5)))
        .map((name) => name.slice(0, -5))
    : []

/** Closed months as saved, and a fresh preview of any entered month that is still open. */
export function loadMonths(paths: DataPaths): { months: MonthView[]; problems: string[] } {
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

  return { months: months.sort((a, b) => a.month.localeCompare(b.month)), problems }
}
