/**
 * Loans and instalments (buy now, pay later included) worked out from the same payment lines the
 * Planning screen reads, so a change on either shows on both. Nothing here is stored. Pure.
 * Money is integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { amountFor, isOnce, paymentMonths, paymentsIn } from './assemble.ts'
import { planFor, type Plan } from './plan.ts'
import type { Commitment, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const monthName = (month: string) =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** A loan this close to its last payment is worth deciding the freed money for. */
const ENDING_MONTHS = 3

export interface Loan {
  id: string
  name: string
  /** As typed. Null when none is said. */
  lender: string | null
  card_id: string | null
  /** What it takes each month (a plan due in some months only is spread over twelve). */
  monthly_sen: number
  /** Every month after this one: what was typed for this month is not carried on. */
  usual_sen: number
  /** The first payment, when it is still ahead: owed already, but not paid each month yet. */
  starts: string | null
  ends: string | null
  /** Paid in one go, on one bill. */
  once: boolean
  /** Payments left, and what they come to. Null when no last month is set. */
  left: { months: number; sen: number } | null
  status: Plan['commitments'][string]['status']
  /** From `started` and `ends`: how far along. Null when either is not said. */
  progress: { paid: number; of: number; percent: number } | null
  /** From `price_rm`, `started` and `ends`: what it costs beyond the price. Null when not enough is said. */
  extra: {
    sen: number
    pct_of_price: number
    /** The same for each payment, so a long plan does not look dearer than a short one at the same rate. */
    per_payment_pct: number
  } | null
  /** Whether what it cost at the shop, or was borrowed, is recorded. */
  priced: boolean
  /** Paid off early, and what was paid if said. */
  settled: { on: string; planned_ends: string | null; paid_sen: number | null } | null
  /** Bought for someone else: who, and what they usually give back a month. Still owed in full, so it counts in full here. */
  for_someone: { who: string; back_sen: number } | null
}

export interface LenderGroup {
  /** Lower case; empty for loans with no lender. */
  key: string
  /** The first spelling used, or empty. */
  label: string
  loans: Loan[]
  /** Ones being paid now, each month. */
  monthly_sen: number
  owed_sen: number
  /** The latest last payment among loans still owed, or null if any has none. */
  last_end: string | null
}

export interface Step {
  month: string
  ends: string[]
  freed_sen: number
  monthly_after_sen: number
  once: { names: string[]; sen: number } | null
  starts: string[]
  added_sen: number
}

export interface Loans {
  month: string
  /** Loans still owed, those not started included. */
  count: number
  /** What the ones being paid now take each month. A purchase paid on one bill is not in it. */
  monthly_sen: number
  /** The same at usual amounts. */
  usual_monthly_sen: number
  /** Plans whose amount typed for this month is not the usual one. */
  differs: Plan['differs']
  /** Paid in one go this month, beside the monthly figure. */
  once_sen: number
  once_names: string[]
  /** What is still to pay on every loan with a last month. */
  owed_sen: number
  /** Loans with no last month, so the total owed is more than shown. */
  open_ended: number
  pay_sen: number | null
  share_pct: number | null
  /** The month after the last payment; null while any loan has no last month, or there are none. */
  debt_free: string | null
  lenders: LenderGroup[]
  /**
   * Each month a plan starts or makes its last payment: what that frees or adds, and what is paid
   * each month after it. `once` is what is paid in one go: it frees nothing, so it is kept apart.
   */
  schedule: Step[]
  /** Cleared, by running out or by paying early. */
  finished: { id: string; name: string; ends: string; monthly_sen: number; once: boolean; settled: Loan['settled'] }[]
  paused: number
  checks: { code: string; message: string }[]
}

