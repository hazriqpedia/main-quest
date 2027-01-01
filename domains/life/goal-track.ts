/**
 * How each goal has moved through its year, worked out from what is on record and never stored: where
 * it began, each month since, when it lands at the plan, and whether it has gone quiet. The words a
 * pace may be given need enough records first (docs/data-science.md). Pure. Money in hundredths.
 */
import { addMonths } from '../../core/month.ts'
import type { SpendingTrack } from '../money/spending-goal.ts'
import { doneSteps, openSteps, type GoalView } from './goals.ts'
import { pauseEnded, pausedUntil, restartedOn, type Look } from './looks.ts'
import type { GoalNumbers } from './progress.ts'
import { timesIn, type HabitTimes, type WeighIn, type WeightPlan } from './weight.ts'

/** Nothing moved for this long, and we looked: the goal is quiet. */
export const QUIET_DAYS = 60
/**
 * A step or a weigh-in this long ago and the goal has slipped: soon enough to help with the next small
 * thing. Our choice, not a published limit (docs/reference/goals.md). A saving is checked about monthly,
 * so it waits for QUIET_DAYS.
 */
export const SLIPPED_DAYS = 10
/** A change smaller than this share of the year's distance is no movement. */
const STILL = 0.02
/** Two checks closer than this say more about the day than the pace. */
const PACE_DAYS = 60
/** A balance checked longer ago than this has no pace (as on Savings). */
const FRESH_DAYS = 35
const HABIT_WEEKS = 4
/** A habit is judged on this many of its latest known weeks, whichever year they fell in. */
const LATEST_WEEKS = 8
/** Met in this many of them, once more a week is worth asking about. A convention. */
const MET_TO_RAISE = 7

const day = (date: string) => Date.parse(date) / 86_400_000
const dateOf = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10)
const between = (from: string, to: string) => day(to) - day(from)
const latest = (a: string, b: string) => (a > b ? a : b)

const waited = (since: string, today: string, days: number) => since === '' || between(since, today) >= days
const openStepsSet = (goal: GoalView) => (goal.steps ?? []).flatMap((s) => (s.set_on && !s.done_on ? [s.set_on] : []))

/** Ten days after something was last done, or after the last answer, new step or pause. */
const askFrom = (since: string, restarted: string) => dateOf(day(latest(since, restarted)) + SLIPPED_DAYS)

export type PaceWord = 'ahead' | 'on_pace' | 'slower'

/** An account as a goal sees it. */
export interface Held {
  name: string
  unit: 'RM' | 'g'
  balance: number
  /** Month ends, carried forward where nothing was checked. */
  series: { month: string; balance: number }[]
  /** The balances really looked at, oldest first. */
  checks: { date: string; value: number }[]
}

export interface GoalTrack {
  id: string
  kind: 'balance' | 'spending' | 'steps'
  /** Each month of the one kind of spending it follows. */
  spending: SpendingTrack | null
  /** The account it follows, by name. */
  follows: string | null
  unit: 'RM' | 'g' | null
  /** What was held as the year began, or at the first record of the year when it began later. */
  start: { month: string; value: number; measured: boolean } | null
  value: number | null
  target: number | null
  /** How far the balance went since then. A balance that rose is not money saved. */
  moved: number | null
  to_go: number | null
  /** Each month of the year: what was held, and how much of the way was behind it, 0 to 1. Null where not known or still to come. */
  months: { month: string; value: number | null; share: number | null; measured: boolean }[]
  met_before_year: boolean
  reached: string | null
  /** The month the plan gets there. A statement about the plan, not about how it is going. */
  lands: string | null
  needed_monthly_sen: number | null
  last_checked: string | null
  pace: PaceWord | null
  quiet_since: string | null
  /** Since when nothing was done, once that is long enough to offer a way back and the user has not just answered. */
  slipped_since: string | null
  /** The day that begins if nothing is done or answered. Null where a date cannot tell: a saving, a limit. */
  asks_from: string | null
  /** Resting until this day, as the user chose: nothing is asked. */
  paused_until: string | null
  /** The day the last pause ended, when that says more than how long nothing was done. */
  pause_ended: string | null
  steps_done: number
  last_step: { text: string; done_on: string } | null
  next: { id: string | null; text: string } | null
}

