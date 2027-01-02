/**
 * Regular payments, checked against the card statements month by month: what repeats but is not in the
 * plan, what now costs something else, and what is planned but was not charged. Pure.
 *
 * Only cards are seen: a payment straight from the bank is never called missing. Everything here is a
 * question for the user, since two charges a month apart can still be chance.
 */
import { addMonths } from '../../core/month.ts'
import type { Commitment } from './schemas.ts'

export interface Charge {
  date: string
  description: string
  amount_sen: number
}

/** One read statement: its purchases only. */
export interface ReadStatement {
  /** The month it is paid. */
  month: string
  card_id: string
  charges: Charge[]
}

export interface RegularPayments {
  /** Earlier statements compared with, by the month paid. Empty means repeats cannot be seen yet. */
  compared_with: string[]
  /** Charged about a month apart, at the same amount, and not in the plan. */
  repeats: (Charge & { times: number; first: string; per_year_sen: number })[]
  repeats_monthly_sen: number
  changed: (Charge & { id: string; name: string; plan_sen: number })[]
  missing: {
    id: string
    name: string
    plan_sen: number
    /** The latest earlier charge found. Null when no statement read so far has one. */
    last: Charge | null
    /** Other charges from the same company this time: it may have been changed, not stopped. */
    same_company: Charge[]
  }[]
}

/** One repayment for many plans. */
export const PAY_LATER = /spaylater|atome|paylater/i
const EXACT_SEN = 5
/** A named charge this close is the same price: plans are often typed rounded. */
export const ROUNDED_SEN = 50
/** Prices in another currency move with the rate. */
const FOREIGN = /\b(USD|EUR|GBP|SGD|AUD|JPY)\b/
const FOREIGN_SHARE = 0.05
/** Further from the plan than this and it is more likely another product of the same company. */
const CHANGE_SHARE = 0.4
/** Taps with a phone are visits to a shop, never a subscription. */
export const TAP = /^AP\s/
/** Words that name a kind of payment, not who it is paid to. */
const COMMON = new Set(['insurance', 'personal', 'accident', 'loan', 'care', 'direct', 'critical', 'illness', 'life', 'medical', 'premium', 'malaysia', 'berhad', 'online', 'internet', 'phone', 'water', 'electricity', 'mobile', 'plan', 'payment', 'monthly', 'the', 'and', 'com', 'one', 'card'])

/** Banks write the company in full where people write its initials. */
const IN_FULL: [RegExp, string][] = [[/tenaga nasional/g, 'tnb']]
const wordsOf = (text: string) => (IN_FULL.reduce((said, [full, short]) => said.replace(full, short), text.toLowerCase()).match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3 && /[a-z]/.test(w) && !COMMON.has(w))
/** "Demo" names "DEMOTV": banks run names together. Short words must stand alone. */
export const names = (bill: string, description: string) => {
  const said = wordsOf(description)
  return wordsOf(bill).some((w) => said.some((s) => s === w || (w.length >= 4 && s.startsWith(w))))
}
/** Who was paid: the first word that says something, since banks change the rest of the line. */
export const company = (description: string) => wordsOf(description).find((w) => w.length >= 4) ?? wordsOf(description)[0] ?? ''
const samePrice = (a: number, b: number, description: string, allowed = EXACT_SEN) =>
  Math.abs(a - b) <= Math.max(allowed, FOREIGN.test(description) ? b * FOREIGN_SHARE : 0)
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000
const aMonthApart = (a: string, b: string) => daysBetween(a, b) >= 26 && daysBetween(a, b) <= 35
const planSen = (c: Commitment) => Math.round(c.amount_rm * 100)

/** How sure it is that a charge is this payment, 0 the surest. Null when it is not. */
function fit(c: Commitment, charge: Charge): number | null {
  const plan = planSen(c)
  const named = names(c.name, charge.description)
  if (named && samePrice(charge.amount_sen, plan, '')) return 0
  if (named && samePrice(charge.amount_sen, plan, charge.description, ROUNDED_SEN)) return 1
  // Banks print the shop, not what was bought, so an instalment is often known by its amount alone.
  if (!named) return c.card_id && !c.variable && !TAP.test(charge.description) && samePrice(charge.amount_sen, plan, '') ? 2 : null
  if (c.variable) return 3
  return c.card_id && !c.due_months && !c.lender && Math.abs(charge.amount_sen - plan) <= plan * CHANGE_SHARE ? CHANGED : null
}
const CHANGED = 4

