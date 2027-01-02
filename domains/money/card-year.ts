/**
 * A year of card statements side by side. A statement always covers about a month and leaves nothing out,
 * so twelve of them can be compared even when the other records began late. What was charged is used, never
 * what was due: paying early makes the amount due small in a month of normal use. Pure. Integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { COUNT } from './loan-check.ts'
import { billCharges, PAY_LATER } from './regular.ts'
import type { Commitment } from './schemas.ts'
import { shopKey } from './shop.ts'
import type { Line, StatementLines } from './statement.ts'

export interface YearStatement {
  /** The month it is paid. */
  month: string
  card_id: string
  card: string
  statement: StatementLines
  /** Payments planned in that month. */
  plan: Commitment[]
  /** Friends' part of shared bills on it, where known. */
  others_sen: number
}

type Kind = 'bought' | 'bills' | 'later' | 'instalments' | 'fees'
const KINDS: Kind[] = ['bought', 'bills', 'later', 'instalments', 'fees']
/** Fewer statements than this and no direction is given (docs/data-science.md). */
const TREND_FROM = 6
/** A difference that chance alone makes more often than this is not called a change. */
const CHANCE = 0.1

const sen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
/** 0 to 4 against an ordinary month, which is 2. */
export const shade = (times: number) => (times >= 1.5 ? 4 : times >= 1.15 ? 3 : times >= 0.85 ? 2 : 1)

type Entry = StatementLines['lines'][number]

/** A purchase the bank took back in full, with its refund: returned, or turned into instalments. Neither was paid. */
export function takenBack(lines: Entry[]): Set<Entry> {
  const out = new Set<Entry>()
  for (const refund of lines.filter((l) => l.kind === 'refund')) {
    const bought = lines.find((l) => l.kind === 'purchase' && !out.has(l) && l.date <= refund.date && sen(l.amount_rm) === -sen(refund.amount_rm) && shopKey(l.description) === shopKey(refund.description))
    if (bought) out.add(bought).add(refund)
  }
  return out
}

/** The purchases that were turned into instalments, with how many: "1/12" of the same total follows. */
export function spreadBuys(statements: StatementLines[]): (Entry & { instalments: number })[] {
  const plans = statements.flatMap((s) => s.lines).flatMap((l) => {
    const count = l.kind === 'purchase' ? COUNT.exec(l.description) : null
    return count ? [{ date: l.date, of: Number(count[2]), each: sen(l.amount_rm) }] : []
  })
  return statements.flatMap((s) => [...takenBack(s.lines)]).flatMap((l) => {
    const plan = l.kind === 'purchase' && plans.find((p) => p.date >= l.date && p.of > 1 && Math.abs(p.each * p.of - sen(l.amount_rm)) <= p.of)
    return plan ? [{ ...l, instalments: plan.of }] : []
  })
}

/** Whether the later half differs from the earlier by more than chance would make it, trying every way to split the same months. */
export function direction(values: number[]) {
  if (values.length < TREND_FROM) return null
  const half = values.length >> 1
  const gap = (last: number[], first: number[]) => Math.abs(median(last) - median(first))
  const first = values.slice(0, half)
  const last = values.slice(-half)
  const pool = [...first, ...last]
  const seen = gap(last, first)
  let tried = 0
  let asFar = 0
  const pick = (from: number, chosen: number[]) => {
    if (chosen.length === half) {
      tried += 1
      if (gap(chosen.map((i) => pool[i]!), pool.filter((_, i) => !chosen.includes(i))) >= seen) asFar += 1
      return
    }
    for (let i = from; i < pool.length; i++) pick(i + 1, [...chosen, i])
  }
  pick(0, [])
  return { months: half, first_sen: Math.round(median(first)), last_sen: Math.round(median(last)), real: seen > 0 && asFar / tried <= CHANCE }
}

/** The lines of a statement that were charged, each with what it was for. */
function sorted(s: YearStatement) {
  const back = takenBack(s.statement.lines)
  const lines = s.statement.lines.filter((l) => l.kind !== 'payment' && !back.has(l))
  const charges = lines.filter((l) => l.kind === 'purchase').map((l) => ({ date: l.date, description: l.description, amount_sen: sen(l.amount_rm) }))
  const bills = billCharges(charges, s.plan)
  const kindOf = (c: Line): Kind => (PAY_LATER.test(c.description) ? 'later' : COUNT.test(c.description) ? 'instalments' : bills.has(c) ? 'bills' : 'bought')
  return { lines, charges, kindOf }
}

/** Only what was bought in shops and online. */
export function everyday(s: YearStatement): Line[] {
  const { charges, kindOf } = sorted(s)
  return charges.filter((c) => kindOf(c) === 'bought')
}

