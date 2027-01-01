/** What the top of Health says: the history first, then an answer to the latest weigh-in or to the silence since. Worked out by script. Pure. */
import type { SmallSteps, WeightHistory } from './weight-history.ts'
import { FRESH_DAYS, STEADY_KG_PER_WEEK, type WeighIn, type WeightGoal, type WeightPlan } from './weight.ts'

/** A rise worth a word: less than this is not one. */
const RISE_KG = 0.5
/** Weigh-ins further apart than this are not "since last time". */
const LAST_TIME_DAYS = 35
/** Within a tenth of a pace held before is that pace. */
const NEAR = 1.1
const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times', 'ten times']

const one = (value: number) => Math.round(value * 10) / 10
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const weeks = (n: number) => `${n} week${n === 1 ? '' : 's'}`
const months = (n: number) => `${n} month${n === 1 ? '' : 's'}`
export const times = (n: number) => TIMES[n] ?? `${n} times`

export interface HealthSaid {
  /** The largest words on the page. */
  large: string
  line: string
  /** The pace the goal asks for, beside what was managed before. The verdict is left to Claude's view. Null without a goal date. */
  pace: string | null
}

function latestSaid(plan: WeightPlan, history: WeightHistory, steps: SmallSteps, goal: WeightGoal | undefined, weighIns: WeighIn[]): string {
  const quiet = history.returned?.quiet_months ?? 0
  const before = quiet > 0 ? `Each time before, ${months(quiet)} or more passed without a weigh-in, and by then the weight was back.` : ''
  if (plan.days_since > FRESH_DAYS) {
    const early = quiet > 0 && plan.days_since < quiet * 30 ? 'Weigh in now and you are back early.' : 'One weigh-in today picks the line up again.'
    return [before, early].filter(Boolean).join(' ')
  }
  if (steps.hold) return `You reached ${steps.hold.kg} kg. Stay around it for a few weeks before the next step: holding is part of the plan.`
  const [last, latest] = [...weighIns].sort((a, b) => a.date.localeCompare(b.date)).slice(-2)
  const up = last && latest && daysBetween(last.date, latest.date) <= LAST_TIME_DAYS ? one(latest.kg - last.kg) : 0
  if (up >= RISE_KG) return `Up ${up} kg since last time. One weigh-in can be water or a late dinner, so weigh again in a few days. The next step stays where it is.`
  if (plan.lost_kg > 0) return `${plan.lost_kg} kg lighter than when you ${plan.status === 'none' ? 'first weighed in' : 'started'}. ${before}`.trim()
  if (goal && goal.target_kg < goal.start_kg && plan.lost_kg < 0) return `${-plan.lost_kg} kg above where you started. ${before || 'The next step stays where it is.'}`
  return before || 'A weigh-in once a week is enough to see which way it goes.'
}

function paceSaid(plan: WeightPlan, history: WeightHistory, goal: WeightGoal | undefined): string | null {
  const needed = plan.needed_per_week_kg
  if (needed === null || !goal?.by) return null
  const { held } = history
  const had = held && `In ${held.year} you kept up ${held.kg_per_week} for ${weeks(held.weeks)}.`
  // An old weight cannot say what the date asks for today.
  if (plan.days_since > FRESH_DAYS) return `Weigh in and this can say what your date asks for.${held ? ` To compare with, in ${held.year} you kept up ${held.kg_per_week} kg a week for ${weeks(held.weeks)}.` : ''}`
  const long = weeks(Math.round(daysBetween(plan.latest_date, goal.by) / 7))
  const asks = `Your goal needs about ${needed} kg a week for ${long}.`
  if (plan.too_fast) return `${asks} That is close to or above the most usually advised, about ${STEADY_KG_PER_WEEK} kg a week. A later date is safer, and a doctor can advise.`
  if (!held) return `${asks} There is no long, regular stretch on record to compare it with.`
  if (needed > held.kg_per_week * NEAR) return `${asks} ${had} So this asks for more than you have kept up before, and a later date would be easier to keep.`
  return `${asks} ${had} So you have kept up this pace before. ${daysBetween(plan.latest_date, goal.by) / 7 > held.weeks ? 'Keeping it going that long is the new part.' : ''}`.trim()
}

export function healthSaid({ plan, history, steps, goal, weighIns }: {
  plan: WeightPlan | null
  history: WeightHistory
  steps: SmallSteps
  goal: WeightGoal | undefined
  weighIns: WeighIn[]
}): HealthSaid {
  if (!plan) return { large: 'Start with one weigh-in.', line: 'Your weight today is all this page needs to begin.', pace: null }
  if (plan.status === 'reached' && goal) return { large: `You reached ${goal.target_kg} kg.`, line: 'Now the part that lasts: a weigh-in once a week, and the habits that got you here.', pace: null }
  const longest = history.run && history.longest_weeks !== null && history.run.weeks > history.longest_weeks
  const large = longest
    ? 'Your longest loss yet.'
    : history.returned
      ? `You’ve lost it ${times(history.returned.times)}. This time, keep weighing in.`
      : `${plan.latest_kg} kg`
  return { large, line: latestSaid(plan, history, steps, goal, weighIns), pace: paceSaid(plan, history, goal) }
}