function loanOf(c: Commitment, plan: Plan, month: string): Loan {
  const info = plan.commitments[c.id]!
  const once = isOnce(c)
  let progress: Loan['progress'] = null
  let extra: Loan['extra'] = null
  // Once settled, `ends` is shortened, so progress and cost worked from it would be too low.
  if (c.started && c.ends && c.ends >= c.started && !c.settled) {
    const of = paymentsIn(c, c.started, c.ends)
    const paid = month > c.started ? Math.min(of, paymentsIn(c, c.started, addMonths(month, -1))) : 0
    if (!once && of > 0) progress = { paid, of, percent: Math.round((paid / of) * 100) }
    if (c.price_rm !== undefined && c.price_rm > 0 && of > 0) {
      // Each payment at what was usual then.
      const sen = paymentMonths(c, c.started, c.ends).reduce((total, m) => total + toSen(amountFor(c, m)), 0) - toSen(c.price_rm)
      if (sen > 0 || (sen === 0 && !once)) {
        const share = (sen / toSen(c.price_rm)) * 100
        extra = { sen, pct_of_price: Math.round(share * 10) / 10, per_payment_pct: Math.round((share / of) * 100) / 100 }
      }
    }
  }
  return {
    id: c.id,
    name: c.name,
    lender: c.lender ?? null,
    card_id: c.card_id ?? null,
    monthly_sen: info.monthly_sen,
    usual_sen: info.usual_sen,
    starts: info.status === 'upcoming' ? c.started! : null,
    ends: c.ends ?? null,
    once,
    left: info.left,
    // Cleared the moment it is paid off, even if this month's instalment was still paid.
    status: c.settled ? 'finished' : info.status,
    progress,
    extra,
    priced: Boolean(c.price_rm),
    settled: c.settled ? { on: c.settled.on, planned_ends: c.settled.planned_ends ?? null, paid_sen: c.settled.paid_rm === undefined ? null : toSen(c.settled.paid_rm) } : null,
    for_someone: c.for_someone ? { who: c.for_someone.who, back_sen: plan.commitments[c.id]!.back_sen } : null,
  }
}

/** Dearest first, by what it adds for each payment. One whose cost is not known goes last. */
export const byCost = (a: Pick<Loan, 'extra' | 'name'>, b: Pick<Loan, 'extra' | 'name'>) =>
  (b.extra?.per_payment_pct ?? -1) - (a.extra?.per_payment_pct ?? -1) || (b.extra?.sen ?? -1) - (a.extra?.sen ?? -1) || a.name.localeCompare(b.name)

/** Loans still owed that cost more than their price, the dearest first: repaid before anything new is saved, while free ones run on. */
export const extraCosts = (setup: Setup, month: string) =>
  loansOf(setup, month)
    .lenders.flatMap((group) => group.loans)
    .filter((l) => owed(l) && l.extra !== null && l.extra.sen > 0)
    .toSorted(byCost)
    .map((l) => ({ name: l.name, ...l.extra!, owed_sen: l.left?.sen ?? null, last_payment: l.ends }))

const owed = (loan: Loan) => loan.status === 'current' || loan.status === 'upcoming'

/** What is paid each month after `month`: owed then, started by the next one, and not a one-off bill. */
export function monthlyAfter(loans: Loan[], month: string): number {
  return sum(loans.filter((l) => owed(l) && !l.once && (!l.ends || l.ends > month) && !(l.starts && l.starts > addMonths(month, 1))).map((l) => l.usual_sen))
}

/** Loans together by a label, by default the lender. */
export function groupsOf(loans: Loan[], labelOf = (loan: Loan) => loan.lender?.trim() ?? ''): LenderGroup[] {
  const groups = new Map<string, LenderGroup>()
  for (const loan of loans) {
    const label = labelOf(loan)
    const key = label.toLowerCase()
    const group = groups.get(key) ?? { key, label, loans: [], monthly_sen: 0, owed_sen: 0, last_end: null }
    group.loans.push(loan)
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    const owing = group.loans.filter(owed)
    group.loans.sort((a, b) => (a.ends ?? '9999-12').localeCompare(b.ends ?? '9999-12') || a.name.localeCompare(b.name))
    group.monthly_sen = sum(owing.filter((l) => l.status === 'current' && !l.once).map((l) => l.monthly_sen))
    group.owed_sen = sum(owing.map((l) => l.left?.sen ?? 0))
    group.last_end = owing.length && owing.every((l) => l.ends) ? owing.map((l) => l.ends!).sort().at(-1)! : null
  }
  // Largest monthly first; loans with no lender last.
  return [...groups.values()].sort((a, b) => Number(a.key === '') - Number(b.key === '') || b.monthly_sen - a.monthly_sen || a.label.localeCompare(b.label))
}

