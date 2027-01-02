/**
 * Holds the loans on a card against the bank's own statements: is the month it ends right, is the amount.
 * Pure, and runs in the browser, so the answer follows what is being typed. It only suggests.
 *
 * Months here are the month a statement is paid, never the day of the charge (docs/decisions.md).
 * A bank counts payments billed, the one on this statement included.
 */
import { addMonths, monthIndex } from '../../core/month.ts'
import { isDue } from './assemble.ts'
import { company, names, type ReadStatement } from './regular.ts'
import type { Commitment } from './schemas.ts'

/** An instalment plan as the latest statement that shows it prints it. */
export interface BankPlan {
  card_id: string
  description: string
  amount_sen: number
  /** The month that statement is paid. */
  month: string
  paid: number
  of: number
  /** From the statement's own table, when it has one and agrees with this line (`statement-facts.ts`). */
  price_sen?: number | null
}

/** The latest read statement of a card: what was on it at all. */
export interface LatestStatement {
  card_id: string
  month: string
  amounts_sen: number[]
}

export interface LoanFix {
  key: string
  id: string
  name: string
  started: string
  ends: string
  /** The bank's amount, when it is another one than yours. Null when yours is right. */
  amount_sen: number | null
  /** The price the bank split, when you have none. */
  price_sen: number | null
  why: string
  /** Nothing you wrote is wrong: the bank only knows more. */
  fills: boolean
}

export interface LoanCheck {
  id: string
  /** `absent`: due, and its card's latest statement does not have it. */
  verdict: 'agrees' | 'differs' | 'absent' | 'cannot_tell'
  /** The statement it rests on, by card and the month it is paid. */
  card_id: string
  month: string
  /** The bank's count on that statement. Null when it shows none. */
  count: { paid: number; of: number } | null
  /** One sentence for the opened row. */
  why: string
  fix: LoanFix | null
}

export const EXACT_SEN = 5
export const ROUNDED_SEN = 50
/** "2/ 6 INSTALMENT" or ":005/030" at the end of a line. */
export const COUNT = /[\s:-]*(\d{1,3})\s*\/\s*(\d{1,3})(?:\s*INSTAL\w*)?\s*$/i

export const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const monthName = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
export const firstOf = (p: BankPlan) => addMonths(p.month, 1 - p.paid)
export const lastOf = (p: BankPlan) => addMonths(p.month, p.of - p.paid)
export const countOf = (p: BankPlan) => `Payment ${p.paid} of ${p.of} was on the statement paid in ${monthName(p.month)}`

/** Each instalment plan on the statements, at its latest count. */
export function plansOn(statements: ReadStatement[]): BankPlan[] {
  const plans: BankPlan[] = []
  for (const s of [...statements].sort((a, b) => a.month.localeCompare(b.month))) {
    for (const charge of s.charges) {
      const count = COUNT.exec(charge.description)
      if (!count) continue
      const [paid, of] = [Number(count[1]), Number(count[2])]
      if (paid < 1 || of < 2 || paid > of) continue
      const description = charge.description.replace(COUNT, '').trim()
      const next = { card_id: s.card_id, description, amount_sen: charge.amount_sen, month: s.month, paid, of }
      const at = plans.findIndex((p) => p.card_id === s.card_id && p.of === of && p.month < s.month && p.paid < paid && company(p.description) === company(description) && Math.abs(p.amount_sen - charge.amount_sen) <= ROUNDED_SEN)
      if (at < 0) plans.push(next)
      else plans[at] = next
    }
  }
  return plans
}

export function latestOf(statements: ReadStatement[]): LatestStatement[] {
  const latest = new Map<string, LatestStatement>()
  for (const s of statements) {
    if ((latest.get(s.card_id)?.month ?? '') < s.month) latest.set(s.card_id, { card_id: s.card_id, month: s.month, amounts_sen: s.charges.map((c) => c.amount_sen) })
  }
  return [...latest.values()]
}

