/**
 * What a month has to spend and what to hold it to, for Review: the one place that says a limit.
 * Room is that month's own spending money before any purchase, so it can never disagree with the
 * headline. Pure. Money is integer sen.
 */
import { addMonths, daysUntil, lastDay } from '../../core/month.ts'
import { isCurrent, isOnce, neverPaid } from './assemble.ts'
import type { Category } from './categories.ts'
import type { Commitment } from './schemas.ts'
import { rm } from './story.ts'

/** Not places to hold back: one is what could not be sorted, the other is already counted as a bill. */
const NOT_A_LIMIT = new Set<string>(['other', 'bills'])

export interface AheadInput {
  month: string
  /** The month's own figures. Null when no pay is entered. */
  spending: { income_sen: number; bills_sen: number; savings_sen: number; estimated_bills: number } | null
  commitments: Commitment[]
  /** Planned everyday spending, by kind. */
  everyday: { category: Category; amount_sen: number }[]
  /** What others usually give back for payments made for them. Not in the room until it arrives. */
  back_sen: number
  /** Dated events of the month. They are not in the plan, so they are named and never taken off. */
  events: { name: string; cost_sen: number | null }[]
  /** The latest finished month: what it spent, and what was usual by kind. */
  before: {
    month: string
    spent_sen: number | null
    categories: Record<string, number>
    usual: Record<string, { usual_sen: number; above: boolean; excess_sen: number }>
  } | null
  /** An open goal about one kind of spending: its own limit wins. */
  goal: { category: string; limit_sen: number } | null
  /** The opportunity Claude chose as the most important, as its id. */
  top_ref: string | null
}

/** A limit this far used is worth a word, while there are days left to act in. */
export const WARN = { share: 0.9, daysLeft: 7, staleDays: 5, weekRoundSen: 1000, most: 2 }

/** What is known of a month that is running. */
export interface RunningInput {
  today: string
  spent_sen: number | null
  /** The last day purchases are counted to. */
  through: string | null
  /** Counted by a sync from Belanja, so quiet days are really quiet. */
  synced: boolean
  /** What is left in the bank once everything due is paid, and whether an amount is still missing. */
  bank: { left_sen: number; spending_left_sen: number; missing: boolean } | null
  /** The month after, when its plan goes past the pay. */
  next_over: { month: string; over_sen: number } | null
  /** The first later month that nothing covers. */
  short: { month: string; short_sen: number } | null
  past: { category: string; now_sen: number; usual_sen: number; months: number } | null
}

export interface Running {
  /** How much of the limit is used, or that nothing is counted yet. */
  used: string | null
  /** What is left of the limit, by the week. */
  weekly: string | null
  /** The last sync is too old to say what is left. */
  stale: boolean
  /** The limit passed or nearly so, which the Dashboard says too. */
  limit: { text: string; tone: 'red' | 'amber' | null } | null
  /** At most two. Red is bad now, amber is going bad, neither is worth knowing early. */
  warnings: { text: string; tone: 'red' | 'amber' | null }[]
  /** A plain fact, never a warning. */
  fact: string | null
}

const day = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** The rest of a running month: counted to the last day on record, never to today, and never projected. */
export function runningOf(month: string, limit_sen: number | null, input: RunningInput): Running {
  const { today, spent_sen, through, synced, bank, next_over, short, past } = input
  const stale = synced && through !== null && daysUntil(today, through) >= WARN.staleDays
  const counted = spent_sen !== null && through !== null
  const daysLeft = counted ? lastDay(month) - Number(through.slice(8, 10)) : 0

  let used: string | null = null
  let weekly: string | null = null
  let limit: Running['warnings'][number] | null = null
  if (limit_sen !== null) {
    used = counted ? `${rm(spent_sen)} of your ${rm(limit_sen)} limit used, counted to ${day(through)}.` : 'No purchases counted yet.'
    if (counted) {
      const left = limit_sen - spent_sen
      if (left < 0) limit = { text: `${rm(left)} past your limit, as of ${day(through)}.`, tone: 'red' }
      else if (spent_sen >= limit_sen * WARN.share && daysLeft >= WARN.daysLeft) limit = { text: stale ? `Nearly at your limit, as of ${day(through)}.` : `Nearly at your limit with ${daysLeft} days to go.`, tone: 'amber' }
      if (left > 0 && synced && !stale && daysLeft >= WARN.daysLeft) {
        const week = Math.floor(Math.min((left / daysLeft) * 7, left) / WARN.weekRoundSen) * WARN.weekRoundSen
        if (week > 0) weekly = `${rm(left)} of your limit left and ${daysLeft} days to go, about ${rm(week)} a week.`
      }
    }
  }

  const warnings: Running['warnings'] = [
    next_over && { text: `${name(next_over.month)} is ${rm(next_over.over_sen)} over your pay before it starts.`, tone: 'amber' as const },
    limit,
    bank && bank.left_sen < 0 && bank.spending_left_sen >= 0 && {
      text: `The card bill and bills leave your bank ${bank.missing ? 'at least ' : ''}${rm(bank.left_sen)} short. That bill is mostly last month’s buying.`,
      tone: 'amber' as const,
    },
    short && short.month !== next_over?.month && { text: `${name(short.month)} is ${rm(short.short_sen)} short, even with what earlier months leave.`, tone: null },
  ].filter((w): w is Running['warnings'][number] => Boolean(w))

  return {
    used,
    weekly,
    stale,
    limit,
    warnings: warnings.slice(0, WARN.most),
    fact: past && `${past.category[0]!.toUpperCase()}${past.category.slice(1)} is ${rm(past.now_sen)} so far, past your usual whole month of ${rm(past.usual_sen)} (${past.months} months).`,
  }
}

