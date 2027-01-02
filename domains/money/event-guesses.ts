/**
 * What each dated cost was guessed at, and when. The month score allows for a guess made before the
 * month began, so one typed or raised late cannot make overspending look planned. The file is only
 * added to. Pure; the server reads and writes it.
 */
export interface Guess {
  /** The day it was saved. */
  on: string
  id: string
  /** The date of the event then. */
  date: string
  cost_rm: number
  /** Already there when this file began, so its day says nothing and it counts. */
  before_log?: boolean | undefined
}

interface Dated {
  id: string
  date: string
  estimated_cost_rm?: number | undefined
  yearly?: boolean | undefined
}

/**
 * What of an event's cost the month may count: the lower of the cost now and the last guess saved
 * before the month began, and only if that guess had it in this month. With no file at all, the cost now.
 */
export function allowedRm(month: string, event: Dated, log: Guess[] | undefined): number {
  const now = event.estimated_cost_rm ?? 0
  if (!log) return now
  const last = log.filter((g) => g.id === event.id && (g.before_log || g.on < `${month}-01`)).at(-1)
  if (!last) return 0
  const here = event.yearly ? last.date.slice(5, 7) === month.slice(5) : last.date.startsWith(month)
  return here || last.before_log ? Math.min(now, last.cost_rm) : 0
}

const entry = (event: Dated, on: string): Guess => ({ on, id: event.id, date: event.date, cost_rm: event.estimated_cost_rm ?? 0 })

/**
 * The file after a save: begun with what was already there, then each event whose date or cost differs
 * from its last entry.
 */
export function withGuesses(log: Guess[] | undefined, before: Dated[], after: Dated[], today: string): Guess[] {
  const next = log ? [...log] : before.map((event) => ({ ...entry(event, today), before_log: true }))
  for (const event of after) {
    const last = next.filter((g) => g.id === event.id).at(-1)
    if (!last || last.date !== event.date || last.cost_rm !== (event.estimated_cost_rm ?? 0)) next.push(entry(event, today))
  }
  return next
}
