/**
 * A month in plain words for the Review screen. Pure. No finance terms: say what happened,
 * how it compares, and what to do.
 */
import { addMonths } from '../../core/month.ts'
import { THRESHOLDS } from './compute.ts'
import type { ClosedMonth, DraftMonth } from './schemas.ts'

export const STORY = {
  /** Within this share of usual spending counts as "about the same". */
  sameShare: 0.05,
}

export type Moved = Pick<Why, 'before' | 'moves' | 'rose'>

/** Why a month went over: what there was to spend, and how each part moved from the month before. */
export interface Why {
  text: string
  /** The month compared with, and what it had left. Null when it has no spending figures. */
  before: { month: string; left_sen: number } | null
  /** Largest push first; together they are exactly the difference between the two months. Above zero pushes over. */
  moves: { label: 'Bills' | 'Shops' | 'Savings' | 'Pay'; push_sen: number }[]
  /** Kinds of shop that rose most, at most two. */
  rose: { category: string; more_sen: number }[]
  /** Whether keeping to the everyday plan would have been enough. Null without a plan. */
  plan: string | null
  /** What to change, biggest effect first, at most two. */
  change: string[]
}

export interface PayPart {
  label: 'Credit cards' | 'Paid from bank' | 'Savings' | 'Left'
  amount_sen: number
  /** Of the month's income. */
  pct: number | null
}

export interface Story {
  /** The month is still open: figures can change. */
  so_far: boolean
  /** The answer in one sentence. */
  headline: string
  income_sen: number | null
  left_sen: number | null
  /** How far past the spending money the month went. Null when it did not. */
  over_sen: number | null
  why: Why | null
  /** The same comparison with the month before, for a month that did not go over. */
  moved: Moved | null
  /** Said when something is unpaid: what would be left once it is. */
  after: string | null
  /** What `left_sen` is about: this month's own spending, or, in months closed before that was worked out, the bank. */
  left_of: 'spending' | 'bank'
  /** Where the pay went. The parts add up to it, so Left is below zero when it was not enough. Empty with no income. */
  pay: PayPart[]
  usual: { tone: 'more' | 'less' | 'same' | 'unknown'; text: string }
  saving: { pct: number; target: number; status: 'met' | 'near' | 'far'; text: string } | null
}

const money = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rm = (sen: number) => `RM ${money.format(Math.abs(sen) / 100)}`
const things = (n: number) => (n === 1 ? '1 thing is' : `${n} things are`)

function usual(month: DraftMonth | ClosedMonth): Story['usual'] {
  const { average_spend_sen: average, months_used: used } = month.trend
  if (month.status === 'draft' && month.owed.length > 0) {
    return { tone: 'unknown', text: `Too early to compare: ${things(month.owed.length)} still to pay.` }
  }
  if (average === null) {
    return { tone: 'unknown', text: 'Nothing to compare with yet. This appears after your first closed month.' }
  }
  const difference = month.totals.spend_sen - average
  if (Math.abs(difference) <= average * STORY.sameShare) return { tone: 'same', text: 'You paid out about the same as your recent average.' }
  const basis = used.length === 1 ? 'your last closed month' : `your last ${used.length} months`
  const tone = difference > 0 ? 'more' : 'less'
  return { tone, text: `You paid out ${rm(difference)} ${tone} than your recent average (${basis}).` }
}