export interface AheadKind {
  category: string
  limit_sen: number
  from: 'goal' | 'usual'
}

export interface Ahead {
  month: string
  /** Income less bills and savings. Null without pay. */
  room_sen: number | null
  /** What to hold everyday spending to: the smaller of the room and the plan. Null with nothing to spend. */
  limit_sen: number | null
  kind: AheadKind | null
  /** The plain fact: what there is to spend. */
  room: string
  /** What the last month spent. */
  spent: string | null
  /** What plans that ended leave free each month. */
  freed_sen: number
  /** What is different that month. */
  lands: string[]
  /** One or two limits, or none. */
  limits: string[]
  /** What the figures rest on. */
  notes: string[]
  /** Only for the month that is running. */
  running?: Running
}

const name = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const toSen = (amount: number) => Math.round(amount * 100)

function landing({ month, commitments, events }: AheadInput): { lines: string[]; freed_sen: number } {
  const due = commitments.filter((c) => isCurrent(c, month) && (isOnce(c) || (c.due_months && c.due_months.length <= 2 && c.due_months.includes(Number(month.slice(5))))))
  const finished = commitments.filter((c) => c.active && c.ends === addMonths(month, -1) && !isOnce(c) && !neverPaid(c))
  const freed = sum(finished.map((c) => toSen(c.amount_rm)))
  const lines = [
    ...due.map((c) => {
      const sen = toSen(c.amount_rm)
      // Once a year is the one that catches people, so it is also said by the month.
      const spread = c.due_months?.length === 1 ? ` Once a year, so ${rm(Math.ceil(sen / 12))} a month put aside covers it.` : ''
      return `${c.name} is due: ${rm(sen)}.${spread}`
    }),
    ...(finished.length ? [`${finished.map((c) => c.name).join(' and ')} ${finished.length === 1 ? 'has' : 'have'} ended: ${rm(freed)} a month free.`] : []),
    ...events.map((e) => `${e.name}${e.cost_sen === null ? '' : `, about ${rm(e.cost_sen)},`} is not in the plan.`),
  ]
  return { lines, freed_sen: freed }
}

function kindOf(input: AheadInput): AheadKind | null {
  const { goal, before, top_ref } = input
  if (goal && !NOT_A_LIMIT.has(goal.category)) return { category: goal.category, limit_sen: goal.limit_sen, from: 'goal' }
  const usual = before?.usual ?? {}
  const held = (category: string): AheadKind => ({ category, limit_sen: usual[category]!.usual_sen, from: 'usual' })
  const above = Object.keys(usual).filter((c) => usual[c]!.above && !NOT_A_LIMIT.has(c))
  const chosen = top_ref?.startsWith('category:') ? top_ref.slice('category:'.length) : null
  if (chosen && above.includes(chosen)) return held(chosen)
  const most = above.sort((a, b) => usual[b]!.excess_sen - usual[a]!.excess_sen)[0]
  return most ? held(most) : null
}

export function aheadOf(input: AheadInput): Ahead {
  const { month, spending, everyday, back_sen, before } = input
  const { lines: lands, freed_sen } = landing(input)
  if (!spending) {
    return { month, room_sen: null, limit_sen: null, kind: null, room: `Add your pay to see what ${name(month)} can hold.`, spent: null, freed_sen, lands, limits: [], notes: [] }
  }
  const room_sen = spending.income_sen - spending.bills_sen - spending.savings_sen
  const notes = [
    spending.estimated_bills > 0 && `${spending.estimated_bills === 1 ? '1 bill is' : `${spending.estimated_bills} bills are`} counted at the usual amount.`,
    back_sen > 0 && `${rm(back_sen)} more if others pay their part.`,
  ].filter((note): note is string => Boolean(note))

  if (room_sen <= 0) {
    const short = room_sen < 0 ? `Bills and savings come to ${rm(room_sen)} more than your money.` : 'Bills and savings take all of your money.'
    return { month, room_sen, limit_sen: null, kind: null, room: `${short} Spending less at the shops cannot fix this alone.`, spent: null, freed_sen, lands, limits: [], notes }
  }

  const planned = sum(everyday.map((e) => e.amount_sen))
  const limit_sen = planned > 0 ? Math.min(room_sen, planned) : room_sen
  const found = kindOf(input)
  const kind = found && found.limit_sen < limit_sen ? found : null
  const spent = before?.spent_sen ?? null
  // A limit below the room is the plan's, and says so: otherwise two amounts to spend seem to disagree.
  const limits = [`Keep everyday spending within ${rm(limit_sen)}${planned > 0 && planned < room_sen ? ', your plan' : ''}.`]
  if (kind) {
    const last = before?.categories[kind.category]
    limits.push(`Keep ${kind.category} within ${rm(kind.limit_sen)}, your ${kind.from === 'goal' ? 'goal' : 'usual'}${last && before ? `. ${name(before.month)} was ${rm(last)}` : ''}.`)
    const plan = sum(everyday.filter((e) => e.category === kind.category).map((e) => e.amount_sen))
    if (plan > 0 && kind.limit_sen > plan) limits.push(`Your plan gives ${kind.category} ${rm(plan)}, less than that.`)
  }
  return {
    month,
    room_sen,
    limit_sen,
    kind,
    room: `${rm(room_sen)} to spend after bills and savings.`,
    spent: spent !== null && before ? `You spent ${rm(spent)} in ${name(before.month)}.` : null,
    freed_sen,
    lands,
    limits,
    notes,
  }
}