/** Null when no statement of the year has been read. */
export function cardYear(year: number, all: YearStatement[]) {
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i))
  const statements = all.filter((s) => months.includes(s.month))
  if (statements.length === 0) return null

  const read = statements.map((s) => {
    const { lines, charges, kindOf } = sorted(s)
    const kinds: Record<Kind, number> = { bought: sum(lines.filter((l) => l.kind === 'refund').map((l) => sen(l.amount_rm))), bills: 0, later: 0, instalments: 0, fees: sum(lines.filter((l) => l.kind === 'fee').map((l) => sen(l.amount_rm))) }
    for (const c of charges) kinds[kindOf(c)] += c.amount_sen
    return { ...s, kinds, charged: sum(Object.values(kinds)), biggest: [...charges].sort((a, b) => b.amount_sen - a.amount_sen)[0] ?? null }
  })

  const row = (of: (month: string) => number | null) => {
    const cells = months.map(of)
    const some = cells.filter((c): c is number => c !== null && c > 0)
    const ordinary = some.length ? median(some) : 0
    return {
      months: cells,
      total_sen: sum(cells.map((c) => c ?? 0)),
      /** 0 to 4 against an ordinary statement of its own row, which is 2. */
      shades: cells.map((c) => (c === null || c <= 0 || !ordinary ? 0 : shade(c / ordinary))),
    }
  }
  const inMonth = (month: string) => read.filter((s) => s.month === month)
  const total = (month: string, of: (s: (typeof read)[number]) => number) => (inMonth(month).length ? sum(inMonth(month).map(of)) : null)

  const ids = [...new Set(read.map((s) => s.card_id))]
  const cards = ids.map((id) => ({ id, name: read.find((s) => s.card_id === id)!.card, ...row((m) => inMonth(m).find((s) => s.card_id === id)?.charged ?? null) }))
  const charged = row((m) => total(m, (s) => s.charged))
  // A month with one card's statement missing would only look cheap.
  const whole = months.filter((m) => inMonth(m).length === ids.length)
  const top = [...whole].sort((a, b) => total(b, (s) => s.charged)! - total(a, (s) => s.charged)!)[0]
  const biggest = top ? inMonth(top).flatMap((s) => (s.biggest ? [s.biggest] : [])).sort((a, b) => b.amount_sen - a.amount_sen)[0] : undefined

  // Whether a statement was paid shows on the next one.
  const paid = read.flatMap((s) => {
    const next = read.find((n) => n.card_id === s.card_id && n.month === addMonths(s.month, 1))
    if (!next) return []
    return [-sum(next.statement.lines.filter((l) => l.kind === 'payment').map((l) => sen(l.amount_rm))) >= sen(s.statement.total_due_rm)]
  })

  return {
    months,
    cards,
    charged,
    kinds: KINDS.map((id) => ({ id, ...row((m) => total(m, (s) => s.kinds[id])) })).filter((k) => k.total_sen > 0),
    others_sen: sum(read.map((s) => s.others_sen)),
    statements: read.length,
    highest: top && whole.length > 1 ? { month: top, sen: total(top, (s) => s.charged)!, biggest: biggest ?? null } : null,
    /** Of everyday buying only, friends' parts taken off: bills and instalments move for other reasons. */
    trend: direction(whole.map((m) => total(m, (s) => s.kinds.bought - s.others_sen)!)),
    paid: { checked: paid.length, in_full: paid.filter(Boolean).length },
  }
}
export type CardYear = NonNullable<ReturnType<typeof cardYear>>

/** Someone typed RM 40 for RM 39.60, or only their own part of a shared bill. */
const ROUNDED_SEN = 100
const SHARE_ROUNDED_SEN = 50
const SHARED_FROM_SEN = 5000
const MOST_SHARING = 8
const DAYS_APART = 3
const apart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000

/**
 * Card charges with no purchase recorded, after a second look: a rounded amount, or a charge that is a
 * whole number of equal parts of what was recorded, is that purchase. `spare` are purchases no charge matched.
 */
export function unrecorded(charges: Line[], spare: Line[]): { missing: Line[]; others: { line: Line; sen: number }[] } {
  let left = [...spare]
  const missing: Line[] = []
  const others: { line: Line; sen: number }[] = []
  for (const line of [...charges].sort((a, b) => b.amount_sen - a.amount_sen)) {
    const near = left.filter((p) => apart(p.date, line.date) <= DAYS_APART)
    const rounded = near.find((p) => Math.abs(p.amount_sen - line.amount_sen) <= ROUNDED_SEN)
    const part = rounded ? undefined : near.find((p) => {
      const people = Math.round(line.amount_sen / p.amount_sen)
      return p.amount_sen >= SHARED_FROM_SEN && people >= 2 && people <= MOST_SHARING && Math.abs(line.amount_sen / people - p.amount_sen) <= SHARE_ROUNDED_SEN
    })
    const found = rounded ?? part
    if (!found) missing.push(line)
    else left = left.filter((p) => p !== found)
    if (part) others.push({ line, sen: line.amount_sen - part.amount_sen })
  }
  return { missing, others }
}
