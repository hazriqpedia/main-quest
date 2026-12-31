/**
 * The figures the life review judges goals from, so that it never has to work any out: what a
 * goal still needs, how steady a habit has been, how much time a year holds, and what changed
 * lately. Pure.
 */
import { addMonths } from '../../core/month.ts'
import type { GoalView } from './goals.ts'
import { timesIn, type HabitTimes, type WeighIn } from './weight.ts'

/** "Lately" is the last six weeks. */
const LATELY_DAYS = 42
const WEEKS = 8

const day = (date: string) => Date.parse(date) / 86_400_000
const monday = (date: string) => {
  const number = day(date)
  return number - ((new Date(number * 86_400_000).getUTCDay() + 6) % 7)
}

export interface GoalNumbers {
  /** Sen, or hundredths of a gram. */
  remaining: number
  unit: 'RM' | 'g'
  /** Whole months after this one, to the end of the goal's year. */
  months_left: number
  planned_monthly_sen: number | null
  months_at_plan: number | null
  needed_monthly_sen: number | null
  reached_by_year_end: boolean | null
}

export function goalNumbers(goal: GoalView, { today, plan, hajj, waiting = false }: {
  today: string
  plan: { account_id?: string; amount_rm: number }[]
  /** Planned months to the full Hajj cost, if known. */
  hajj: { months_to_go: number | null } | null
  /** This month's transfer is planned and not in yet, so the running month still counts. */
  waiting?: boolean
}): GoalNumbers | null {
  if (!goal.progress) return null
  const { held, target, unit } = goal.progress
  const remaining = Math.max(target - held, 0)
  const months_left = Math.max((goal.year - Number(today.slice(0, 4))) * 12 + 12 - Number(today.slice(5, 7)), 0)
  const payments = months_left + (waiting ? 1 : 0)
  // Ringgit transfers do not buy grams, so a gold goal has no planned amount.
  const account = goal.link?.kind === 'account' ? goal.link.account : null
  const planned = unit === 'RM' && account ? Math.round(plan.filter((p) => p.account_id === account).reduce((sum, p) => sum + p.amount_rm, 0) * 100) : null
  const months = remaining === 0 ? 0 : goal.link?.kind === 'hajj' ? (hajj?.months_to_go ?? null) : planned ? Math.ceil(remaining / planned) : null
  return {
    remaining,
    unit,
    months_left,
    planned_monthly_sen: planned,
    months_at_plan: months,
    needed_monthly_sen: unit === 'RM' && remaining > 0 && payments > 0 ? Math.ceil(remaining / payments) : null,
    reached_by_year_end: months === null ? (planned === 0 ? false : null) : months <= payments,
  }
}

export function habitRecord(habit: HabitTimes & { done: string[] }, today: string) {
  const wanted = (week: number) => timesIn(habit, new Date(week * 86_400_000).toISOString().slice(0, 10))
  const done = new Set(habit.done)
  const weeks = new Map<number, number>()
  for (const date of done) weeks.set(monday(date), (weeks.get(monday(date)) ?? 0) + 1)
  const current = monday(today)
  const last = Array.from({ length: WEEKS }, (_, i) => ({ days: weeks.get(current - (i + 1) * 7) ?? 0, wanted: wanted(current - (i + 1) * 7) }))

  let best = 0
  let run = 0
  const first = Math.min(...weeks.keys(), current)
  for (let week = first; week < current; week += 7) {
    run = (weeks.get(week) ?? 0) >= wanted(week) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return {
    weeks_met_of_last_8: last.filter((w) => w.days >= w.wanted).length,
    days_last_8_weeks: last.reduce((total, w) => total + w.days, 0),
    best_streak: best,
    /** Weeks with anything at all, so a short record is not read as a poor one. */
    weeks_recorded: last.filter((w) => w.days > 0).length,
  }
}

export function timeAhead(year: number, today: string) {
  const weeks = Math.max(Math.floor((day(`${year}-12-31`) - Math.max(day(today), day(`${year}-01-01`))) / 7), 0)
  // A later year counts from today, since a start can be made now.
  const fromToday = Math.max(Math.floor((day(`${year}-12-31`) - day(today)) / 7), 0)
  const count = year > Number(today.slice(0, 4)) ? fromToday : weeks
  return {
    year,
    weeks_left: count,
    months_left: Math.max((year - Number(today.slice(0, 4))) * 12 + 12 - Number(today.slice(5, 7)), 0),
    hours_at_a_week: { 1: count, 2: count * 2, 3: count * 3, 4: count * 4 },
  }
}

export function recently({ today, saved, weigh_ins, goals, learning, wins }: {
  today: string
  saved: { month: string; total_sen: number }[]
  weigh_ins: WeighIn[]
  goals: { title: string; year: number; done_on?: string }[]
  learning: { title: string; done_on?: string }[]
  wins: { date: string; text: string }[]
}) {
  const month = today.slice(0, 7)
  const now = saved.at(-1)?.total_sen
  const at = (m: string) => saved.filter((p) => p.month <= m).at(-1)?.total_sen
  const change = (months: number) => {
    const before = at(addMonths(month, -months))
    return now === undefined || before === undefined ? null : now - before
  }
  const lately = (date: string | undefined) => date !== undefined && day(today) - day(date) <= LATELY_DAYS
  // A goal typed in years later was not finished on the day it was ticked. Closing a year in January still counts.
  const inItsYear = (g: { year: number; done_on?: string }) => g.done_on!.slice(0, 4) === String(g.year) || g.done_on!.startsWith(`${g.year + 1}-01`)
  const latest = weigh_ins.at(-1)
  // The last weigh-in at least a fortnight before the latest one.
  const earlier = latest && weigh_ins.filter((w) => day(latest.date) - day(w.date) >= 14).at(-1)
  const compared = earlier && day(today) - day(earlier.date) <= 100 ? earlier : undefined

  return {
    recorded_savings_change_1_month_sen: change(1),
    recorded_savings_change_3_months_sen: change(3),
    weight_change_kg: latest && compared ? Math.round((latest.kg - compared.kg) * 10) / 10 : null,
    weight_compared_with: compared?.date ?? null,
    goals_finished: goals.filter((g) => lately(g.done_on) && inItsYear(g)).map((g) => g.title),
    learning_finished: learning.filter((l) => lately(l.done_on)).map((l) => l.title),
    wins: wins.filter((w) => lately(w.date)).map((w) => w.text),
  }
}
