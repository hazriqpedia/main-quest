/** What happens to a thing, and what the things add up to. Pure. Never part of spending. */
import { addMonths, daysUntil, lastDay } from '../../core/month.ts'
import type { Thing, Warranty } from './things-schemas.ts'

/** A warranty ending this close is worth a look. */
export const WARRANTY_DAYS = 30
/** A warranty's length is only asked for something bought this recently. */
const ASK_MONTHS = 12

/** The same day some months on, or the last day of a month too short for it. */
function monthsOn(date: string, months: number): string {
  const month = addMonths(date.slice(0, 7), months)
  return `${month}-${String(Math.min(Number(date.slice(8)), lastDay(month))).padStart(2, '0')}`
}

export function warrantyEnd(thing: Thing): string | null {
  const w = thing.warranty
  if (w?.kind === 'until') return w.until
  return w?.kind === 'months' && thing.bought_on ? monthsOn(thing.bought_on, w.months) : null
}

export const underWarranty = (thing: Thing, today: string): boolean => (warrantyEnd(thing) ?? '') >= today

const without = <K extends keyof Thing>(thing: Thing, ...keys: K[]): Thing => {
  const next = { ...thing }
  for (const key of keys) delete next[key]
  return next
}

/** Ticked: today and the planned price are filled in, unless it was bought once before and they are kept. */
export function bought(thing: Thing, today: string): Thing {
  const paid = thing.paid_rm ?? thing.price_rm
  return { ...without(thing, 'ended_on'), state: 'owned', bought_on: thing.bought_on ?? today, ...(paid !== undefined && { paid_rm: paid }) }
}

/** Back on the list to buy. The day and the amount go, as it was not bought then; the rest is kept. */
export const toBuyAgain = (thing: Thing, year: number): Thing => ({ ...without(boughtOn(thing, undefined), 'ended_on', 'paid_rm'), state: 'planned', year: thing.year ?? year })

export const ownedAgain = (thing: Thing): Thing => ({ ...without(thing, 'ended_on'), state: 'owned' })
export const dropped = (thing: Thing, today: string): Thing => ({ ...thing, state: 'dropped', ended_on: today })
export const gone = (thing: Thing, today: string): Thing => ({ ...thing, state: 'gone', ended_on: today })

/** A new price keeps the one before it, with its day. */
export function priced(thing: Thing, rm: number | undefined, today: string): Thing {
  if (rm === thing.price_rm) return thing
  const earlier = thing.price_rm === undefined ? thing.earlier_prices : [...(thing.earlier_prices ?? []), { rm: thing.price_rm, on: thing.priced_on ?? thing.added_on }].slice(-50)
  const next = without(thing, 'price_rm', 'priced_on', 'earlier_prices')
  return { ...next, ...(rm !== undefined && { price_rm: rm, priced_on: today }), ...(earlier?.length && { earlier_prices: earlier }) }
}

export function withWarranty(thing: Thing, warranty: Warranty | undefined): Thing {
  const next = without(thing, 'warranty')
  return warranty ? { ...next, warranty } : next
}

/** The day it was bought. A warranty counted in months cannot stay without one, nor end before it. */
export function boughtOn(thing: Thing, day: string | undefined): Thing {
  const next = day ? { ...thing, bought_on: day } : without(thing, 'bought_on')
  const w = next.warranty
  return (w?.kind === 'months' && !day) || (w?.kind === 'until' && day && w.until < day) ? without(next, 'warranty') : next
}

const price = (thing: Thing) => thing.price_rm ?? -1
/** To buy, for this year or still waiting from an earlier one: dearest first, no price last. */
export const toBuy = (things: Thing[], year: number): Thing[] =>
  things.filter((t) => t.state === 'planned' && t.year! <= year).sort((a, b) => price(b) - price(a) || a.name.localeCompare(b.name))

/** To buy in a year still to come, the nearest year first. */
export const laterToBuy = (things: Thing[], year: number): Thing[] =>
  things.filter((t) => t.state === 'planned' && t.year! > year).sort((a, b) => a.year! - b.year! || price(b) - price(a))

/** Owned, or owned once. Newest first; one without a day comes last. */
export const owned = (things: Thing[]): Thing[] =>
  things.filter((t) => t.state === 'owned' || t.state === 'gone').sort((a, b) => (b.bought_on ?? '').localeCompare(a.bought_on ?? '') || a.name.localeCompare(b.name))

/** Whether it belongs with this year's purchases: bought this year, or on a day not written down. */
export const recent = (thing: Thing, year: number): boolean => !thing.bought_on || thing.bought_on >= `${year}-01-01`

export interface Sum { count: number; /** Null when none of them has a price. */ sen: number | null; unpriced: number }

function sum(prices: (number | undefined)[]): Sum {
  const known = prices.filter((p) => p !== undefined)
  return { count: prices.length, sen: known.length ? known.reduce((total, p) => total + Math.round(p * 100), 0) : null, unpriced: prices.length - known.length }
}

export const stillToBuy = (things: Thing[], year: number): Sum => sum(toBuy(things, year).map((t) => t.price_rm))
export const boughtIn = (things: Thing[], year: number): Sum =>
  sum(owned(things).filter((t) => t.bought_on?.startsWith(`${year}-`)).map((t) => t.paid_rm))

export interface Waiting { kind: 'ending' | 'warranty' | 'receipt'; thing: Thing; /** The day the warranty ends. */ end: string | null; days: number | null }

/** What waits for a tap. A serial number is never chased. */
export function waiting(things: Thing[], today: string): Waiting[] {
  const since = monthsOn(today, -ASK_MONTHS)
  const found = things.filter((t) => t.state === 'owned').flatMap((thing): Waiting[] => {
    const end = warrantyEnd(thing)
    const days = end === null ? null : daysUntil(end, today)
    const list: Waiting[] = []
    const one = (kind: Waiting['kind']) => list.push({ kind, thing, end, days })
    if (days !== null && days >= 0 && days <= WARRANTY_DAYS && thing.warranty_checked !== end) one('ending')
    if (!thing.warranty && thing.bought_on && thing.bought_on >= since) one('warranty')
    if (!thing.receipt && underWarranty(thing, today)) one('receipt')
    return list
  })
  const rank = { ending: 0, warranty: 1, receipt: 2 }
  return found.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.days ?? 0) - (b.days ?? 0))
}
