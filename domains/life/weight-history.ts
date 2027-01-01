/**
 * What the years of weigh-ins say about losing weight: each earlier loss and whether it came back, the
 * longest kept going, the pace held, and the next small step. It says what was seen and never why. Pure.
 * The cut-offs are conventions, chosen with the data scientist (docs/decisions.md).
 */
import { FRESH_DAYS, type WeighIn, type WeightGoal, type WeightPlan } from './weight.ts'

/** A turn counts once the weight moves this far the other way; less is the day's own ups and downs. */
const TURN_KG = 3
/** With a gap longer than this, nobody saw what happened in between. */
const UNSEEN_DAYS = 90
/** A fall is timed from the last weigh-in this near the top to the first this near the lowest, so flat months on either side are not part of it. */
const NEAR_KG = 1
const LEAST = { weigh_ins: 4, days: 28 }
/** Only a long loss, weighed often, has a pace worth comparing with. */
const PACE = { weeks: 12, weigh_ins: 6, gap: 45 }
/** One reading this far from both its close neighbours is taken for a slip of the finger. */
const ODD = { days: 14, agree_kg: 1.5 }
/** A small step is this share of the starting weight, so no single day can fake one. */
const STEP_SHARE = 0.02
const HOLD_DAYS = 28

export interface Loss {
  from: string
  to: string
  from_kg: number
  to_kg: number
  lost_kg: number
  /** Until it was within a kilo of the lowest: holding steady is not losing. */
  weeks: number
  weigh_ins: number
  /** The first weigh-in that had regained at least half, and 3 kg. Null when it was never seen, or another loss came first. */
  back_up: { date: string; kg: number } | null
  /** The longest time without a weigh-in between the lowest point and seeing it back up. */
  quiet_days: number | null
  /** Another loss came before this one was back up, and that one carries the regain. */
  went_on: boolean
}

export interface WeightHistory {
  losses: Loss[]
  /** How many came back, and the least time without a weigh-in in all of them. Null unless at least two losses all came back. */
  returned: { times: number; quiet_months: number } | null
  longest_weeks: number | null
  /** The best pace kept up over a long loss that was weighed often. */
  held: { kg_per_week: number; weeks: number; year: number } | null
  /** The loss under way since the goal was set, once it is big enough to be one. */
  run: { weeks: number; lost_kg: number } | null
}

export interface SmallStep {
  kg: number
  /** To stay on the goal's date. Null when no honest date can be given. */
  by: string | null
}
export interface SmallSteps {
  next: SmallStep | null
  /** A step reached lately: a time to stay there before the next. */
  hold: { kg: number } | null
}

const one = (value: number) => Math.round(value * 10) / 10
const two = (value: number) => Math.round(value * 100) / 100
const day = (date: string) => Math.round(Date.parse(date) / 86_400_000)
const dateOf = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10)
const between = (a: WeighIn, b: WeighIn) => day(b.date) - day(a.date)
const sortedOf = (weighIns: WeighIn[]) => [...weighIns].sort((a, b) => a.date.localeCompare(b.date))

/** In order of date, without the odd reading. Everything worked out from weigh-ins uses these; the chart shows them all. */
export function withoutSlips(weighIns: WeighIn[]): WeighIn[] {
  const sorted = sortedOf(weighIns)
  return sorted.filter((w, i) => {
    const [before, after] = [sorted[i - 1], sorted[i + 1]]
    if (!before || !after || between(before, w) > ODD.days || between(w, after) > ODD.days) return true
    const [up, down] = [w.kg - before.kg, w.kg - after.kg]
    return !(Math.abs(before.kg - after.kg) <= ODD.agree_kg && Math.abs(up) >= TURN_KG && Math.abs(down) >= TURN_KG)
  })
}

function pieces(sorted: WeighIn[]): WeighIn[][] {
  const out: WeighIn[][] = []
  for (const w of sorted) {
    const last = out.at(-1)
    if (last && between(last.at(-1)!, w) <= UNSEEN_DAYS) last.push(w)
    else out.push([w])
  }
  return out
}

/** Each fall in one piece, from its top to its lowest weigh-in. The last may still be going. */
function falls(piece: WeighIn[]): { weigh_ins: WeighIn[]; open: boolean }[] {
  const out: { weigh_ins: WeighIn[]; open: boolean }[] = []
  let [top, low, falling] = [0, 0, false]
  const add = (open: boolean) => {
    const leg = piece.slice(top, low + 1)
    const start = leg.findLastIndex((w) => w.kg >= leg[0]!.kg - NEAR_KG)
    out.push({ weigh_ins: leg.slice(start), open })
  }
  piece.forEach((w, i) => {
    if (falling) {
      if (w.kg <= piece[low]!.kg) low = i
      else if (w.kg - piece[low]!.kg >= TURN_KG) {
        add(false)
        ;[top, low, falling] = [i, i, false]
      }
    } else if (w.kg >= piece[top]!.kg) top = i
    else if (piece[top]!.kg - w.kg >= TURN_KG) [low, falling] = [i, true]
  })
  if (falling) add(true)
  return out
}

const untilNearLow = (leg: WeighIn[]) => leg.slice(0, leg.findIndex((w) => w.kg <= leg.at(-1)!.kg + NEAR_KG) + 1)
const weeksOf = (leg: WeighIn[]) => Math.round(between(leg[0]!, untilNearLow(leg).at(-1)!) / 7)
const isLoss = (leg: WeighIn[]) => one(leg[0]!.kg - leg.at(-1)!.kg) >= TURN_KG && leg.length >= LEAST.weigh_ins && between(leg[0]!, leg.at(-1)!) >= LEAST.days

