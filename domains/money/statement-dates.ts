/** What a statement's own dates say against the month it was put under and the days in Setup. Pure. */
import { cardDueDate } from './assemble.ts'

/** A weekend or a holiday moves a due date this much. */
const MOVES_DAYS = 3
const dayName = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function datesSaid(dates: { statement: string; due: string }, month: string, card: { statement_day?: number | undefined; due_day?: number | undefined }): { words: string; setup: boolean } {
  // Under the month it came out or the month it is due: people pay on either side.
  if (!dates.statement.startsWith(month) && !dates.due.startsWith(month)) {
    return { words: `This statement is dated ${dayName(dates.statement)}, so it may belong to another month. Check before using it.`, setup: false }
  }
  const words = `Due ${dayName(dates.due)}, as printed on it.`
  const typed = cardDueDate({ ...(card.statement_day === undefined ? {} : { statement_day: card.statement_day }), ...(card.due_day === undefined ? {} : { due_day: card.due_day }) }, month)
  if (!typed) return { words: `${words} Setup has no due day for this card.`, setup: true }
  // Only the day is compared: which month it is filed under is the user's own way.
  const apart = Math.abs(Number(typed.slice(8)) - Number(dates.due.slice(8)))
  return Math.min(apart, 30 - apart) > MOVES_DAYS ? { words: `${words} Setup says day ${card.due_day}.`, setup: true } : { words, setup: false }
}
