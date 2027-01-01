/** The large words and the sentence at the top of This month, for each part of a month. No sums. */
import { daysUntil } from '../../../../core/month.ts'
import type { Countdown, Fit, Phase } from '../../../../domains/money/next.ts'
import { dayLabel, monthLabel, rm } from '../../format.ts'

export const nameOf = (month: string) => monthLabel(month).split(' ')[0]!
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const countdownText = ({ to, date, days }: Countdown) =>
  to === 'month'
    ? `${plural(days, 'day')} to ${monthLabel(date.slice(0, 7))}`
    : days === 0 ? 'Payday today' : days === 1 ? 'Payday tomorrow' : `Payday in ${days} days`

/** When it is due, in words: a date, today, or how late it is. */
export function dueText(due: string, today: string) {
  const days = daysUntil(due, today)
  if (days < 0) return `overdue ${plural(-days, 'day')}`
  return days === 0 ? 'due today' : `due ${dayLabel(due)}`
}

export interface Open {
  name: string
  amount_sen: number | null
  due: string | null
}

export interface HeadInput {
  month: string
  today: string
  phase: Phase
  startsIn: number | null
  fit: Fit | null
  /** Everything not ticked, bills, cards and savings. */
  open: Open[]
  /** What of that has an amount, and how many do not. */
  owed_sen: number
  /** Money out this month, and how far it is above money in. */
  out_sen: number | null
  over_sen: number | null
  /** Moved to savings, and well short of the target: then nothing is green. */
  short: boolean
}

export interface Head {
  words: string
  tone: 'plain' | 'red' | 'green'
  sentence: string
  /** More went out than came in. Said in red after the sentence. */
  over: string | null
}

export function headOf({ month, today, phase, startsIn, fit, open, owed_sen, out_sen, over_sen, short }: HeadInput): Head {
  const over = over_sen ? `Money out is ${rm(over_sen)} more than money in.` : null
  if (phase === 'before') {
    return {
      words: startsIn === 1 ? 'Begins tomorrow' : `Begins in ${startsIn} days`,
      tone: 'plain',
      sentence: fit ? `As planned, ${rm(fit.out_sen)} goes out of ${rm(fit.pay_sen)} pay.` : `Nothing to do until ${nameOf(month)} starts.`,
      over: null,
    }
  }
  const names = open.map((o) => o.name).join(', ')
  if (phase === 'closed') {
    return {
      words: out_sen === null ? `${nameOf(month)} is closed` : `${rm(out_sen)} went out`,
      tone: 'plain',
      sentence: open.length === 0 ? 'Closed. Nothing left unpaid.' : `Closed with these not ticked: ${names}.`,
      over,
    }
  }
  if (open.length === 0) {
    if (phase === 'ended') return { words: 'Ready to close', tone: 'plain', sentence: 'Everything is ticked.', over }
    return { words: 'All paid', tone: over || short ? 'plain' : 'green', sentence: 'Nothing left to pay.', over }
  }
  const missing = open.filter((o) => o.amount_sen === null).length
  const first = open.filter((o) => o.due !== null).sort((a, b) => a.due!.localeCompare(b.due!))[0]
  const late = open.filter((o) => o.due !== null && daysUntil(o.due, today) < 0)
  const money = [owed_sen > 0 && `${rm(owed_sen)} to pay or move`, missing > 0 && `${plural(missing, 'amount')} to come`].filter(Boolean).join(', and ')
  const next = late.length === 0 && first ? ` Next: ${first.name}, ${dueText(first.due!, today).replace(/^due /, '')}.` : ''
  const sentence = `${money}.${next}`.replace(/^./, (c) => c.toUpperCase())
  if (late.length > 0) {
    return {
      words: late.length === 1 ? `${late[0]!.name} is ${plural(-daysUntil(late[0]!.due!, today), 'day')} late` : `${late.length} are late`,
      tone: 'red',
      sentence,
      over,
    }
  }
  return { words: phase === 'ended' ? `${open.length} left from ${nameOf(month)}` : `${open.length} to go`, tone: 'plain', sentence, over }
}
