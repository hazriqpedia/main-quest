/**
 * A weight goal and weekly habits. Pure. General figures from `docs/reference/weight.md`; this is
 * not medical advice, and it never sets a target by itself.
 */

/** Faster than this a week is more than usually advised. */
export const STEADY_KG_PER_WEEK = 1
const UNDERWEIGHT_BMI = 18.5
/** Recent pace looks at this many days, and needs three weigh-ins at least a fortnight apart: two are mostly the day's own ups and downs. */
const RECENT_DAYS = 56
const RECENT_WEIGH_INS = 3
/** An older weigh-in than this says nothing of now. */
export const FRESH_DAYS = 28
const MINIMUM_SPAN = 14

export interface WeighIn {
  date: string
  kg: number
}

export interface WeightGoal {
  target_kg: number
  by?: string | undefined
  start_kg: number
  start_date: string
  /** Targets it had before, and the day each was changed. */
  was?: { until: string; target_kg: number; by?: string | undefined }[] | undefined
}

export interface Milestone {
  id: 'five' | 'ten' | 'screening' | 'goal'
  kg: number
  reached: boolean
}

export interface WeightPlan {
  latest_kg: number
  latest_date: string
  days_since: number
  /** Since the goal was set, or since the first weigh-in. Negative means gained. */
  lost_kg: number
  to_go_kg: number | null
  percent: number | null
  needed_per_week_kg: number | null
  recent_per_week_kg: number | null
  projected_date: string | null
  status: 'none' | 'reached' | 'on_track' | 'behind' | 'unknown'
  too_fast: boolean
  too_low: boolean
  milestones: Milestone[]
  next: Milestone | null
  just_reached: Milestone['id'] | null
  /** The weight at which the Hajj health check stops looking more closely. */
  screening_kg: number | null
  healthy_floor_kg: number | null
  suggested_first_kg: number
}

const one = (value: number) => Math.round(value * 10) / 10
const two = (value: number) => Math.round(value * 100) / 100
const day = (date: string) => Date.parse(date) / 86_400_000
const dateOf = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10)
/** The Monday of that date's week, as a day number. */
const monday = (date: string) => {
  const number = day(date)
  return number - ((new Date(number * 86_400_000).getUTCDay() + 6) % 7)
}

export function weightPlan({ weighIns, goal, height_cm, screening_bmi, today }: {
  weighIns: WeighIn[]
  goal: WeightGoal | undefined
  height_cm: number | undefined
  screening_bmi: number
  today: string
}): WeightPlan | null {
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date))
  const latest = sorted.at(-1)
  if (!latest) return null

  const kgAt = (bmi: number) => (height_cm ? one(bmi * (height_cm / 100) ** 2) : null)
  const screening = kgAt(screening_bmi)
  const floor = kgAt(UNDERWEIGHT_BMI)
  const start = goal?.start_kg ?? sorted[0]!.kg
  const losing = !goal || goal.target_kg < goal.start_kg

  const left = goal ? Math.max(one(losing ? latest.kg - goal.target_kg : goal.target_kg - latest.kg), 0) : null
  const reached = left === 0
  // From the latest weigh-in, so what is needed changes only when there is something new to go by.
  const weeksLeft = goal?.by && goal.by > today ? (day(goal.by) - day(latest.date)) / 7 : null
  const needed = left && weeksLeft && weeksLeft > 0 ? two(left / weeksLeft) : null

  const window = sorted.filter((w) => day(today) - day(w.date) <= RECENT_DAYS)
  const span = window.length > 1 ? day(window.at(-1)!.date) - day(window[0]!.date) : 0
  const enough = window.length >= RECENT_WEIGH_INS && span >= MINIMUM_SPAN && day(today) - day(latest.date) <= FRESH_DAYS
  const recent = enough ? two(((window[0]!.kg - window.at(-1)!.kg) / (span / 7)) * (losing ? 1 : -1)) : null

  // Steps on the way down, from where the goal started (or from today, with no goal).
  const base = goal ? goal.start_kg : latest.kg
  const marks: { id: Milestone['id']; kg: number }[] = [
    { id: 'five', kg: one(base * 0.95) },
    { id: 'ten', kg: one(base * 0.9) },
    ...(screening !== null && screening < base ? [{ id: 'screening' as const, kg: screening }] : []),
  ]
  const steps = losing
    ? [...marks.filter((m) => !goal || m.kg > goal.target_kg + 0.4), ...(goal ? [{ id: 'goal' as const, kg: goal.target_kg }] : [])].sort((a, b) => b.kg - a.kg)
    : [{ id: 'goal' as const, kg: goal!.target_kg }]
  const passed = (kg: number, mark: number) => (losing ? kg <= mark : kg >= mark)
  // The best since the goal was set, so a mark once passed does not come and go with a heavier day.
  const since = goal ? sorted.filter((w) => w.date >= goal.start_date).map((w) => w.kg) : []
  const best = losing ? Math.min(latest.kg, ...since) : Math.max(latest.kg, ...since)
  const milestones = steps.map((m) => ({ ...m, reached: Boolean(goal) && passed(m.id === 'goal' ? latest.kg : best, m.kg) }))
  const before = sorted.at(-2)
  const justReached = milestones.filter((m) => m.reached && passed(latest.kg, m.kg) && before && !passed(before.kg, m.kg)).at(-1)

  return {
    latest_kg: latest.kg,
    latest_date: latest.date,
    days_since: Math.round(day(today) - day(latest.date)),
    lost_kg: one(start - latest.kg),
    to_go_kg: left,
    percent: goal ? Math.max(0, Math.min(100, Math.floor(((start - latest.kg) / (start - goal.target_kg)) * 100))) : null,
    needed_per_week_kg: needed,
    recent_per_week_kg: recent,
    projected_date: left && recent && recent > 0.05 ? dateOf(Math.round(day(latest.date) + (left / recent) * 7)) : null,
    status: !goal ? 'none' : reached ? 'reached' : needed === null || recent === null ? 'unknown' : recent >= needed * 0.9 ? 'on_track' : 'behind',
    too_fast: needed !== null && needed > STEADY_KG_PER_WEEK * 0.9,
    too_low: goal !== undefined && floor !== null && goal.target_kg < floor,
    milestones,
    next: milestones.find((m) => !m.reached) ?? null,
    just_reached: justReached?.id ?? null,
    screening_kg: screening,
    healthy_floor_kg: floor,
    suggested_first_kg: one(latest.kg * 0.95),
  }
}

