/** Joins Setup with what was entered for a month. Pure. */
import type { z } from 'zod'
import { addMonths, lastDay, monthIndex } from '../../core/month.ts'
import { SCHEMA_VERSION, type goalsFileSchema } from '../../core/schemas.ts'
import { everydayOf } from './everyday.ts'
import type { Commitment, MonthLog, PayChange, Setup, Snapshot } from './schemas.ts'

export type GoalsFile = z.infer<typeof goalsFileSchema>

export const DEFAULT_PAYDAY = 25

const calendarMonth = (month: string) => Number(month.slice(5))

/** Still to be paid, now or later: active and not finished. A plan whose first payment is ahead is owed already. */
export function isOwed(c: Commitment, month: string): boolean {
  return c.active && !(c.ends && c.ends < month)
}

/** Owed, but its first payment is in a later month, so nothing is paid yet. */
export function isUpcoming(c: Commitment, month: string): boolean {
  return isOwed(c, month) && Boolean(c.started && c.started > month)
}

/** Being paid by this month, whether or not it falls due in it: started, and not finished. */
export function isCurrent(c: Commitment, month: string): boolean {
  return isOwed(c, month) && !isUpcoming(c, month)
}

/** Paid in one go, such as buy now and pay on the next bill. It ends, but frees nothing each month. */
export function isOnce(c: Commitment): boolean {
  // A settled plan's `ends` was moved, so the month it was meant to run to says what it was.
  return c.kind === 'installment' && Boolean(c.ends) && c.started === (c.settled ? c.settled.planned_ends : c.ends)
}

/** Paid off before its first instalment: its ending frees nothing, as nothing was being paid. */
export function neverPaid(c: Pick<Commitment, 'settled' | 'started' | 'ends'>): boolean {
  return Boolean(c.settled && c.started && c.ends && c.started > c.ends)
}

/** The months in which payments fall, both ends included: every month, or only the ones it is due in. */
export function paymentMonths(c: Pick<Commitment, 'due_months'>, from: string, to: string): string[] {
  const count = Math.max(monthIndex(to) - monthIndex(from) + 1, 0)
  return Array.from({ length: count }, (_, i) => addMonths(from, i)).filter((m) => !c.due_months || c.due_months.includes(calendarMonth(m)))
}

/** How many payments fall in these months, both included: every month, or only the ones it is due in. */
export function paymentsIn(c: Pick<Commitment, 'due_months'>, from: string, to: string): number {
  return paymentMonths(c, from, to).length
}

/** The usual amount in a month: a later change does not reprice the months before it. */
export function amountFor(c: Pick<Commitment, 'amount_rm' | 'was'>, month: string): number {
  const old = c.was?.filter((w) => month <= w.until).sort((a, b) => a.until.localeCompare(b.until))[0]
  return old?.amount_rm ?? c.amount_rm
}

/** The setup with each line at what was usual in a month. */
export const atMonth = (setup: Setup, month: string): Setup => ({ ...setup, commitments: setup.commitments.map((c) => ({ ...c, amount_rm: amountFor(c, month) })) })

/** Makes an amount the usual from a month on, keeping what it was before. */
export function usualFrom(c: Commitment, month: string, amount_rm: number, on: string): Commitment {
  const until = addMonths(month, -1)
  const was = (c.was ?? []).filter((w) => w.until < until)
  // Nothing to remember for a line that had not begun.
  if (!(c.started && c.started >= month)) was.push({ amount_rm: amountFor(c, until), until, on })
  const next = { ...c, amount_rm, was }
  if (!was.length) delete (next as Partial<Commitment>).was
  return next
}

/** Expected this month: current, and for ones paid on certain months, one of them. */
export function isDue(c: Commitment, month: string): boolean {
  return isCurrent(c, month) && (!c.due_months || c.due_months.includes(calendarMonth(month)))
}

/** A day of the month, moved to the end of a month that is too short for it. */
export function dayIn(month: string, day: number): string {
  return `${month}-${String(Math.min(day, lastDay(month))).padStart(2, '0')}`
}

export function payDate(month: string, payday = DEFAULT_PAYDAY): string {
  return dayIn(month, payday)
}

/**
 * Whether a payment charges itself to a card. Unless said otherwise, anything on a card does,
 * except bills: those you go and pay, even when you pay them by card.
 */
