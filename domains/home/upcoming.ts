/** Dates and costs ahead: events, yearly payments and last instalments. Pure. */
import { addMonths } from '../../core/month.ts'
import type { PlannedEvent } from '../../core/schemas.ts'
import type { Setup } from '../money/schemas.ts'

/** How far ahead to look. */
const EVENT_DAYS = 120
const YEARLY_MONTHS = 3
const ENDING_MONTHS = 6

export interface Coming {
  /** A date, or a month when only the month is known. */
  when: string
  title: string
  kind: 'event' | 'yearly' | 'ends'
  cost_sen: number | null
  saved_sen: number | null
}

/** A yearly date that has passed comes round again: the same day, in the first year that is not behind `today`. */
export function rolledForward(date: string, today: string): string {
  let next = date
  while (next < today) next = `${Number(next.slice(0, 4)) + 1}${next.slice(4)}`
  return next
}

const sen = (rm: number | undefined) => (rm === undefined ? null : Math.round(rm * 100))

export function comingUp({ today, events, commitments }: { today: string; events: PlannedEvent[]; commitments: Setup['commitments'] }): Coming[] {
  const month = today.slice(0, 7)
  const found: Coming[] = []

  for (const event of events) {
    const date = event.yearly ? rolledForward(event.date, today) : event.date
    const away = (Date.parse(date) - Date.parse(today)) / 86_400_000
    if (away >= 0 && away <= EVENT_DAYS) {
      found.push({ when: date, title: event.name, kind: 'event', cost_sen: sen(event.estimated_cost_rm), saved_sen: sen(event.saved_rm) })
    }
  }

  for (const c of commitments.filter((c) => c.active)) {
    if (c.kind === 'installment' && c.ends && c.ends >= month && c.ends <= addMonths(month, ENDING_MONTHS)) {
      found.push({ when: c.ends, title: c.name, kind: 'ends', cost_sen: sen(c.amount_rm), saved_sen: null })
    }
    // Only the once-or-twice-a-year ones; monthly payments are on This month.
    if (c.due_months && c.due_months.length <= 2) {
      const next = Array.from({ length: YEARLY_MONTHS }, (_, i) => addMonths(month, i + 1)).find((m) => c.due_months!.includes(Number(m.slice(5))))
      if (next) found.push({ when: next, title: c.name, kind: 'yearly', cost_sen: sen(c.amount_rm), saved_sen: null })
    }
  }

  return found.sort((a, b) => a.when.localeCompare(b.when))
}

/** Look-ahead for money: what is due within `days`, and how much of it is already set aside. Instalment endings free money and are not counted. */
export function dueSoon(coming: Coming[], today: string, days = 30): { days: number; count: number; total_sen: number; saved_sen: number } {
  const due = coming.filter((c) => {
    if (c.kind === 'ends' || c.cost_sen === null) return false
    const away = (Date.parse(c.when.length === 7 ? `${c.when}-01` : c.when) - Date.parse(today)) / 86_400_000
    return away <= days
  })
  return {
    days,
    count: due.length,
    total_sen: due.reduce((total, c) => total + c.cost_sen!, 0),
    saved_sen: due.reduce((total, c) => total + (c.saved_sen ?? 0), 0),
  }
}
