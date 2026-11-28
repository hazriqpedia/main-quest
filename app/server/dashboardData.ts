/** Read-only: this module never writes to the data folder. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from '../../core/files.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { closedMonthSchema, draftMonthSchema } from '../../domains/money/schemas.ts'
import type { MonthView } from '../shared.ts'

export function loadMonths(paths: DataPaths): { months: MonthView[]; problems: string[] } {
  const months = new Map<string, MonthView>()
  const problems: string[] = []
  const files = existsSync(paths.months) ? readdirSync(paths.months) : []

  // Drafts first, so a closed file for the same month replaces its draft.
  for (const [suffix, schema] of [
    ['.draft.json', draftMonthSchema],
    ['.json', closedMonthSchema],
  ] as const) {
    for (const name of files) {
      const month = name.slice(0, -suffix.length)
      if (!name.endsWith(suffix) || !isMonth(month)) continue
      try {
        months.set(month, readJson(join(paths.months, name), schema))
      } catch (error) {
        problems.push((error as Error).message)
        // A broken closed file must not be shown as if the draft were the record.
        if (suffix === '.json') months.delete(month)
      }
    }
  }

  return {
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    problems,
  }
}