export function isAuto(c: Commitment): boolean {
  return Boolean(c.card_id) && (c.auto ?? c.kind !== 'bill')
}

/** Bills are utilities unless said otherwise. */
export function isUtility(c: Commitment): boolean {
  return c.kind === 'bill' && c.utility !== false
}

/** Identifies a saving in the log's ticks. */
export function savingKey(saving: { name: string; account_id?: string }): string {
  const name = saving.account_id ?? saving.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `saving-${name}`
}

/** When a card's statement for `month` must be paid: the next month if the due day comes first. */
export function cardDueDate(card: { statement_day?: number; due_day?: number }, month: string): string | null {
  if (card.due_day === undefined) return null
  const next = card.statement_day !== undefined && card.due_day < card.statement_day
  return dayIn(next ? addMonths(month, 1) : month, card.due_day)
}

/** The pay in force for a month: the latest change starting on or before it. */
export function payFor(pay: PayChange[], month: string): PayChange | undefined {
  return pay.filter((p) => p.from <= month).sort((a, b) => b.from.localeCompare(a.from))[0]
}

/**
 * Assume the usual: salary arrives, the savings plan happens and fixed payments are made.
 * Variable bills count only once an amount is entered. Anything counted can still be owed.
 */
export function assemble(written: Setup, log: MonthLog, goals: GoalsFile | null): Snapshot {
  const { month } = log
  const setup = atMonth(written, month)
  const entered = (c: Commitment) => Object.hasOwn(log.amounts, c.id)
  const commitments = setup.commitments.filter((c) => entered(c) || isCurrent(c, month))

  const counted = commitments.filter(
    (c) => !log.skipped.includes(c.id) && (entered(c) || (!c.variable && isDue(c, month))),
  )
  const amountOf = (c: Commitment) => log.amounts[c.id] ?? c.amount_rm
  const savings = log.savings ?? setup.savings_plan
  // What the user still has to go and do: pay each bill and card statement, and move savings.
  // Something with no amount yet is still to do, so it is listed without one. A tick only counts
  // while there is an amount behind it.
  const todo = (id: string, amount_rm: number | undefined) => {
    if (amount_rm === undefined) return [{ id }]
    return amount_rm === 0 || log.settled.includes(id) ? [] : [{ id, amount_rm }]
  }
  const owed = [
    ...commitments
      .filter((c) => !isAuto(c) && !log.skipped.includes(c.id) && (entered(c) || isDue(c, month)))
      .flatMap((c) => todo(c.id, c.variable && !entered(c) ? undefined : amountOf(c))),
    ...setup.cards.flatMap((card) =>
      todo(card.id, log.card_statements.find((s) => s.card_id === card.id)?.amount_rm),
    ),
    ...savings.flatMap((s) => todo(savingKey(s), s.amount_rm)),
  ]

  const usual = payFor(setup.pay, month)
  const net = log.salary?.net_rm ?? usual?.net_rm
  const gross = log.salary?.gross_rm ?? usual?.gross_rm
  const salary =
    log.salary?.received === false || net === undefined
      ? []
      : [
          {
            date: log.salary?.date ?? payDate(month, setup.payday),
            amount_rm: net,
            ...(gross === undefined ? {} : { gross_rm: gross }),
            note: 'salary',
          },
        ]

  const everyday = everydayOf(setup, month)
  return {
    schema_version: SCHEMA_VERSION,
    month,
    commitments,
    cards: setup.cards,
    income: [...salary, ...log.income],
    paid: counted.map((c) => ({ commitment_id: c.id, ...(entered(c) ? { amount_rm: log.amounts[c.id] } : {}) })),
    savings,
    budget: setup.budget,
    ...(everyday.length ? { everyday } : {}),
    card_statements: log.card_statements,
    owed,
    // Due, not removed, and still without an amount: counted at the usual figure when asking what is left to spend.
    pending: commitments.filter((c) => c.variable && !entered(c) && isDue(c, month) && !log.skipped.includes(c.id)).map((c) => c.id),
    new_pay: usual?.from === month,
    ...(log.notes ? { notes: log.notes } : {}),
    goals: goals?.goals ?? [],
    events: goals?.events ?? [],
  }
}