/** Real monthly change against what is still needed each month, seen from one check. Null when too little is known. */
function ratioAt(checks: Held['checks'], last: number, target: number, year: number): number | null {
  const now = checks[last]
  const first = checks[0]
  if (!now || !first || between(first.date, now.date) < PACE_DAYS) return null
  const real = (now.value - first.value) / (between(first.date, now.date) / 30.44)
  const left = (day(`${year}-12-31`) - day(now.date)) / 30.44
  if (left < 0.5 || now.value >= target) return null
  return real / ((target - now.value) / left)
}

function balancePace(held: Held, target: number, year: number, today: string): PaceWord | null {
  if (held.unit !== 'RM') return null
  const checks = held.checks.filter((c) => c.date.startsWith(`${year}-`))
  const now = checks.at(-1)
  if (!now || between(now.date, today) > FRESH_DAYS) return null
  if (new Set(checks.map((c) => c.date.slice(0, 7))).size < 2) return null
  const ratio = ratioAt(checks, checks.length - 1, target, year)
  if (ratio === null) return null
  if (ratio >= 1.25) return 'ahead'
  if (ratio >= 0.9) return 'on_pace'
  // One slow stretch is ordinary: it is said only when the check before said so too.
  const before = ratioAt(checks, checks.length - 2, target, year)
  return before !== null && before < 0.9 ? 'slower' : null
}

/** Since when the balance has stood still, looking only at checks. Not looking is not quiet. */
function balanceQuiet(held: Held, start: number, target: number, year: number, today: string): string | null {
  if (held.unit !== 'RM') return null
  const checks = held.checks.filter((c) => c.date >= `${year}-01-01`)
  const now = checks.at(-1)
  // Longer ago than this and nobody has looked lately, which is not the same as no movement.
  if (!now || now.value >= target || between(now.date, today) > QUIET_DAYS) return null
  const still = Math.max(target - start, 1) * STILL
  let since = now.date
  for (const check of [...checks].reverse()) {
    if (Math.abs(now.value - check.value) >= still) break
    since = check.date
  }
  return between(since, now.date) >= QUIET_DAYS ? since : null
}

export function goalTrack(goal: GoalView, { today, held, numbers, waiting = false, looks = [], spending = null }: {
  today: string
  held: Held | null
  numbers: GoalNumbers | null
  /** This month's transfer is still to come, so the plan's first payment is this month. */
  waiting?: boolean
  /** What the user answered about it before, oldest first. */
  looks?: Look[]
  spending?: SpendingTrack | null
}): GoalTrack {
  const { year } = goal
  const running = year === Number(today.slice(0, 4))
  const open = !goal.done && !goal.let_go && !goal.someday
  const done = doneSteps(goal).toSorted((a, b) => a.done_on!.localeCompare(b.done_on!))
  const last = done.at(-1)
  const month = today.slice(0, 7)
  const track: GoalTrack = {
    id: goal.id,
    kind: goal.link?.kind === 'spending' ? 'spending' : goal.link ? 'balance' : 'steps',
    spending,
    follows: held?.name ?? null,
    unit: goal.progress?.unit ?? null,
    start: null,
    value: goal.progress?.held ?? null,
    target: goal.progress?.target ?? null,
    moved: null,
    to_go: goal.progress ? Math.max(goal.progress.target - goal.progress.held, 0) : null,
    months: [],
    met_before_year: false,
    reached: goal.reached ?? null,
    lands: open && numbers && numbers.remaining > 0 && numbers.months_at_plan !== null ? addMonths(month, numbers.months_at_plan - (waiting ? 1 : 0)) : null,
    needed_monthly_sen: open ? (numbers?.needed_monthly_sen ?? null) : null,
    last_checked: held?.checks.at(-1)?.date ?? null,
    pace: null,
    quiet_since: null,
    slipped_since: null,
    asks_from: null,
    paused_until: running && open ? pausedUntil(looks, today) : null,
    pause_ended: null,
    steps_done: done.length,
    last_step: last ? { text: last.text, done_on: last.done_on! } : null,
    next: open ? (openSteps(goal)[0] ?? null) : null,
  }

  if (held && goal.progress) {
    const { target } = goal.progress
    const from = `${year - 1}-12`
    const measured = new Set(held.checks.map((c) => c.date.slice(0, 7)))
    // The end of the year before, or for an account that began later, its first record.
    const base = held.series.find((p) => p.month === from) ?? held.series.find((p) => p.month.startsWith(`${year}-`))
    // A year to come begins from what is held today.
    const start = year > Number(today.slice(0, 4)) ? { month, balance: held.balance } : base
    if (start) {
      track.start = { month: start.month, value: start.balance, measured: measured.has(start.month) }
      track.moved = goal.progress.held - start.balance
      track.met_before_year = start.month <= from && start.balance >= target
      const way = target - start.balance
      track.months = Array.from({ length: 12 }, (_, i) => {
        const at = addMonths(`${year}-01`, i)
        const point = at <= month ? held.series.find((p) => p.month === at) : undefined
        return { month: at, value: point?.balance ?? null, share: point ? (way <= 0 ? 1 : Math.min(Math.max((point.balance - start.balance) / way, 0), 1)) : null, measured: measured.has(at) }
      })
      if (running && open) {
        track.pace = balancePace(held, target, year, today)
        track.quiet_since = balanceQuiet(held, start.balance, target, year, today)
        // An answer about a saving holds as long as the saving itself may be still.
        if (track.quiet_since && waited(restartedOn(looks), today, QUIET_DAYS)) track.slipped_since = track.quiet_since
      }
    }
  }
  if (!goal.link && running && open) {
    const since = latest(last?.done_on ?? goal.set_on ?? '', `${year}-01-01`)
    if (between(since, today) >= QUIET_DAYS) track.quiet_since = since
    // A new step or an answer starts the wait again; what is shown is still when something was last done.
    const restarted = openStepsSet(goal).reduce(latest, restartedOn(looks))
    track.asks_from = askFrom(since, restarted)
    if (track.asks_from <= today) track.slipped_since = since
  }
  // Going over is asked about once in its month, and not again once answered.
  if (spending?.over_since && running && open && restartedOn(looks) < `${month}-01`) track.slipped_since = spending.over_since
  track.pause_ended = pauseEnded(looks, track.slipped_since, today)
  return track
}