/** An older statement than this says nothing about what is charged now. */
const RECENT = 2

const sen = (c: Commitment) => Math.round(c.amount_rm * 100)

/** How sure it is that a plan is this loan, 0 the surest. Null when it is not. */
function rankOf(c: Commitment, plan: BankPlan): number | null {
  const gap = Math.abs(sen(c) - plan.amount_sen)
  const named = names(c.name, plan.description)
  if (named && gap <= EXACT_SEN) return 0
  // The last payment takes up the rounding of all the others.
  if (named && gap <= Math.max(ROUNDED_SEN, plan.paid === plan.of ? plan.of : 0)) return 1
  if (gap <= EXACT_SEN && c.card_id === plan.card_id) return 2
  if (c.kind !== 'installment') return null
  // The same name, card and months at another price: the price is what differs, not a new loan.
  if (named && c.card_id === plan.card_id && c.ends === lastOf(plan)) return 3
  return gap <= EXACT_SEN ? AMOUNT_ONLY : null
}
const AMOUNT_ONLY = 4

/** How far the months typed are from the bank's. Nothing typed is the furthest. */
const monthsOff = (c: Commitment, plan: BankPlan) => (c.ends ? Math.abs(monthIndex(c.ends) - monthIndex(lastOf(plan))) : 999)

interface Pair { c: Commitment; plan: BankPlan; rank: number; off: number; gap: number }

/** Each plan goes to one loan, the surest pairs first whatever the order of the lines. Equal claims go to nobody. */
function pair(commitments: Commitment[], plans: BankPlan[]) {
  const pairs: Pair[] = commitments
    .flatMap((c) => plans.flatMap((plan) => {
      const rank = rankOf(c, plan)
      return rank === null ? [] : [{ c, plan, rank, off: monthsOff(c, plan), gap: Math.abs(sen(c) - plan.amount_sen) }]
    }))
    .sort((a, b) => a.rank - b.rank || a.off - b.off || a.gap - b.gap)
  const matched: Pair[] = []
  const tied: Pair[] = []
  const used = new Set<Commitment | BankPlan>()
  for (const p of pairs) {
    if (used.has(p.c) || used.has(p.plan)) continue
    // With the months agreeing it does not matter which of two equal ones it is.
    const same = p.off === 0 ? [] : pairs.filter((q) => q !== p && q.rank === p.rank && q.off === p.off && (q.c === p.c) !== (q.plan === p.plan) && !used.has(q.c) && !used.has(q.plan))
    for (const q of [p, ...same]) used.add(q.c).add(q.plan)
    if (same.length) tied.push(p, ...same)
    else matched.push(p)
  }
  return { matched, tied, left: plans.filter((plan) => !used.has(plan)) }
}

/** What to change, when something typed is not what the bank says. */
function fixFor({ c, plan }: Pair): LoanFix | null {
  const [started, ends] = [firstOf(plan), lastOf(plan)]
  const amount_sen = Math.abs(sen(c) - plan.amount_sen) > ROUNDED_SEN && plan.paid < plan.of ? plan.amount_sen : null
  const price_sen = c.price_rm ? null : (plan.price_sen ?? null)
  const [firstWrong, lastWrong] = [Boolean(c.started) && c.started !== started, c.ends !== ends]
  if (c.started && !firstWrong && !lastWrong && amount_sen === null && price_sen === null) return null
  const count = countOf(plan)
  const early = c.ends === addMonths(ends, -1) && (!c.started || c.started === addMonths(started, -1))
  const why = [
    lastWrong
      ? `${count}, so the last is ${monthName(ends)}. ${c.ends ? `You have ${monthName(c.ends)}.` : 'You have no last month.'}${early ? ' It looks counted from the day it was charged: here a payment belongs to the month its statement is paid.' : ''}`
      : firstWrong
        ? `${count}, so the first was ${monthName(started)}. You have ${monthName(c.started!)}.`
        : amount_sen === null && !c.started ? `${count}. Adding the first month shows how far along it is.` : `${count}.`,
    amount_sen !== null && `It took ${rm(amount_sen)}. You have ${rm(sen(c))}.`,
  ].filter(Boolean).join(' ')
  return { key: `fix:${c.id}:${started}:${ends}:${amount_sen ?? ''}`, id: c.id, name: c.name, started, ends, amount_sen, price_sen, why, fills: !firstWrong && !lastWrong && amount_sen === null }
}