export function loansOf(setup: Setup, month: string, plan: Plan = planFor(setup, month)): Loans {
  const all = setup.commitments.filter((c) => c.kind === 'installment')
  const loans = all.map((c) => loanOf(c, plan, month))
  const shown = loans.filter((l) => l.status !== 'finished')
  const current = loans.filter((l) => l.status === 'current')
  const owing = loans.filter(owed)
  const monthly = sum(current.filter((l) => !l.once).map((l) => l.monthly_sen))
  const oneOff = current.filter((l) => l.once)
  const pay = plan.totals.pay_sen
  const share = pay ? Math.round((monthly / pay) * 100) : null
  const open = owing.filter((l) => !l.ends)

  const endings = [...new Set(owing.flatMap((l) => (l.ends ? [l.ends] : [])))].sort()
  const beginnings = owing.flatMap((l) => (l.starts && !l.once ? [l.starts] : []))
  const schedule: Step[] = [...new Set([...endings, ...beginnings])].sort().map((at) => {
    const ending = owing.filter((l) => l.ends === at && !l.once)
    const once = owing.filter((l) => l.ends === at && l.once)
    const starting = owing.filter((l) => l.starts === at && !l.once)
    return {
      month: at,
      ends: ending.map((l) => l.name),
      freed_sen: sum(ending.map((l) => l.usual_sen)),
      monthly_after_sen: monthlyAfter(owing, at),
      once: once.length ? { names: once.map((l) => l.name), sen: sum(once.map((l) => l.monthly_sen)) } : null,
      starts: starting.map((l) => l.name),
      added_sen: sum(starting.map((l) => l.usual_sen)),
    }
  })

  const finished = loans.filter((l) => l.status === 'finished').map((l) => ({ id: l.id, name: l.name, ends: l.ends!, monthly_sen: l.monthly_sen, once: l.once, settled: l.settled }))
  const checks: Loans['checks'] = []
  if (open.length) {
    checks.push({ code: 'no_end', message: `${listed(open.map((l) => l.name))} ${open.length === 1 ? 'has' : 'have'} no last payment month, so the date you are free cannot be worked out.` })
  }
  const soon = schedule.find((s) => s.ends.length > 0 && s.month <= addMonths(month, ENDING_MONTHS - 1))
  if (soon) {
    checks.push({ code: 'ends', message: `${listed(soon.ends)}: last payment ${monthName(soon.month)}, freeing ${rm(soon.freed_sen)} a month. Decide where it goes.` })
  }

  return {
    month,
    count: owing.length,
    monthly_sen: monthly,
    usual_monthly_sen: sum(current.filter((l) => !l.once).map((l) => l.usual_sen)),
    differs: plan.differs.filter((d) => current.some((l) => l.id === d.id && !l.once)),
    once_sen: sum(oneOff.map((l) => l.monthly_sen)),
    once_names: oneOff.map((l) => l.name),
    owed_sen: sum(owing.map((l) => l.left?.sen ?? 0)),
    open_ended: open.length,
    pay_sen: pay,
    share_pct: share,
    debt_free: owing.length && !open.length ? addMonths(endings.at(-1)!, 1) : null,
    lenders: groupsOf(shown),
    schedule,
    finished,
    paused: loans.filter((l) => l.status === 'paused').length,
    checks: checks.slice(0, 3),
  }
}

/** Only the parts of the setup that change the loans, for marking Claude's view as older. */
export const loansPart = (setup: Setup) => setup.commitments.filter((c) => c.kind === 'installment')