const NEVER = '9999'
/** What slipped longest ago, then what is not paused, what has a step, the nearest month, and the one longest untouched. */
const orderOf = (g: GoalView, t: GoalTrack) => [t.slipped_since ?? NEVER, t.paused_until ? '1' : '0', t.next ? '0' : '1', g.by ?? NEVER, t.last_step?.done_on ?? '']
const byOrder = (a: string[], b: string[]) => {
  const at = a.findIndex((v, i) => v !== b[i])
  return at < 0 ? 0 : a[at]! < b[at]! ? -1 : 1
}

/** The next step worth doing: the first in the order the Dashboard shows, so the two pages never disagree. */
export function nextUp(goals: GoalView[], tracks: Record<string, GoalTrack>): { goal: string; step: { id: string | null; text: string } } | null {
  const first = goals.filter((g) => tracks[g.id]?.next && !tracks[g.id]!.paused_until).toSorted((a, b) => byOrder(orderOf(a, tracks[a.id]!), orderOf(b, tracks[b.id]!)))[0]
  return first ? { goal: first.id, step: tracks[first.id]!.next! } : null
}

/** The id the weight goal goes by, here and in Claude's view. */
export const WEIGHT = 'weight_goal'

/**
 * Every open goal of the running year, and the weight goal, in the order to look at them. Only the first
 * can carry how long it has been: one thing to come back to, never a list of what was missed. Weight leads
 * only when no goal has slipped: an old weigh-in must not hide a goal, and weighing is not for everyone.
 */
export function goalRows(goals: GoalView[], tracks: Record<string, GoalTrack>, weight: WeightTrack | null, today: string): { id: string; slipped_days: number | null }[] {
  const rows = goals.filter((g) => !g.done && !g.let_go && !g.someday && tracks[g.id]).map((g) => ({ id: g.id, since: tracks[g.id]!.slipped_since, order: orderOf(g, tracks[g.id]!) }))
  if (weight && !weight.reached) {
    const since = weight.slipped_since
    rows.push({ id: WEIGHT, since, order: [since ? '9998' : NEVER, weight.paused_until ? '1' : '0', '0', NEVER, weight.latest_date] })
  }
  return rows
    .toSorted((a, b) => byOrder(a.order, b.order))
    .map(({ id, since }, at) => ({ id, slipped_days: at === 0 && since ? between(since, today) : null }))
}