function saving(month: DraftMonth | ClosedMonth): Story['saving'] {
  const { shares, totals } = month
  if (!shares || totals.income_sen === null) return null
  const base = { pct: shares.saved_pct, target: shares.saved_target_pct, status: shares.saved_status }
  const waiting = month.savings.filter((s) => !s.done)
  const { spending } = month

  // Saving while going over is partly moving money round, so say what was really kept.
  if (spending && spending.left_sen < 0 && totals.savings_sen > 0 && waiting.length === 0) {
    const kept = spending.left_sen + spending.savings_sen
    const moved = `You moved ${rm(spending.savings_sen)} to savings, then overspent`
    if (kept <= 0) return { ...base, text: `${moved} by at least as much. Nothing was really saved.` }
    const pct = Math.round((kept / spending.income_sen) * 100)
    return { ...base, text: `${moved}. Only ${rm(kept)} (${pct}%) was really saved${pct < base.target ? `, short of your ${base.target}% goal` : ''}.` }
  }

  if (month.status === 'draft' && waiting.length > 0) {
    return { ...base, text: `${rm(waiting.reduce((sum, s) => sum + s.amount_sen, 0))} is still to transfer to savings.` }
  }
  if (base.status === 'met') return { ...base, text: `You saved ${base.pct}%. That meets your ${base.target}% goal.` }
  const short = Math.max(Math.round((totals.income_sen * base.target) / 100) - totals.savings_sen, 0)
  return { ...base, text: `You saved ${base.pct}%. ${rm(short)} more would reach your ${base.target}% goal.` }
}

type Month = DraftMonth | ClosedMonth

/** Straight about the plan: was it broken, or was it never affordable? */
function againstPlan(spent: number, over: number, planned: number | undefined): string | null {
  if (!planned) return null
  const past = spent - planned
  if (past <= 0) return `That is within your ${rm(planned)} plan, so the plan itself is more than you could afford.`
  const still = over - past
  return `You planned ${rm(planned)} and went ${rm(past)} past it. ${still > 0 ? `Keeping to the plan would still have left you ${rm(still)} over.` : 'Keeping to the plan would have avoided this.'}`
}

/** Not places to cut: one is what could not be sorted, the other is already counted as a bill. */
const NOT_A_HABIT = new Set(['other', 'bills'])

function toChange(month: Month, room: number, spent: number): string[] {
  // The limit itself is said once, for the month ahead (`ahead.ts`).
  const first = room > 0 ? [] : ['Spending less at the shops cannot fix this alone. Bring down a bill, or what you save.']
  const [category, sen] = Object.entries(month.variable_by_category_sen).filter(([name]) => !NOT_A_HABIT.has(name)).sort((a, b) => b[1] - a[1])[0] ?? []
  if (!category || !sen || spent <= 0) return first
  return [...first, `Start with ${category}: ${rm(sen)}, ${Math.round((sen / spent) * 100)}% of what you spent and the biggest part of it.`]
}

/** How each part moved from the month right before. Only when both counted purchases: otherwise the parts would not add up. */
function movedFrom(month: Month, before: Month | undefined): Moved {
  const now = month.spending
  const then = before?.month === addMonths(month.month, -1) ? before.spending : null
  if (!now || !then || then.spent_sen === null || now.spent_sen === null) return { before: null, moves: [], rose: [] }
  const all: Why['moves'] = [
    { label: 'Bills', push_sen: now.bills_sen - then.bills_sen },
    { label: 'Shops', push_sen: now.spent_sen - then.spent_sen },
    { label: 'Savings', push_sen: now.savings_sen - then.savings_sen },
    { label: 'Pay', push_sen: then.income_sen - now.income_sen },
  ]
  const rose = Object.entries(month.variable_by_category_sen)
    .map(([category, sen]) => ({ category, more_sen: sen - (before!.variable_by_category_sen[category] ?? 0) }))
    .filter((c) => c.more_sen > THRESHOLDS.categoryRiseSen)
    .sort((a, b) => b.more_sen - a.more_sen)
    .slice(0, 2)
  return {
    before: { month: before!.month, left_sen: then.left_sen },
    moves: all.filter((m) => m.push_sen !== 0).sort((a, b) => b.push_sen - a.push_sen),
    rose,
  }
}

