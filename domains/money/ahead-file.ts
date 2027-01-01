/** Gathers what `aheadOf` needs. The month's own figures are passed in, so this never works a month out. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import { addMonths } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema } from '../../core/schemas.ts'
import { lifeSchema } from '../life/schemas.ts'
import { isComplete } from './complete.ts'
import { aheadOf, runningOf, type Ahead, type RunningInput } from './ahead.ts'
import { fitOf } from './next.ts'
import { pastUsual, type MonthSpend } from './usual.ts'
import { everydayOf } from './everyday.ts'
import { planFor } from './plan.ts'
import { setupSchema, type ClosedMonth, type DraftMonth, type Setup } from './schemas.ts'

/** A goals file that cannot be read is said where it is kept; the month is still shown. */
const quietly = <T>(read: () => T, otherwise: T): T => {
  try {
    return read()
  } catch {
    return otherwise
  }
}

export function aheadFor(
  paths: DataPaths,
  record: DraftMonth | ClosedMonth,
  /** The latest finished month before it, and the opportunity Claude chose there. */
  before: DraftMonth | ClosedMonth | undefined,
  top_ref: string | undefined,
  /** Given when the month is running: the date, and the complete months that say what is usual. */
  running?: { today: string; full: MonthSpend[] },
): Ahead {
  const { month } = record
  const setup = readJson(paths.setup, setupSchema)
  const events = quietly(() => (existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema).events : []), [])
  const goals = quietly(() => (existsSync(paths.life) ? readJson(paths.life, lifeSchema).goals : []), [])
  const goal = goals.find((g) => g.year === Number(month.slice(0, 4)) && !g.done && !g.let_go && !g.someday && g.link?.kind === 'spending')?.link
  const ahead = aheadOf({
    month,
    spending: record.spending ?? null,
    commitments: setup.commitments,
    everyday: everydayOf(setup, month).map((e) => ({ category: e.category, amount_sen: Math.round(e.amount_rm * 100) })),
    back_sen: planFor(setup, month).totals.back_sen,
    events: events.filter((e) => e.date.startsWith(`${month}-`)).map((e) => ({ name: e.name, cost_sen: e.estimated_cost_rm === undefined ? null : Math.round(e.estimated_cost_rm * 100) })),
    // What the month before spent is only said once its purchases are all in.
    before: before
      ? {
          month: before.month,
          spent_sen: isComplete(before) ? (before.spending?.spent_sen ?? null) : null,
          categories: isComplete(before) ? before.variable_by_category_sen : {},
          usual: before.category_usual?.categories ?? {},
        }
      : null,
    goal: goal?.kind === 'spending' ? { category: goal.category, limit_sen: Math.round(goal.limit_rm * 100) } : null,
    top_ref: top_ref ?? null,
  })
  return running ? { ...ahead, running: runningOf(month, ahead.limit_sen, runningInput(setup, record, existsSync(paths.log(month)), running.today, running.full)) } : ahead
}

function runningInput(setup: Setup, record: DraftMonth | ClosedMonth, started: boolean, today: string, full: MonthSpend[]): RunningInput {
  const { month, spending } = record
  const synced = record.status === 'draft' ? record.belanja_sync : null
  const next = fitOf(planFor(setup, addMonths(month, 1)))
  const short = planFor(setup, month).short?.months[0]
  const left = record.totals.left_after_sen
  return {
    today,
    spent_sen: spending?.spent_sen ?? null,
    through: synced?.through ?? spending?.recorded_to ?? null,
    synced: Boolean(synced),
    // Before the payments are started there is no card bill to go by, so the bank is not judged.
    bank: started && spending && left !== null ? { left_sen: left, spending_left_sen: spending.left_sen, missing: record.owed.some((o) => o.amount_sen === null) } : null,
    next_over: next?.over_sen ? { month: next.month, over_sen: next.over_sen } : null,
    short: short ?? null,
    past: pastUsual(month, record.variable_by_category_sen, full),
  }
}