/** The first day any open goal, or the weight goal, would be asked about. All the weekly notification is told (`core/nudge.ts`). */
export const nextAsk = (tracks: Record<string, GoalTrack>, weight: WeightTrack | null): string | null =>
  [...Object.values(tracks).map((t) => t.asks_from), weight?.asks_from ?? null].filter((d) => d !== null).sort()[0] ?? null

/** The one goal to ask about, the same one the Dashboard marks. */
export const toAskAbout = (goals: GoalView[], tracks: Record<string, GoalTrack>, today: string): string | null => goalRows(goals, tracks, null, today).find((r) => r.slipped_days !== null)?.id ?? null

export interface WeightTrack {
  start_kg: number
  target_kg: number
  latest_kg: number
  latest_date: string
  days_since: number
  to_go_kg: number
  next_kg: number | null
  reached: boolean
  /** As on a goal: the last weigh-in once it is long ago, and a pause while it lasts. */
  slipped_since: string | null
  asks_from: string | null
  paused_until: string | null
  /** The day the last pause ended, when that says more than how long nothing was done. */
  pause_ended: string | null
  /** The last weigh-in of each month of the year. */
  points: { date: string; kg: number }[]
  pace: Exclude<PaceWord, 'ahead'> | null
}

/** The weight goal beside the others. Whether there is enough for a pace is settled in `weightPlan`. */
export function weightTrack(plan: WeightPlan | null, goal: { start_kg: number; target_kg: number } | undefined, weighIns: WeighIn[], today: string, looks: Look[] = []): WeightTrack | null {
  if (!plan || !goal) return null
  const year = today.slice(0, 4)
  const asks_from = plan.status === 'reached' ? null : askFrom(plan.latest_date, restartedOn(looks))
  const slipped_since = asks_from !== null && asks_from <= today ? plan.latest_date : null
  return {
    start_kg: goal.start_kg,
    target_kg: goal.target_kg,
    latest_kg: plan.latest_kg,
    latest_date: plan.latest_date,
    days_since: plan.days_since,
    to_go_kg: plan.to_go_kg ?? 0,
    next_kg: plan.next?.kg ?? null,
    reached: plan.status === 'reached',
    slipped_since,
    asks_from,
    pause_ended: pauseEnded(looks, slipped_since, today),
    paused_until: plan.status === 'reached' ? null : pausedUntil(looks, today),
    points: [...new Map(weighIns.filter((w) => w.date.startsWith(`${year}-`)).map((w) => [w.date.slice(0, 7), w])).values()],
    pace: plan.status === 'on_track' ? 'on_pace' : plan.status === 'behind' ? 'slower' : null,
  }
}

export interface HabitTrack {
  id: string
  title: string
  per_week: number
  /** Each week of the year from its Monday. A week with nothing on record is not a week missed. */
  weeks: { monday: string; days: number; state: 'met' | 'some' | 'none' | 'unknown' | 'running' }[]
  met: number
  recorded: number
  word: 'steady' | 'on and off' | 'quiet' | null
  /** Another number of times a week that its record points to: what the quiet weeks really held, or one more. */
  suggested: { per_week: number; direction: 'lower' | 'raise' } | null
}

/** Each week from eight before the year began to the running one. The one rule for whether a week was met, missed or is not known. */
export function habitWeeks(habit: HabitTimes, done: string[], recorded: string[], today: string): { weeks: HabitTrack['weeks']; current: number; first: number } {
  const monday = (date: string) => day(date) - ((new Date(date).getUTCDay() + 6) % 7)
  const days = new Map<number, number>()
  for (const date of new Set(done)) days.set(monday(date), (days.get(monday(date)) ?? 0) + 1)
  const seen = new Set(recorded.map(monday))
  const year = today.slice(0, 4)
  const weeks: HabitTrack['weeks'] = []
  const current = monday(today)
  const first = monday(`${year}-01-01`) + (monday(`${year}-01-01`) < day(`${year}-01-01`) ? 7 : 0)
  // The latest weeks are judged across New Year, or every habit would lose its word each January.
  // Before the year's first Monday the eight finished weeks end at the running one.
  const from = Math.min(first, current) - LATEST_WEEKS * 7
  // Before its first day in this stretch the habit may not have been taken up yet, so those weeks were not missed.
  const began = Math.min(...[...days.keys()].filter((m) => m >= from))
  for (let week = from; week <= current; week += 7) {
    const count = days.get(week) ?? 0
    const state = count >= timesIn(habit, dateOf(week)) ? 'met' : week === current ? 'running' : count > 0 ? 'some' : seen.has(week) && week > began ? 'none' : 'unknown'
    weeks.push({ monday: dateOf(week), days: count, state })
  }
  return { weeks, current, first }
}