function whyOver(month: Month, before: Month | undefined, planned: number | undefined): Why | null {
  const now = month.spending
  if (!now || now.left_sen >= 0) return null
  const room = now.income_sen - now.bills_sen - now.savings_sen
  const spent = now.spent_sen ?? 0
  const text = room < 0
    ? `Bills and savings alone came to ${rm(room)} more than your money.${spent > 0 ? ` You also spent ${rm(spent)}.` : ''}`
    : `Bills and savings left ${rm(room)} to spend. You spent ${rm(spent)}.`
  const honest = { plan: now.spent_sen === null ? null : againstPlan(spent, -now.left_sen, planned), change: toChange(month, room, spent) }

  return { text, ...movedFrom(month, before), ...honest }
}

function headline(month: DraftMonth | ClosedMonth): string {
  const open = month.status === 'draft'
  const { spending, totals } = month
  if (spending) {
    const { left_sen: left, spent_sen: spent } = spending
    if (left < 0) return `You ${open ? 'have overspent' : 'overspent'} by ${rm(left)}.`
    if (spent === null) return `${rm(left)} to spend this month, before any purchases are counted.`
    return open ? `You have ${rm(left)} of spending money left.` : `You had ${rm(left)} of spending money left.`
  }
  // Months closed before spending money was worked out keep the bank view.
  const { income_sen: income, left_over_sen: left } = totals
  if (income === null || left === null) return 'No income entered for this month yet.'
  if (left < 0) return `You ${open ? 'have paid out' : 'paid out'} ${rm(left)} more than your ${rm(income)} income.`
  return open ? `You still have ${rm(left)} of ${rm(income)} income.` : `You had ${rm(left)} left from ${rm(income)} income.`
}

/** What is in the bank, which the card statement comes out of. */
function bank(month: DraftMonth | ClosedMonth): string | null {
  const { left_after_sen: left } = month.totals
  if (!month.spending || left === null) return null
  const waiting = month.owed.length > 0 ? ' once everything due is paid' : ''
  const unknown = month.owed.some((o) => o.amount_sen === null) ? ', not counting amounts you have not entered' : ''
  return `In your bank: ${left < 0 ? `${rm(left)} short` : `${rm(left)} left`}${waiting}, card statement included${unknown}.`
}

function after(month: DraftMonth | ClosedMonth): string | null {
  const { left_after_sen: left } = month.totals
  if (month.owed.length === 0 || left === null) return null
  const unknown = month.owed.some((o) => o.amount_sen === null) ? ', not counting amounts you have not entered' : ''
  return `After what is still to pay: ${left < 0 ? `${rm(left)} short` : `${rm(left)} left`}${unknown}.`
}

/**
 * `before` is the month right before, when there is one: it says what changed in a month that went over.
 * `planned_sen` is what was planned for everyday spending that month.
 */
export function storyOf(month: Month, before?: Month, planned_sen?: number): Story {
  const { totals } = month
  const { spending } = month
  const { income_sen: income, left_after_sen: left } = totals
  // Where pay goes, still to pay included. Bills on a card are inside its statement, so they are not a part of their own.
  const cards = month.cards.reduce((sum, c) => sum + c.statement_sen, 0)
  const savings = month.savings.reduce((sum, s) => sum + s.amount_sen, 0)
  const part = (label: PayPart['label'], amount_sen: number) => ({ label, amount_sen, pct: income ? Math.round((amount_sen / income) * 100) : null })

  return {
    so_far: month.status === 'draft',
    headline: headline(month),
    income_sen: totals.income_sen,
    left_sen: spending ? spending.left_sen : totals.left_over_sen,
    left_of: spending ? 'spending' : 'bank',
    over_sen: spending && spending.left_sen < 0 ? -spending.left_sen : null,
    why: whyOver(month, before, planned_sen),
    moved: spending && spending.left_sen >= 0 ? movedFrom(month, before) : null,
    after: spending ? bank(month) : after(month),
    pay: income === null || left === null
      ? []
      : [part('Credit cards', cards), part('Paid from bank', income - left - cards - savings), part('Savings', savings), part('Left', left)],
    usual: usual(month),
    saving: saving(month),
  }
}