/** How often a habit is meant to be done, and what it was before each change. */
export interface HabitTimes {
  per_week: number
  was?: { until: string; per_week: number }[]
}

/** The times a week that held in the week of a date. A change counts from the week it was made. */
export function timesIn(habit: HabitTimes, date: string): number {
  const week = monday(date)
  const before = [...(habit.was ?? [])].sort((a, b) => a.until.localeCompare(b.until)).find((w) => monday(w.until) > week)
  return before?.per_week ?? habit.per_week
}

/** Changes how often, keeping what it was, so earlier weeks are still judged by their own number. */
export function changeTimes<H extends HabitTimes>(habit: H, per_week: number, today: string): H {
  if (per_week === habit.per_week) return habit
  // Changed twice in a week: the weeks before keep the number they had.
  const already = habit.was?.some((w) => monday(w.until) === monday(today))
  return { ...habit, per_week, ...(already ? {} : { was: [...(habit.was ?? []), { until: today, per_week: habit.per_week }] }) }
}

/** Sets or changes the weight goal. The start stays, so progress is not lost, and so does what was aimed for before. */
export function changeWeightGoal(goal: WeightGoal | undefined, next: { target_kg: number; by?: string }, now: { kg: number; today: string }): WeightGoal {
  if (!goal) return { ...next, start_kg: now.kg, start_date: now.today }
  const same = goal.target_kg === next.target_kg && goal.by === next.by
  const before = { until: now.today, target_kg: goal.target_kg, ...(goal.by ? { by: goal.by } : {}) }
  const was = same ? goal.was : [...(goal.was ?? []), before]
  return { ...next, start_kg: goal.start_kg, start_date: goal.start_date, ...(was ? { was } : {}) }
}

export interface HabitWeek {
  days: { date: string; done: boolean }[]
  count: number
  met: boolean
  /** Weeks in a row the target was met, this one included once it is. */
  streak: number
}

export function habitWeek(habit: HabitTimes & { done: string[] }, today: string): HabitWeek {
  const start = monday(today)
  const done = new Set(habit.done)
  const countFrom = (from: number) => Array.from({ length: 7 }, (_, i) => dateOf(from + i)).filter((d) => done.has(d)).length
  const days = Array.from({ length: 7 }, (_, i) => dateOf(start + i)).map((date) => ({ date, done: done.has(date) }))
  const count = days.filter((d) => d.done).length
  const met = count >= habit.per_week
  let streak = met ? 1 : 0
  for (let from = start - 7; countFrom(from) >= timesIn(habit, dateOf(from)); from -= 7) streak += 1
  return { days, count, met, streak }
}

/** How the weight moved over the last weeks: the latest weigh-in against the first one in the window. Null without two weigh-ins at least a fortnight apart. */
export function weightTrend(weighIns: WeighIn[], today: string, weeks = 4): { change_kg: number; weeks: number } | null {
  const inWindow = weighIns.filter((w) => day(today) - day(w.date) <= weeks * 7).sort((a, b) => a.date.localeCompare(b.date))
  const first = inWindow[0]
  const last = inWindow.at(-1)
  if (!first || !last || day(last.date) - day(first.date) < MINIMUM_SPAN) return null
  return { change_kg: one(last.kg - first.kg), weeks }
}
