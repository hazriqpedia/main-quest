/** What a goal's row says in one line. The figures come worked out; here they only get their words. */
import type { GoalFit, PlanYear } from '../../../../domains/life/fit.ts'
import type { GoalNumbers } from '../../../../domains/life/progress.ts'
import type { GoalTrack, HabitTrack, WeightTrack } from '../../../../domains/life/goal-track.ts'
import type { SpendingMonth, SpendingTrack } from '../../../../domains/money/spending-goal.ts'
import type { GoalView } from '../../../shared.ts'
import { shortMonth } from '../../form.ts'
import { dayLabel, shortDate, wholeRm } from '../../format.ts'
import { held } from '../savings/words.ts'

/** "RM 2,700" or "3.2 g": a goal is not kept to the sen. */
export const about = (value: number, unit: 'RM' | 'g') => (unit === 'RM' ? `RM ${wholeRm(value)}` : held(value, unit))

const COVERS: Record<string, string> = { food: 'eating out, delivery, drinks', transport: 'fuel, tolls, parking, rides', shopping: 'clothes, gadgets, home', entertainment: 'games, films, hobbies', family: 'support and gifts' }
/** "Food", or with what it covers where the name alone may mislead: groceries are their own kind. */
export const kindName = (category: string, covers = false) => `${category[0]!.toUpperCase()}${category.slice(1)}${covers && COVERS[category] ? ` (${COVERS[category]})` : ''}`

const past = (m: SpendingMonth) => {
  const more = m.spent_sen! - m.limit_sen
  return more < 100 ? `just over RM ${wholeRm(m.limit_sen)}` : `RM ${wholeRm(more)} over RM ${wholeRm(m.limit_sen)}`
}
const upTo = (m: SpendingMonth) => (m.through ? `, up to ${dayLabel(m.through)}` : '')

/** One month of a spending goal. A month that ended is never called kept unless all of it is in. */
export function spendingMonth(m: SpendingMonth, running = m.state === 'running'): string {
  if (m.spent_sen === null) return running ? 'nothing recorded yet' : 'cannot tell: nothing recorded'
  if (m.state === 'over') return past(m)
  const of = `RM ${wholeRm(m.spent_sen)} of RM ${wholeRm(m.limit_sen)}`
  return running ? `${of}${upTo(m)}` : m.state === 'under' ? `under, ${of}` : `cannot tell: some of it may be missing (${of} recorded)`
}

/** How the ended months went, leaving out none that cannot be told. */
function monthsKept(s: SpendingTrack): string | null {
  const known = s.under + s.over
  const unsure = s.unknown > 0 ? `${s.unknown} cannot be told` : null
  return [known > 0 ? `under in ${s.under} of ${known} ${known === 1 ? 'month' : 'months'}` : null, unsure].filter(Boolean).join(', ') || null
}

function spendingStanding(s: SpendingTrack, year: number, today: string): string {
  const kept = monthsKept(s)
  const first = (text: string) => text[0]!.toUpperCase() + text.slice(1)
  if (year < Number(today.slice(0, 4))) return kept ? first(kept) : ''
  if (!s.now) return `At most RM ${wholeRm(s.limit_sen)} a month, from ${shortMonth(s.from)}`
  const now = s.now.state === 'over' ? `${past(s.now)}${upTo(s.now)}` : spendingMonth(s.now, true)
  return [s.now.spent_sen === null ? `At most RM ${wholeRm(s.limit_sen)}, ${now} for ${monthOf(s.now.month, year)}` : first(now), s.under > 0 ? kept : null].filter(Boolean).join(' · ')
}

export const PACE = { ahead: 'ahead', on_pace: 'on pace', slower: 'slower than it needs' } as const

const monthOf = (month: string, year: number) => (month.startsWith(`${year}-`) ? shortMonth(month).slice(0, 3) : shortMonth(month))

/** How a finished goal ended: from where to where, and when, as far as is known. */
function finished(goal: GoalView, track: GoalTrack): string {
  // What the records show, even where a goal was ticked by hand short of its target.
  const way = track.start && track.value !== null && track.unit && track.start.value < track.value
    ? `${about(track.start.value, track.unit)} to ${about(track.value, track.unit)}`
    : null
  // Ticked in another year means typed in later: the day says nothing about when it was done.
  const when = goal.reached ? `reached in ${monthOf(goal.reached, goal.year)}` : goal.done_on?.startsWith(`${goal.year}-`) ? `finished ${dayLabel(goal.done_on)}` : null
  const said = [way, when].filter(Boolean).join(', ')
  return said ? said[0]!.toUpperCase() + said.slice(1) : ''
}

/** "Jan", "Jan and Feb", or the first and how many more from three on. */
export const monthsNamed = (months: string[], year: number) =>
  months.length > 2 ? `${monthOf(months[0]!, year)} and ${months.length - 1} more months` : months.map((m) => monthOf(m, year)).join(' and ')