export function checkLoans({ month, commitments, plans, latest }: {
  /** The month it is now: a plan that finished before it is not compared. */
  month: string
  commitments: Commitment[]
  plans: BankPlan[]
  latest: LatestStatement[]
}): { checks: LoanCheck[]; left: BankPlan[] } {
  const { matched, tied, left } = pair(commitments, plans.filter((p) => lastOf(p) >= month))
  const since = (plan: BankPlan) => latest.find((s) => s.card_id === plan.card_id && s.month > plan.month)
  // Paid off early: its months are history, not something to put back.
  const compared = (c: Commitment) => c.kind === 'installment' && c.active && !c.settled
  const checks: LoanCheck[] = []
  const add = (c: Commitment, check: Omit<LoanCheck, 'id'>) => {
    if (compared(c) && !checks.some((x) => x.id === c.id)) checks.push({ id: c.id, ...check })
  }

  for (const p of matched) {
    const { card_id, paid, of } = p.plan
    const at = { card_id, month: p.plan.month, count: { paid, of } }
    if (p.rank === AMOUNT_ONLY) {
      add(p.c, { ...at, fix: null, verdict: 'cannot_tell', why: `An instalment of the same amount, payment ${paid} of ${of}, is on ${p.c.card_id ? 'another' : 'a'} card. If it is this one, choose that card under Edit.` })
      continue
    }
    const fix = fixFor(p)
    const gone = since(p.plan)
    if (fix && !fix.fills) add(p.c, { ...at, fix, verdict: 'differs', why: fix.why })
    else if (gone) add(p.c, { ...at, fix, verdict: 'absent', why: `${countOf(p.plan)}, but it is not on the one paid in ${monthName(gone.month)}.` })
    else add(p.c, { ...at, fix, verdict: 'agrees', why: `Your card statement says the same: payment ${paid} of ${of}, paid in ${monthName(p.plan.month)}.` })
  }
  for (const { c, plan } of tied) {
    add(c, { card_id: plan.card_id, month: plan.month, count: null, fix: null, verdict: 'cannot_tell', why: `More than one instalment of ${rm(plan.amount_sen)} could be this one, so compare its last month with the statement paid in ${monthName(plan.month)} yourself.` })
  }
  // A pay-later plan is one part of a repayment, so its absence says nothing.
  for (const c of commitments) {
    const card = latest.find((s) => s.card_id === c.card_id)
    if (!card || card.month < addMonths(month, -RECENT) || c.lender || !isDue(c, card.month) || card.amounts_sen.some((amount) => Math.abs(amount - sen(c)) <= ROUNDED_SEN)) continue
    add(c, { card_id: card.card_id, month: card.month, count: null, fix: null, verdict: 'absent', why: `It is not on the card statement paid in ${monthName(card.month)}.` })
  }
  return { checks, left }
}

/** The whole comparison in one line. Nothing when no statement could say anything. */
export function saidOf(checks: LoanCheck[]): string | undefined {
  const count = (verdict: LoanCheck['verdict']) => checks.filter((c) => c.verdict === verdict).length
  const parts = [
    count('agrees') && `${count('agrees')} ${count('agrees') === 1 ? 'agrees' : 'agree'}`,
    count('differs') && `${count('differs')} to correct`,
    count('absent') && `${count('absent')} not on the latest one`,
    count('cannot_tell') && `${count('cannot_tell')} it cannot tell`,
  ].filter(Boolean)
  return parts.length ? `Against your card statements: ${parts.join(', ')}.` : undefined
}
