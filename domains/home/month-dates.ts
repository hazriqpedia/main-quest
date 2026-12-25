/** Payday, statement and due days as dates, for the month strip on the Dashboard and Setup. Pure. */
import { addMonths, daysUntil } from '../../core/month.ts'
import { dayIn, isAuto, isDue, payDate } from '../money/assemble.ts'
import type { Commitment } from '../money/schemas.ts'

export interface CardDays {
  name: string
  statementDay: number | undefined
  dueDay: number | undefined
}

export interface MonthMark {
  kind: 'payday' | 'statement' | 'due' | 'bill'
  /** The card or the bill. */
  name: string
  date: string
  days: number
}

function datesIn(month: string, payday: number | undefined, cards: CardDays[], payments: Commitment[], today: string): MonthMark[] {
  const mark = (kind: MonthMark['kind'], name: string, date: string): MonthMark => ({ kind, name, date, days: daysUntil(date, today) })
  return [
    ...(payday === undefined ? [] : [mark('payday', '', payDate(month, payday))]),
    // Only what has to be paid by hand: a card charges the rest by itself.
    ...payments.filter((c) => c.due_day !== undefined && isDue(c, month) && !isAuto(c)).map((c) => mark('bill', c.name, dayIn(month, c.due_day!))),
    ...cards.flatMap((card) => [
      ...(card.statementDay === undefined ? [] : [mark('statement', card.name, dayIn(month, card.statementDay))]),
      ...(card.dueDay === undefined ? [] : [mark('due', card.name, dayIn(month, card.dueDay))]),
    ]),
  ]
}

/** This month's pay, statement and due dates, and the next few from today, whatever month they fall in. */
export function monthDates({ payday, cards, payments = [], today, count = 4 }: { payday: number | undefined; cards: CardDays[]; payments?: Commitment[]; today: string; count?: number }) {
  const month = today.slice(0, 7)
  const marks = datesIn(month, payday, cards, payments, today)
  const coming = [...marks, ...datesIn(addMonths(month, 1), payday, cards, payments, today)]
    .filter((m) => m.days >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const next = coming.slice(0, count)
  // Payday is always listed, taking the last place when nearer dates fill the list.
  const pay = coming.find((m) => m.kind === 'payday')
  if (pay && !next.includes(pay)) next[next.length - 1] = pay
  return { month, marks, coming: next }
}

export type MonthDates = ReturnType<typeof monthDates>