export function habitTrack(habit: { id: string; title: string } & HabitTimes, done: string[], recorded: string[], today: string): HabitTrack {
  const { weeks, current, first } = habitWeeks(habit, done, recorded, today)
  const finished = weeks.filter((w) => w.state !== 'unknown' && w.monday !== dateOf(current))
  const known = finished.filter((w) => day(w.monday) >= first)
  const last = finished.slice(-LATEST_WEEKS)
  const met = last.filter((w) => w.state === 'met').length
  const share = met / (last.length || 1)
  const word = last.length < HABIT_WEEKS ? null : share >= 0.75 ? 'steady' : share >= 0.375 ? 'on and off' : 'quiet'
  const middle = last.map((w) => w.days).toSorted((a, b) => a - b)[Math.floor((last.length - 1) / 2)] ?? 0
  const less = Math.max(middle, 1)
  // Weeks met at a smaller number say nothing about today's, or a habit just raised would be raised again.
  const held = last.filter((w) => w.state === 'met' && w.days >= habit.per_week).length
  return {
    id: habit.id,
    title: habit.title,
    per_week: habit.per_week,
    weeks: weeks.filter((w) => day(w.monday) >= first),
    met: known.filter((w) => w.state === 'met').length,
    recorded: known.length,
    word,
    suggested: word === 'quiet' && less < habit.per_week
      ? { per_week: less, direction: 'lower' }
      : last.length === LATEST_WEEKS && held >= MET_TO_RAISE && habit.per_week < 7
        ? { per_week: habit.per_week + 1, direction: 'raise' }
        : null,
  }
}

/** Weeks gone and to come in a year, and days until one that has not begun. */
export function yearClock(year: number, today: string): { weeks_gone: number; weeks_left: number; days_left: number; starts_in: number | null; gone: number } {
  const [first, end] = [day(`${year}-01-01`), day(`${year}-12-31`)]
  const at = day(today)
  if (at < first) return { weeks_gone: 0, weeks_left: 52, days_left: end - first, starts_in: first - at, gone: 0 }
  return { weeks_gone: Math.min(Math.floor((at - first) / 7), 52), weeks_left: Math.max(Math.floor((end - at) / 7), 0), days_left: Math.max(end - at, 0), starts_in: null, gone: Math.min((at - first) / (end - first + 1), 1) }
}

const money = (hundredths: number, unit: 'RM' | 'g') =>
  unit === 'g' ? `${hundredths / 100} g` : `RM ${Math.round(hundredths / 100).toLocaleString('en-MY')}`

/** The year in a sentence or two: what moved, never what failed to. How many were finished is counted beside it. */
export function yearSentence(goals: GoalView[], tracks: Record<string, GoalTrack>, today: string): string {
  const year = goals[0]?.year
  const now = Number(today.slice(0, 4))
  if (year === undefined || year > now) return ''
  const when = year === now ? 'this year' : `in ${year}`
  const said: string[] = []
  const rose = goals
    .flatMap((g) => {
      const t = tracks[g.id]
      return t && !t.met_before_year && t.kind === 'balance' && t.follows && t.unit && (t.moved ?? 0) > 0 ? [{ name: t.follows, moved: t.moved!, unit: t.unit, share: Math.min(t.moved! / Math.max(t.target! - t.start!.value, 1), 1) }] : []
    })
    .toSorted((a, b) => b.share - a.share || b.moved - a.moved)[0]
  if (rose) said.push(`${rose.name} went up ${money(rose.moved, rose.unit)} ${when}.`)
  const steps = goals.reduce((sum, g) => sum + (tracks[g.id]?.steps_done ?? 0), 0)
  if (steps > 0) said.push(`${steps} ${steps === 1 ? 'step' : 'steps'} done${year === now ? ' so far' : ''}.`)
  return said.length || year < now || goals.some((g) => g.done) ? said.join(' ') : 'A fresh start. The first small step counts most.'
}
