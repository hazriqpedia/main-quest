/** Reads the records for the habits: every Belanja export and every read card statement. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { addMonths, isMonth } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { markBills } from './bill-match.ts'
import { categorize, type Categorized } from './categorize.ts'
import { habitsFor, type Habits } from './habits.ts'
import { parseBelanja } from './parse.ts'
import { merchantRulesSchema, setupSchema, type ClosedMonth, type DraftMonth } from './schemas.ts'
import { readLines } from './statement-file.ts'

/** Each export counts for its own month only, as it does when a month is worked out. */
export function purchasesOf(paths: DataPaths, months: (DraftMonth | ClosedMonth)[]): Categorized[] {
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
        return markBills(rows, months.find((m) => m.month === month)?.commitments ?? [])
      } catch {
        // A file that cannot be read is reported when its month is worked out; here it only costs the comparison.
        return []
      }
    })
}

/** The habits of each month given, from one reading of the records. `months` is every month known. */
export function loadHabits(paths: DataPaths, months: (DraftMonth | ClosedMonth)[]): Record<string, Habits> {
  if (!existsSync(paths.setup)) return {}
  const setup = readJson(paths.setup, setupSchema)
  const purchases = purchasesOf(paths, months)
  const known = [...setup.commitments.map((c) => c.name), ...(setup.savings_plan ?? []).map((s) => s.name), ...setup.cards.map((c) => c.name)]
  const list = [...months].sort((a, b) => a.month.localeCompare(b.month))
  const summary = list.map((m) => ({ month: m.month, income_sen: m.totals.income_sen, spend_sen: m.totals.spend_sen, saved_pct: m.shares?.saved_pct ?? null }))

  const result: Record<string, Habits> = {}
  for (const { month } of list) {
    const statements = Array.from({ length: 13 }, (_, i) => addMonths(month, -i)).flatMap((m) =>
      setup.cards.flatMap((card) => {
        const read = readLines(paths, m, card.id)
        return read ? [{ month: m, card: card.id, lines: read.lines }] : []
      }),
    )
    result[month] = habitsFor({ month, purchases, statements, months: summary, known, saved_target_pct: setup.budget.savings })
  }
  return result
}
