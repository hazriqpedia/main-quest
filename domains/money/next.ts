/**
 * What to do next on This month, and what is coming: only what can be done today, in the order it
 * matters, with a countdown. Pure; the clock is passed in.
 */
import { addMonths, daysUntil, lastDay } from '../../core/month.ts'
import { dayIn, isOnce, payDate } from './assemble.ts'
import type { Plan } from './plan.ts'
import type { Commitment, DraftMonth, Setup } from './schemas.ts'

export const NEXT = {
  /** Due within this many days is pressing. */
  soonDays: 3,
  /** Purchases older than this are worth syncing again. */
  syncDays: 7,
  /** An amount this many times the last one, or this many times smaller, is asked about. */
  oddTimes: 3,
  /** A smaller change than this is not worth a word. */
  changeSen: 500,
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const toSen = (rm: number) => Math.round(rm * 100)

export type Phase = 'before' | 'open' | 'ended' | 'closed'

export function phaseOf(month: string, today: string, closed: boolean): Phase {
  if (closed) return 'closed'
  const now = today.slice(0, 7)
  return month > now ? 'before' : month < now ? 'ended' : 'open'
}

/** What is worth counting down to: the month's own payday until it has passed, then the month after. */
export interface Countdown {
  to: 'payday' | 'month'
  date: string
  days: number
}

export function countdownFor(month: string, payday: number | undefined, today: string): Countdown | null {
  const until = (to: Countdown['to'], date: string) => ({ to, date, days: daysUntil(date, today) })
  if (payday !== undefined && payDate(month, payday) >= today) return until('payday', payDate(month, payday))
  // A month that has not begun already says when it starts; one that has gone has nothing left to count to.
  return month === today.slice(0, 7) ? until('month', `${addMonths(month, 1)}-01`) : null
}

/** The next time pay arrives, today included, whatever month that falls in. Null until payday is set in Setup. */
export function nextPayday(payday: number | undefined, today: string): { date: string; days: number } | null {
  if (payday === undefined) return null
  const here = payDate(today.slice(0, 7), payday)
  const date = here >= today ? here : payDate(addMonths(today.slice(0, 7), 1), payday)
  return { date, days: daysUntil(date, today) }
}

export interface StepItem {
  id: string
  name: string
  amount_sen: number | null
  due: string | null
  /** Overdue, or due within a few days. */
  soon: boolean
  /** For a card: when its statement came out, if the day is known. */
  out: string | null
  /** For a card: its PDF is attached and waits to be read. */
  to_read: boolean
}

export interface Step {
  kind: 'statement' | 'enter' | 'pay' | 'save' | 'sync' | 'close'
  items: StepItem[]
  total_sen: number
}

export interface NextUp {
  phase: Phase
  /** Days until the month begins, while it has not. */
  starts_in: number | null
  countdown: Countdown | null
  /** What can be done today, most pressing first. */
  steps: Step[]
  /** Card statements that are not out yet. */
  later: { id: string; name: string; date: string; about_sen: number | null }[]
  /** Bills, statements and savings to do today. Syncing and closing are not counted. */
  left: number
  /** Something is overdue or nearly due, or payday has come (or the month has gone) with things unpaid. */
  pressing: boolean
  all_paid: boolean
}

export interface NextInput {
  month: string
  today: string
  closed: boolean
  setup: Pick<Setup, 'payday' | 'cards' | 'savings_plan'>
  /** Everything not ticked, from the month's totals. */
  owed: DraftMonth['owed']
  /** Cards with a PDF attached that has not been read. */
  to_read: string[]
  /** Cards whose PDF is attached and was looked at, yet the amount is still missing: it is left to you. */
  looked_at?: string[]
  /** The last day the purchases are counted to. Null when none were ever added. */
  counted_to: string | null
  plan: Pick<Plan, 'cards'> | null
}

const ORDER: Step['kind'][] = ['statement', 'enter', 'pay', 'save', 'sync', 'close']

export function nextUp({ month, today, closed, setup, owed, to_read, looked_at = [], counted_to, plan }: NextInput): NextUp {
  const phase = phaseOf(month, today, closed)
  const cards = new Map(setup.cards.map((c) => [c.id, c]))
  const outOn = (id: string) => {
    const day = cards.get(id)?.statement_day
    return day === undefined ? null : dayIn(month, day)
  }
  /** A card with no amount whose statement the bank has not issued: nothing to ask for. */
  const notOut = (o: DraftMonth['owed'][number]) => {
    const out = outOn(o.id)
    return o.amount_sen === null && out !== null && out > today
  }

  const later = owed
    .filter(notOut)
    .map((o) => ({ id: o.id, name: o.name, date: outOn(o.id)!, about_sen: plan?.cards[o.id]?.estimate_sen || null }))
    .sort((a, b) => a.date.localeCompare(b.date))

  const kindOf = (o: DraftMonth['owed'][number]): Step['kind'] =>
    o.id.startsWith('saving-') ? 'save' : o.amount_sen !== null ? 'pay' : cards.has(o.id) && !looked_at.includes(o.id) ? 'statement' : 'enter'
  const groups = new Map<Step['kind'], StepItem[]>()
  if (phase === 'open' || phase === 'ended') {
    for (const o of owed.filter((x) => !notOut(x))) {
      const kind = kindOf(o)
      const item: StepItem = {
        id: o.id,
        name: o.name,
        amount_sen: o.amount_sen,
        due: o.due,
        soon: o.due !== null && daysUntil(o.due, today) <= NEXT.soonDays,
        out: cards.has(o.id) ? outOn(o.id) : null,
        to_read: to_read.includes(o.id),
      }
      groups.set(kind, [...(groups.get(kind) ?? []), item])
    }
  }

  const left = sum([...groups.values()].map((items) => items.length))
  const allPaid = owed.length === 0

  if (phase === 'open' || phase === 'ended') {
    const end = `${month}-${String(lastDay(month)).padStart(2, '0')}`
    const upTo = phase === 'ended' ? end : today
    // Never added: worth asking once the month has run a while.
    const age = daysUntil(upTo, counted_to ?? `${month}-01`)
    if (phase === 'ended' ? (counted_to ?? '') < end : age >= NEXT.syncDays) groups.set('sync', [])
    if (phase === 'ended' && allPaid) groups.set('close', [])
  }

  const soonest = (items: StepItem[]) => [...items].sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
  const steps = [...groups]
    .map(([kind, items]) => ({ kind, items: soonest(items), total_sen: sum(items.map((i) => i.amount_sen ?? 0)) }))
    .sort((a, b) => Number(b.items.some((i) => i.soon)) - Number(a.items.some((i) => i.soon)) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))

  const paydayCame = setup.payday !== undefined && payDate(month, setup.payday) <= today
  return {
    phase,
    starts_in: phase === 'before' ? daysUntil(`${month}-01`, today) : null,
    countdown: phase === 'closed' ? null : countdownFor(month, setup.payday, today),
    steps,
    later,
    left,
    pressing: left > 0 && (phase === 'ended' || paydayCame || steps.some((s) => s.items.some((i) => i.soon))),
    all_paid: allPaid,
  }
}

