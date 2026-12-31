/**
 * Whether the monthly plan supports a goal that follows a ringgit saving: where the plan ends the
 * goal's year, how much slack it has, and what the plan's short months could take from it. These are
 * sums about the plan, never a forecast of what will happen: dividends, top-ups and withdrawals are
 * left out. The cut-offs are conventions (docs/data-science.md). Pure. Money is integer sen.
 */
import { uncovered } from '../money/plan.ts'
import type { GoalView } from './goals.ts'
import type { GoalNumbers } from './progress.ts'

/** A balance checked longer ago than this says too little about today (as for a pace). */
const FRESH_DAYS = 35

const day = (date: string) => Date.parse(date) / 86_400_000
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** The plan month by month up to a December, as Planning works it out. This month first. */
export interface PlanAhead {
  months: {
    month: string
    /** What the plan leaves once everything, savings too, is paid. */
    left_sen: number
    /** What nothing covers, even with what the months before it leave (`uncovered` in plan.ts). */
    short_sen: number
  }[]
}

/** Null when pay is missing for any of the months or no everyday spending is planned: what is left would look bigger than it is. */
export function planAhead(forecast: { month: string; left_sen: number | null }[], everydayPlanned: boolean): PlanAhead | null {
  if (!everydayPlanned || !forecast.length) return null
  const known = forecast.flatMap(({ month, left_sen }) => (left_sen === null ? [] : [{ month, left_sen }]))
  if (known.length < forecast.length) return null
  // This month stands alone: part of it is spent, so nothing of it is carried forward.
  const short = [...uncovered(known.slice(0, 1)), ...uncovered(known.slice(1))]
  return { months: known.map((m, i) => ({ ...m, short_sen: short[i]!.short_sen })) }
}

/** Something with a date that will cost money: a trip, a festival. */
export interface DatedCost {
  name: string
  month: string
  /** The guess less what is set aside. Null when no cost was written down. */
  to_find_sen: number | null
}

/** Dated costs of a year. A yearly one written for an earlier year comes round again, with nothing set aside yet. */
export function datedCosts(events: { name: string; date: string; estimated_cost_rm?: number; saved_rm?: number; yearly?: boolean }[], year: number, today: string): DatedCost[] {
  return events
    .flatMap((e) => {
      const own = Number(e.date.slice(0, 4))
      if (own !== year && !(e.yearly && own < year)) return []
      const month = `${year}-${e.date.slice(5, 7)}`
      if (month < today.slice(0, 7)) return []
      const saved = own === year ? (e.saved_rm ?? 0) : 0
      const to_find_sen = e.estimated_cost_rm === undefined ? null : Math.max(Math.round((e.estimated_cost_rm - saved) * 100), 0)
      return to_find_sen === 0 ? [] : [{ name: e.name, month, to_find_sen }]
    })
    .toSorted((a, b) => a.month.localeCompare(b.month))
}

export interface PlanYear {
  year: number
  /** The first and last month looked at: a running year starts after this month. */
  from: string
  through: string
  /** Months nothing covers, even with what earlier months leave. */
  short: { month: string; short_sen: number }[]
  short_total_sen: number
  /** Months that cost more than the pay but that earlier months cover: money to keep aside, not a problem. */
  keep_aside_for: string[]
  /** What all those months leave together. Below zero, the plan does not fit the pay. */
  left_over_sen: number
  /** Named beside the plan and never taken off it: some may be planned payments already. */
  dated_costs: DatedCost[]
}

/** The plan over what is left of one year. */
export function planYear(year: number, ahead: PlanAhead | null, costs: DatedCost[] = []): PlanYear | null {
  const months = ahead?.months.slice(1).filter((m) => m.month.startsWith(`${year}-`)) ?? []
  if (!months.length) return null
  const short = months.filter((m) => m.short_sen > 0).map(({ month, short_sen }) => ({ month, short_sen }))
  return {
    year,
    from: months[0]!.month,
    through: months.at(-1)!.month,
    short,
    short_total_sen: sum(short.map((m) => m.short_sen)),
    keep_aside_for: months.filter((m) => m.left_sen < 0 && m.short_sen === 0).map((m) => m.month),
    left_over_sen: sum(months.map((m) => m.left_sen)),
    dated_costs: costs,
  }
}