/** Each payment takes one charge, the surest pairs first. */
function pair(charges: Charge[], plan: Commitment[]) {
  const pairs = plan
    .flatMap((c) => charges.flatMap((charge) => {
      const rank = fit(c, charge)
      return rank === null ? [] : [{ c, charge, rank, gap: Math.abs(charge.amount_sen - planSen(c)) }]
    }))
    .sort((a, b) => a.rank - b.rank || a.gap - b.gap)
  const found = new Map<string, { charge: Charge; rank: number }>()
  const used = new Set<Charge>()
  for (const { c, charge, rank } of pairs) {
    if (found.has(c.id) || used.has(charge)) continue
    found.set(c.id, { charge, rank })
    used.add(charge)
  }
  return { found, left: charges.filter((charge) => !used.has(charge)) }
}

/** The charges that are planned payments or a pay-later repayment, so they are not shopping. For a statement of any age. */
export function billCharges(charges: Charge[], plan: Commitment[]): Set<Charge> {
  const later = charges.filter((c) => PAY_LATER.test(c.description))
  const { found } = pair(charges.filter((c) => !PAY_LATER.test(c.description)), plan)
  return new Set([...later, ...[...found.values()].map((f) => f.charge)])
}

/** Null when no statement paid in the month has been read. */
export function regularPayments(month: string, statements: ReadStatement[], commitments: Commitment[]): RegularPayments | null {
  const now = statements.filter((s) => s.month === month)
  if (!now.length) return null
  const plan = commitments.filter((c) => c.active)
  const at = (m: string) => pair(statements.filter((s) => s.month === m).flatMap((s) => s.charges).filter((c) => !PAY_LATER.test(c.description)), plan)
  const current = at(month)
  const earlier = [...new Set(statements.map((s) => s.month))].filter((m) => m < month).sort().reverse()
  const past = new Map(earlier.map((m) => [m, at(m)]))

  const repeats = current.left.flatMap((charge) => {
    if (TAP.test(charge.description)) return []
    const like = (c: Charge) => company(c.description) === company(charge.description) && samePrice(c.amount_sen, charge.amount_sen, charge.description)
    // Twice on one statement is a habit, not a monthly payment.
    if (current.left.filter(like).length > 1) return []
    let times = 1
    let first = charge.date
    for (let m = addMonths(month, -1); past.has(m); m = addMonths(m, -1)) {
      const before = past.get(m)!.left.filter(like)
      if (before.length !== 1 || !aMonthApart(before[0]!.date, first)) break
      first = before[0]!.date
      times += 1
    }
    return times > 1 ? [{ ...charge, times, first, per_year_sen: charge.amount_sen * 12 }] : []
  }).sort((a, b) => b.amount_sen - a.amount_sen)
  const repeating = new Set(repeats.map((r) => `${r.date}${r.description}${r.amount_sen}`))

  const changed = plan.flatMap((c) => {
    const hit = current.found.get(c.id)
    return hit?.rank === CHANGED ? [{ ...hit.charge, id: c.id, name: c.name, plan_sen: planSen(c) }] : []
  })

  const missing = plan.flatMap((c) => {
    const dates = now.filter((s) => s.card_id === c.card_id).flatMap((s) => s.charges.map((x) => x.date)).sort()
    const [from, to] = [dates[0], dates.at(-1)]
    // Not on a card that was read, not the same every month, paid through a provider, or not running then.
    if (!from || !to || c.variable || c.due_months || c.lender || current.found.has(c.id)) return []
    // A loan's months are the ones its statements are paid in; anything else goes by the day it is charged.
    const [begins, until] = c.kind === 'installment' ? [month, month] : [from.slice(0, 7), to.slice(0, 7)]
    if ((c.ends && c.ends < until) || (c.started && c.started > begins)) return []
    const last = earlier.map((m) => past.get(m)!.found.get(c.id)?.charge).find(Boolean) ?? null
    // Its day has not come yet on this statement: it will be on the next.
    if (last && last.date.slice(0, 7) >= addMonths(to.slice(0, 7), -1) && last.date.slice(8) > to.slice(8)) return []
    const same = current.left.filter((x) => names(c.name, x.description) && !repeating.has(`${x.date}${x.description}${x.amount_sen}`))
    return [{ id: c.id, name: c.name, plan_sen: planSen(c), last, same_company: same }]
  })

  return { compared_with: earlier, repeats, repeats_monthly_sen: repeats.reduce((total, r) => total + r.amount_sen, 0), changed, missing }
}