/** What a step asks for, in a few words. */
export function stepTitle({ kind, items }: Pick<Step, 'kind' | 'items'>): string {
  const n = items.length
  if (kind === 'statement') {
    const read = items.every((i) => i.to_read)
    return n === 1 ? `${read ? 'Read' : 'Attach'} the ${items[0]!.name}` : read ? `Read ${n} card statements` : `Attach ${n} card statements`
  }
  if (kind === 'enter') return n === 1 ? `Enter ${items[0]!.name}` : `Enter ${n} amounts`
  if (kind === 'pay') return n === 1 ? `Pay ${items[0]!.name}` : `Pay ${n} bills`
  if (kind === 'save') return 'Move savings'
  return kind === 'sync' ? 'Sync your purchases' : 'Close the month'
}

export interface Fit {
  month: string
  pay_sen: number
  /** Everything planned to go out: bills, instalments, savings and everyday spending. */
  out_sen: number
  /** How far the plan goes past the pay. Null when it fits. */
  over_sen: number | null
}

/** Whether a month fits its pay: Planning's own forecast, so both screens give one figure. */
export function fitOf(plan: Pick<Plan, 'forecast' | 'totals'> | null): Fit | null {
  const now = plan?.forecast[0]
  const pay_sen = plan?.totals.pay_sen ?? null
  if (!now || now.left_sen === null || pay_sen === null) return null
  return { month: now.month, pay_sen, out_sen: pay_sen - now.left_sen, over_sen: now.left_sen < 0 ? -now.left_sen : null }
}

export interface Pace {
  spent_sen: number
  planned_sen: number
  /** Above zero once more was bought than planned for the whole month. */
  over_sen: number
  day: number
  days: number
}

/** Everyday buying against the plan, while there is still time to change it. Null without both. */
export function paceOf(month: string, today: string, spent_sen: number | null | undefined, planned_sen: number | undefined): Pace | null {
  if (spent_sen == null || !planned_sen) return null
  const days = lastDay(month)
  const day = today.slice(0, 7) > month ? days : today.slice(0, 7) < month ? 0 : Number(today.slice(8))
  return { spent_sen, planned_sen, over_sen: Math.max(spent_sen - planned_sen, 0), day, days }
}

/** What to say about an amount just typed, against the last one. Null when it is close enough. */
export function amountNote(now_rm: number, last_rm: number | undefined): { odd: boolean; change_sen: number } | null {
  if (last_rm === undefined || last_rm <= 0 || now_rm <= 0) return null
  const change_sen = toSen(now_rm) - toSen(last_rm)
  const odd = now_rm >= last_rm * NEXT.oddTimes || now_rm <= last_rm / NEXT.oddTimes
  return Math.abs(change_sen) < NEXT.changeSen ? null : { odd, change_sen }
}

/** Installments making their last payment this month (not ones paid in one go), and what that gives back each month after. */
export function endingIn(commitments: Commitment[], month: string): { count: number; freed_sen: number } {
  const last = commitments.filter((c) => c.kind === 'installment' && c.ends === month && !isOnce(c))
  return { count: last.length, freed_sen: sum(last.map((c) => toSen(c.amount_rm))) }
}