/** Whether the plan has anything to spare for a higher target. */
const hasRoom = (plan: PlanYear | null) =>
  plan !== null && plan.short.length === 0 && plan.left_over_sen >= sum(plan.dated_costs.map((c) => c.to_find_sen ?? 0))

/** What the plan does for a goal. Never how the user is doing. */
export type FitWord = 'does_not_reach' | 'tight' | 'early' | 'reaches'

export interface GoalFit {
  /** Planned transfers still to come, to December of the goal's year. */
  payments: number
  /** What the account would hold then if every one goes in and nothing else happens. */
  year_end_at_plan_sen: number
  /** How many could be missed and still reach the target. Below zero is how many are lacking. Null with no transfer planned. */
  spare_transfers: number | null
  /** The same December if this goal alone gave up its transfer, as far as needed, in every short month. Null when the plan's months are not known. */
  if_it_took_the_shortfall_sen: number | null
  word: FitWord | null
  /** The same word whatever the age of the balance: only to tell whether a written view still stands. */
  plan_word: FitWord | null
  /** Why there is no word. */
  silent: 'old_balance' | 'no_transfer' | null
  balance_checked: string | null
  /** One target the plan can hold, rounded down, for the user to look at. Null when there is nothing worth changing. */
  suggested: { target_sen: number; direction: 'lower' | 'raise' } | null
}

/** Round amounts, so a suggestion does not look more exact than it is: RM 100, 500 or 1,000. */
const stepFor = (sen: number) => (sen < 500_000 ? 10_000 : sen < 2_000_000 ? 50_000 : 100_000)

export function goalFit(goal: GoalView, numbers: GoalNumbers | null, { today, ahead, costs = [], checked, waiting = false, floor_sen = 0, set_cost = false }: {
  today: string
  ahead: PlanAhead | null
  /** Dated costs of the goal's year. */
  costs?: DatedCost[]
  /** The day the balance was last looked at. */
  checked: string | null
  /** This month's transfer is still to come. */
  waiting?: boolean
  /** Never suggest a target under this: what the user wants to keep for emergencies. */
  floor_sen?: number
  /** What it saves for has a published cost (Hajj): judged, but no other target is ever suggested. */
  set_cost?: boolean
}): GoalFit | null {
  // Gold is bought at a price nobody knows, and what Hajj costs is published, not chosen.
  if (goal.link?.kind !== 'account' || goal.progress?.unit !== 'RM' || !numbers) return null
  if (goal.done || goal.let_go || goal.someday || goal.year < Number(today.slice(0, 4))) return null

  const { held, target } = goal.progress
  const planned = numbers.planned_monthly_sen ?? 0
  const payments = numbers.months_left + (waiting ? 1 : 0)
  const end = held + planned * payments
  const spare = planned > 0 ? payments - Math.ceil(numbers.remaining / planned) : null

  // Only the months whose transfer is still to come can lose it.
  const month = today.slice(0, 7)
  const last = `${goal.year}-12`
  const known = ahead && ahead.months.at(-1)!.month >= last ? ahead : null
  const coming = known?.months.filter((m) => (waiting ? m.month >= month : m.month > month) && m.month <= last) ?? null
  const lost = coming && sum(coming.map((m) => Math.min(m.short_sen, planned)))
  const least = lost === null ? null : end - lost

  const silent = planned === 0 ? 'no_transfer' : !checked || day(today) - day(checked) > FRESH_DAYS ? 'old_balance' : null
  const plan_word: FitWord | null = spare === null
    ? null
    : end < target
      ? 'does_not_reach'
      : spare === 0 || (least !== null && least < target)
        ? 'tight'
        : spare * 2 >= payments
          ? 'early'
          : 'reaches'

  const word = silent ? null : plan_word

  const safe = Math.min(end - planned, least ?? Infinity)
  const step = stepFor(safe)
  const round = Math.floor(safe / step) * step
  const suggested: GoalFit['suggested'] = set_cost
    ? null
    : (word === 'does_not_reach' || word === 'tight') && round < target - step && round > held && round >= floor_sen
      ? { target_sen: round, direction: 'lower' }
      : word === 'early' && hasRoom(planYear(goal.year, known, costs)) && round > target + step
        ? { target_sen: round, direction: 'raise' }
        : null

  return { payments, year_end_at_plan_sen: end, spare_transfers: spare, if_it_took_the_shortfall_sen: least, word, plan_word, silent, balance_checked: checked, suggested }
}