function lossOf(leg: WeighIn[], all: WeighIn[], legs: WeighIn[][]): Loss {
  const [first, last] = [leg[0]!, leg.at(-1)!]
  const later = all.filter((w) => w.date > last.date)
  let lowest = last.kg
  const at = later.findIndex((w) => {
    lowest = Math.min(lowest, w.kg)
    return w.kg >= lowest + Math.max(TURN_KG, (first.kg - lowest) / 2)
  })
  const met = later[at]
  const wentOn = legs.some((other) => other.at(-1)!.date > last.date && (!met || other.at(-1)!.date < met.date))
  const back = met && !wentOn ? met : null
  const path = [last, ...later.slice(0, at + 1)]
  return {
    from: first.date,
    to: last.date,
    from_kg: first.kg,
    to_kg: last.kg,
    lost_kg: one(first.kg - last.kg),
    weeks: weeksOf(leg),
    weigh_ins: leg.length,
    back_up: back && { date: back.date, kg: back.kg },
    quiet_days: back && Math.max(...path.slice(1).map((w, i) => between(path[i]!, w))),
    went_on: wentOn,
  }
}

/** The average of the first three weigh-ins against the last three: top to bottom would flatter it. */
function paceOf(leg: WeighIn[]): number | null {
  const gap = Math.max(...leg.slice(1).map((w, i) => between(leg[i]!, w)))
  if (between(leg[0]!, leg.at(-1)!) < PACE.weeks * 7 || leg.length < PACE.weigh_ins || gap > PACE.gap) return null
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const [start, end] = [leg.slice(0, 3), leg.slice(-3)]
  return two((mean(start.map((w) => w.kg)) - mean(end.map((w) => w.kg))) / ((mean(end.map((w) => day(w.date))) - mean(start.map((w) => day(w.date)))) / 7))
}

export function weightHistory({ weighIns, goal, today }: { weighIns: WeighIn[]; goal: WeightGoal | undefined; today: string }): WeightHistory {
  const sorted = withoutSlips(weighIns)
  const cut = pieces(sorted)
  const past = cut.flatMap((piece, i) => {
    const running = i === cut.length - 1 && day(today) - day(piece.at(-1)!.date) <= UNSEEN_DAYS
    return falls(piece).filter((f) => !(f.open && running)).map((f) => f.weigh_ins)
  })
  const legs = past.filter(isLoss)
  const found = legs.map((leg) => ({ leg, loss: lossOf(leg, sorted, legs) }))
  const losses = found.map((f) => f.loss)
  const ended = losses.filter((l) => !l.went_on)
  const back = ended.filter((l) => l.back_up)
  const held = found
    .flatMap(({ leg, loss }) => {
      const pace = paceOf(untilNearLow(leg))
      return pace === null || pace <= 0 ? [] : [{ kg_per_week: pace, weeks: loss.weeks, year: Number(loss.to.slice(0, 4)) }]
    })
    .sort((a, b) => b.kg_per_week - a.kg_per_week)[0]

  let run: WeightHistory['run'] = null
  if (goal && goal.target_kg < goal.start_kg) {
    const since = [{ date: goal.start_date, kg: goal.start_kg }, ...sorted.filter((w) => w.date > goal.start_date)]
    const piece = pieces(since).at(-1)!
    const open = day(today) - day(piece.at(-1)!.date) <= UNSEEN_DAYS ? falls(piece).find((f) => f.open)?.weigh_ins : undefined
    if (open && isLoss(open)) run = { weeks: weeksOf(open), lost_kg: one(open[0]!.kg - open.at(-1)!.kg) }
  }
  return {
    losses,
    returned: ended.length >= 2 && back.length === ended.length ? { times: back.length, quiet_months: Math.floor(Math.min(...back.map((l) => l.quiet_days!)) / 30.44) } : null,
    longest_weeks: losses.length ? Math.max(...losses.map((l) => l.weeks)) : null,
    held: held ?? null,
    run,
  }
}

/** The way down in steps small enough to see. A step once reached stays reached; its date moves only with a weigh-in. */
export function smallSteps({ weighIns, goal, plan, today }: { weighIns: WeighIn[]; goal: WeightGoal | undefined; plan: WeightPlan | null; today: string }): SmallSteps {
  if (!goal || !plan || goal.target_kg >= goal.start_kg || plan.status === 'reached') return { next: null, hold: null }
  const size = Math.max(Math.round(goal.start_kg * STEP_SHARE * 2) / 2, 0.5)
  const steps: number[] = []
  for (let kg = goal.start_kg - size; kg > goal.target_kg + size / 2; kg -= size) steps.push(Math.round(kg * 2) / 2)
  steps.push(goal.target_kg)

  const since = sortedOf(weighIns).filter((w) => w.date >= goal.start_date)
  const lowest = Math.min(goal.start_kg, ...since.map((w) => w.kg))
  const next = steps.find((kg) => kg < lowest) ?? goal.target_kg
  const reached = steps.filter((kg) => kg >= lowest).at(-1)
  const reachedOn = reached === undefined ? undefined : since.find((w) => w.kg <= reached)?.date
  const pace = plan.needed_per_week_kg
  const by = pace && !plan.too_fast && plan.days_since <= FRESH_DAYS ? dateOf(Math.round(day(plan.latest_date) + ((plan.latest_kg - next) / pace) * 7)) : null
  return {
    next: { kg: next, by: by !== null && by > today ? by : null },
    hold: reached !== undefined && reachedOn && day(today) - day(reachedOn) <= HOLD_DAYS && plan.latest_kg <= reached + NEAR_KG ? { kg: reached } : null,
  }
}