/** What the plan does for a goal, for its row. */
export interface PlanSide {
  fit: GoalFit | undefined
  plan: PlanYear | null | undefined
}

/** Where a goal stands, in three parts at most. Pace words only when the script gave one; otherwise what the plan does. */
export function standing(goal: GoalView, track: GoalTrack, numbers: GoalNumbers | null, today: string, { fit, plan }: PlanSide = { fit: undefined, plan: undefined }): string {
  const { year } = goal
  if (goal.let_go) return 'Let go'
  if (track.met_before_year) return `Met before the year began${today.slice(0, 4) === String(year) && today.slice(5, 7) <= '03' ? '. Keep it, or choose something else?' : ''}`
  if (goal.done) return [finished(goal, track), track.spending && monthsKept(track.spending)].filter(Boolean).join(', ')
  if (track.spending) return spendingStanding(track.spending, year, today)
  const now = Number(today.slice(0, 4))
  if (goal.progress && track.unit) {
    if (track.to_go === 0) return year > now ? 'Already there today. Keep it, or choose something else?' : 'Reached'
    const parts = [`${about(track.to_go!, track.unit)} to go`]
    if (year < now) return parts[0]!
    if (track.pace) parts.push(PACE[track.pace])
    else if (track.lands && track.lands <= `${year}-12`) parts.push(`reached in ${monthOf(track.lands, year)} at your plan`)
    else if (fit && numbers?.planned_monthly_sen) parts.push(`plan ends the year near RM ${wholeRm(fit.year_end_at_plan_sen)}`)
    else if (track.needed_monthly_sen !== null) parts.push(`RM ${wholeRm(track.needed_monthly_sen)} a month gets there`)
    if (fit && numbers?.planned_monthly_sen && plan?.short.length) parts.push(`money is short in ${monthsNamed(plan.short.map((m) => m.month), year)}`)
    return parts.join(' · ')
  }
  const steps = track.steps_done > 0 ? `${track.steps_done} ${track.steps_done === 1 ? 'step' : 'steps'} done` : null
  if (year < now) return steps ?? ''
  return [goal.by ? `By ${monthOf(goal.by, year)}` : null, steps, track.next ? `Next: ${track.next.text}` : 'No next step yet'].filter(Boolean).join(' · ')
}

/** The rest of what the plan says, once a row is opened. */
export function planDetail(goal: GoalView, track: GoalTrack, numbers: GoalNumbers | null, fit: GoalFit | undefined): string[] {
  if (!fit || goal.done || goal.let_go || track.to_go === 0) return []
  const needed = track.needed_monthly_sen
  const planned = numbers?.planned_monthly_sen ?? 0
  if (fit.silent === 'no_transfer') return [`No monthly amount is planned for ${track.follows ?? 'this saving'}.${needed === null ? '' : ` RM ${wholeRm(needed)} a month gets there.`}`]
  const lines: string[] = []
  if (fit.spare_transfers! < 0) {
    if (needed !== null) lines.push(`RM ${wholeRm(needed)} a month gets there, your plan is RM ${wholeRm(planned)}.${track.lands ? ` At your plan, reached in ${shortMonth(track.lands)}.` : ''}`)
  } else if (fit.spare_transfers === 0) lines.push(`It needs all ${fit.payments} planned transfers: one missed and it falls short.`)
  else lines.push(`${fit.spare_transfers} of the ${fit.payments} planned transfers could be missed.`)
  if (fit.silent === 'old_balance') lines.push(fit.balance_checked ? `The balance was last checked on ${shortDate(fit.balance_checked)}. Check it to be sure.` : 'The balance was never checked. Check it to be sure.')
  return lines
}

export const weightTitle = (w: WeightTrack) => `Weight, ${w.start_kg} to ${w.target_kg} kg`
export const weightStanding = (w: WeightTrack) =>
  w.reached
    ? `${w.latest_kg} kg. You are there.`
    : [`${w.latest_kg} kg on ${shortDate(w.latest_date)}`, w.pace && PACE[w.pace], w.next_kg !== null && w.next_kg !== w.target_kg ? `next mark ${w.next_kg} kg` : `${w.to_go_kg} kg to go`].filter(Boolean).join(' · ')

export const habitTitle = (h: HabitTrack) => `${h.title}, ${h.per_week} a week`
export const habitStanding = (h: HabitTrack) =>
  h.recorded === 0 ? (h.word ? `Lately ${h.word}` : 'No full week recorded yet') : [`Met in ${h.met} of ${h.recorded} recorded ${h.recorded === 1 ? 'week' : 'weeks'}`, h.word && `lately ${h.word}`].filter(Boolean).join(' · ')
