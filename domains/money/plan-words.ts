/** The one sentence under Planning's large words, and the one thing worth trying. Pure, so the words are tested. */
import { SHOWN, type MonthAhead } from './plan-months.ts'
import type { Real } from './plan-real.ts'
import type { Change } from './plan-try.ts'
import type { Plan } from './plan.ts'
import type { Setup } from './schemas.ts'
import { rm } from './story.ts'

/** A month by its name alone, for a sentence about the months just ahead. */
export const monthWord = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
const toSen = (amount: number) => Math.round(amount * 100)
const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
const title = (word: string) => `${word[0]!.toUpperCase()}${word.slice(1)}`

export interface Said {
  text: string
  /** Red is bad now, amber is going bad. */
  tone: 'red' | 'amber' | null
}

/** What a usual month leaves if the shops get what they usually get, not what was planned. Null when not known. */
export const atUsualShopping = (plan: Plan, real: Real | null): number | null =>
  real?.shop && plan.totals.balance_sen !== null ? plan.totals.balance_sen + plan.totals.everyday_sen - real.shop.sen : null

export interface Trouble {
  month: string
  short_sen: number
  /** The dated costs that make it short. Empty when nothing covers the month even without them. */
  costs: string[]
}

/**
 * The first month in trouble: one a dated cost makes short, unless a month before it is short without
 * any. The sentence, the thin line and the chart all name this one.
 */
export function firstTrouble(months: MonthAhead[]): Trouble | null {
  const plain = months.findIndex((m, i) => i > 0 && (m.short_sen ?? 0) > 0)
  const costly = months.findIndex((m) => m.costs.length > 0 && (m.short_with_costs_sen ?? 0) > 0)
  if (costly >= 0 && (plain < 0 || costly <= plain)) return { month: months[costly]!.month, short_sen: months[costly]!.short_with_costs_sen!, costs: months[costly]!.costs.map((c) => c.name) }
  return plain < 0 ? null : { month: months[plain]!.month, short_sen: months[plain]!.short_sen!, costs: [] }
}

/** What dated costs leave a month short by, as planned. 0 when it has none, or still fits with them. */
export const shortWithCosts = (m: MonthAhead) => (m.costs.length ? (m.short_with_costs_sen ?? 0) : 0)

const costNames = (m: MonthAhead) => (m.costs.length > 2 ? 'dated costs' : listed(m.costs.map((c) => c.name)))

/**
 * The line under a Dashboard month tile when the whole month is short as planned, in Planning's figure.
 * `overSaid`: the tile's own figure already says the month is over without its dated costs.
 */
export function wholeMonthShort(m: MonthAhead, overSaid = false): string | null {
  const short = shortWithCosts(m)
  if (short > 0) return `With ${costNames(m)}, ${monthWord(m.month)} is ${rm(short)} short as planned.`
  return !overSaid && m.left_sen !== null && m.left_sen < 0 ? `${monthWord(m.month)} is ${rm(-m.left_sen)} over as planned.` : null
}

/** “, even if you keep what February leaves”: what the figure already counts on. */
function keeping(months: MonthAhead[], month: string): string {
  const saving = months.slice(1, months.findIndex((m) => m.month === month)).filter((x) => (x.left_sen ?? 0) > 0).map((x) => monthWord(x.month))
  return saving.length ? `, even if you keep what ${listed(saving.slice(-3))} ${saving.length === 1 ? 'leaves' : 'leave'}` : ''
}

/** The first that applies of: no pay, over, a month short, a dated cost, usual shopping, all fits. */
export function planSentence(plan: Plan, months: MonthAhead[], real: Real | null): Said {
  const { pay_sen, balance_sen } = plan.totals
  if (pay_sen === null) return { text: 'Add your pay in Setup to see what is left.', tone: null }
  if (balance_sen !== null && balance_sen < 0) return { text: `This plan is ${rm(-balance_sen)} more than your take-home pay.`, tone: 'red' }

  const now = months[0]
  if (now && now.left_sen !== null && now.left_sen < 0) return { text: `${monthWord(now.month)} is ${rm(-now.left_sen)} over as planned.`, tone: 'red' }
  const trouble = firstTrouble(months)
  if (trouble) {
    const short = `${monthWord(trouble.month)} is ${rm(trouble.short_sen)} short${keeping(months, trouble.month)}.`
    return { text: trouble.costs.length ? `With ${listed(trouble.costs)}, ${short}` : short, tone: 'amber' }
  }
  const usual = atUsualShopping(plan, real)
  if (usual !== null && usual < 0) return { text: `At your usual shopping, this plan is ${rm(-usual)} short.`, tone: 'amber' }
  if (!months.length || months.some((m) => m.short_sen === null)) return { text: 'Add everyday spending to see whether the months fit.', tone: null }
  return { text: `Every month to ${monthWord(months[Math.min(SHOWN, months.length) - 1]!.month)} fits.`, tone: null }
}

export interface Tip {
  text: string
  /** What "Try it" puts into the trial. */
  change?: Change | undefined
}

/** One tip, only when it is true of this plan. */
export function planTip(setup: Setup, plan: Plan, months: MonthAhead[], real: Real | null): Tip | null {
  const low = real?.kinds
    .filter((k) => k.off === 'low' && k.lines.length > 0)
    .sort((a, b) => b.usual_sen! - b.planned_sen - (a.usual_sen! - a.planned_sen))[0]
  if (low) {
    const line = low.lines.length === 1 && setup.everyday.some((e) => e.id === low.lines[0]) ? low.lines[0] : undefined
    return {
      text: `${title(low.category)} is planned at ${rm(low.planned_sen)}. Your usual is ${rm(low.usual_sen!)}, and ${low.past} of ${real!.months.length} full months went past the plan.`,
      change: line ? { kind: 'amount', target: `everyday:${line}`, amount_rm: low.usual_sen! / 100 } : undefined,
    }
  }
  const yearly = setup.commitments.filter((c) => plan.commitments[c.id]?.status === 'current' && c.due_months && c.due_months.length <= 2)
  const spread = yearly.reduce((total, c) => total + plan.commitments[c.id]!.monthly_sen, 0)
  const next = months.slice(1).find((m) => m.lands.some((l) => yearly.some((c) => c.name === l.name)))
  if (spread > 0 && next && (plan.totals.balance_sen ?? -1) >= 0) {
    const at = next.lands.filter((l) => yearly.some((c) => c.name === l.name)).reduce((total, l) => total + l.sen, 0)
    return { text: `${rm(spread)} of each month is for yearly bills. ${monthWord(next.month)} needs ${rm(at)} at once, so this works only if you leave it there.` }
  }
  if (plan.totals.back_sen > 0) {
    const who = [...new Set(setup.commitments.filter((c) => c.for_someone && toSen(c.for_someone.back_rm) > 0 && plan.commitments[c.id]?.status === 'current').map((c) => c.for_someone!.who))]
    return { text: `${rm(plan.totals.back_sen)} of what is left depends on ${listed(who)} paying you back.` }
  }
  return null
}
