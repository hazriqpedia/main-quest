/**
 * The plan beside what was really spent, by kind of spending: never by line, since two lines can share
 * a kind. Only months whose purchases are all in count, and under `USUAL.from` of them nothing is
 * judged. Pure. Money is integer sen.
 */
import type { Category } from './categories.ts'
import { everydayOf } from './everyday.ts'
import type { Setup } from './schemas.ts'
import { categoryUsual, shopUsual, USUAL, type MonthSpend } from './usual.ts'

/** A plan is well off when it is this far from usual and this share of months fell on that side. */
export const WELL_OFF = { sen: 5000, share: 4 / 5 }
/** Kinds with no verdict: one is what could not be sorted, the other is counted as a payment. */
const UNJUDGED = new Set<string>(['other', 'bills'])
const SHOWN_MONTHS = 3

export interface KindReal {
  category: Category
  planned_sen: number
  /** The everyday lines planned for it. One line can be set to the usual at a tap. */
  lines: string[]
  /** Up to the last three full months. */
  recent: { month: string; sen: number }[]
  /** Null under `USUAL.from` full months. */
  usual_sen: number | null
  /** `low`: the plan is well under what is usual. */
  off: 'low' | 'high' | null
  /** With `off`: how many of the months fell on that side of the plan. */
  past: number
}

export interface Real {
  /** The full months it rests on, oldest first. */
  months: string[]
  kinds: KindReal[]
  shop: { sen: number; months: number } | null
}

const toSen = (rm: number) => Math.round(rm * 100)

export function planAgainstReal(setup: Setup, month: string, full: MonthSpend[]): Real {
  const past = full.filter((m) => m.month < month).sort((a, b) => a.month.localeCompare(b.month)).slice(-USUAL.months)
  const usual = categoryUsual(month, {}, past).categories
  const lines = everydayOf(setup, month)
  const names = new Set<string>([...lines.map((l) => l.category), ...Object.entries(usual).filter(([, k]) => k.usual_sen > 0).map(([name]) => name)])

  const kinds = [...names].map((name): KindReal => {
    const mine = lines.filter((l) => l.category === name)
    const planned_sen = mine.reduce((total, l) => total + toSen(l.amount_rm), 0)
    const values = past.map((m) => m.categories[name] ?? 0)
    const usual_sen = past.length < USUAL.from ? null : (usual[name]?.usual_sen ?? 0)
    let off: KindReal['off'] = null
    let count = 0
    if (usual_sen !== null && !UNJUDGED.has(name) && Math.abs(usual_sen - planned_sen) > WELL_OFF.sen) {
      const side = usual_sen > planned_sen ? 'low' : 'high'
      count = values.filter((v) => (side === 'low' ? v > planned_sen : v < planned_sen)).length
      if (count >= values.length * WELL_OFF.share) off = side
    }
    return {
      category: name as Category,
      planned_sen,
      lines: mine.map((l) => l.id),
      recent: past.slice(-SHOWN_MONTHS).map((m) => ({ month: m.month, sen: m.categories[name] ?? 0 })),
      usual_sen,
      off,
      past: off ? count : 0,
    }
  })
  return { months: past.map((m) => m.month), kinds: kinds.sort((a, b) => b.planned_sen - a.planned_sen || (b.usual_sen ?? 0) - (a.usual_sen ?? 0)), shop: shopUsual(month, past) }
}

export interface Closeness {
  month: string
  planned_sen: number
  spent_sen: number
}

/** The latest closed month that kept an everyday plan: what it planned for shops, and what was spent. */
export function howClose(closed: { month: string; /** From the month's snapshot. */ everyday?: { amount_rm: number }[] | undefined; totals: { transaction_count: number }; variable_by_category_sen: Record<string, number> }[]): Closeness | null {
  const last = closed
    .filter((m) => m.everyday?.length && m.totals.transaction_count > 0)
    .sort((a, b) => a.month.localeCompare(b.month))
    .at(-1)
  if (!last) return null
  return {
    month: last.month,
    planned_sen: last.everyday!.reduce((total, e) => total + toSen(e.amount_rm), 0),
    spent_sen: Object.values(last.variable_by_category_sen).reduce((total, sen) => total + sen, 0),
  }
}
