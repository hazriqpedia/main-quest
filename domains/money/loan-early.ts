/**
 * Paying plans off early: what trying it would change, and what recording it writes. Nothing here saves
 * anything. No saving is ever worked out without the lender's own figure, because how a lender
 * rebates (if at all) is not in the records. Pure. Money is integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { isOnce, paymentsIn } from './assemble.ts'
import { loansOf, type Loans } from './loans.ts'
import type { Commitment, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/**
 * The last instalment really paid, for a plan paid off now: this month if this month's was paid,
 * else last month. Never a month still ahead, which would announce money freed later.
 */
export function settledEnds(started: string | undefined, month: string, paidThisMonth: boolean): string {
  return paidThisMonth && !(started && started > month) ? month : addMonths(month, -1)
}

export function settle(c: Commitment, month: string, { on, paidThisMonth, paid_rm }: { on: string; paidThisMonth: boolean; paid_rm?: number | undefined }): Commitment {
  return {
    ...c,
    ends: settledEnds(c.started, month, paidThisMonth),
    settled: { on, ...(c.ends ? { planned_ends: c.ends } : {}), ...(paid_rm === undefined ? {} : { paid_rm }) },
  }
}

export interface EarlyPlan {
  id: string
  name: string
  monthly_sen: number
  /** The payments after this month, and what they come to. Null with no last month. */
  most_sen: number | null
  /** What it adds to its price: nothing, something, or not enough is said to tell. */
  cost: 'none' | 'adds' | 'unknown'
}

export interface Early {
  plans: EarlyPlan[]
  /** The most paying them now could take. Null when any has no last month. */
  most_sen: number | null
  unknown: string[]
  /** What is not paid in `from` because of it, and the first month that is so. */
  frees_sen: number
  /** The part of that which someone else usually gives back. */
  back_sen: number
  from: string
  monthly_before_sen: number
  monthly_after_sen: number
  share_before_pct: number | null
  share_after_pct: number | null
  /** The last payment of all, before and after. Null when open-ended or nothing is left. */
  last_before: string | null
  last_after: string | null
  none_left: boolean
  /** The month by which all of them would have ended anyway. Null when any has no last month. */
  ends_by: string | null
  /** Only against the lender's figure, and only when it is less than the payments left. */
  saves_sen: number | null
  /** What would leave the account: the lender's figure, else the most. Null when neither is known. */
  pay_out_sen: number | null
  /** The loans as they would be, for the picture. */
  trial: Loans
}

export function earlyPayoff(setup: Setup, month: string, ids: string[], figure_sen?: number): Early {
  const next = addMonths(month, 1)
  const now = loansOf(setup, month)
  const owing = new Set(now.lenders.flatMap((g) => g.loans).filter((l) => l.status === 'current' || l.status === 'upcoming').map((l) => l.id))
  const chosen = setup.commitments.filter((c) => c.kind === 'installment' && ids.includes(c.id) && owing.has(c.id))
  const picked = new Set(chosen.map((c) => c.id))
  const info = new Map(now.lenders.flatMap((g) => g.loans).map((l) => [l.id, l]))

  const plans = chosen.map((c): EarlyPlan => {
    const loan = info.get(c.id)!
    const first = c.started && c.started > next ? c.started : next
    const priced = Boolean(c.price_rm && c.started && c.ends)
    return {
      id: c.id,
      name: c.name,
      monthly_sen: isOnce(c) ? 0 : loan.monthly_sen,
      most_sen: c.ends ? toSen(c.amount_rm) * paymentsIn(c, first, c.ends) : null,
      cost: loan.extra && loan.extra.sen > 0 ? 'adds' : priced ? 'none' : 'unknown',
    }
  })

  const without = { ...setup, commitments: setup.commitments.map((c) => (picked.has(c.id) ? settle(c, month, { on: `${month}-01`, paidThisMonth: true }) : c)) }
  const trial = loansOf(without, month)
  const unknown = plans.filter((p) => p.most_sen === null).map((p) => p.name)
  const most = plans.length && !unknown.length ? sum(plans.map((p) => p.most_sen!)) : null
  const from = chosen.map((c) => (c.started && c.started > next ? c.started : next)).sort()[0] ?? next
  const before = loansOf(setup, from)
  const after = loansOf(without, from)
  const last = (loans: Loans) => (loans.debt_free ? addMonths(loans.debt_free, -1) : null)
  return {
    plans,
    most_sen: most,
    unknown,
    frees_sen: before.monthly_sen - after.monthly_sen,
    back_sen: sum(chosen.map((c) => info.get(c.id)!.for_someone?.back_sen ?? 0)),
    from,
    monthly_before_sen: before.monthly_sen,
    monthly_after_sen: after.monthly_sen,
    share_before_pct: before.share_pct,
    share_after_pct: after.share_pct,
    last_before: last(now),
    last_after: last(trial),
    none_left: plans.length > 0 && trial.count === 0,
    ends_by: chosen.length && chosen.every((c) => c.ends) ? chosen.map((c) => c.ends!).sort().at(-1)! : null,
    saves_sen: figure_sen !== undefined && most !== null && figure_sen > 0 && figure_sen < most ? most - figure_sen : null,
    pay_out_sen: plans.length ? (figure_sen ?? most) : null,
    trial,
  }
}

/**
 * Months the usable savings would last at usual spending, to one decimal, before and after paying out
 * of them. Nothing without a closed month behind "usual": a part month would flatter it.
 */
export function monthsCovered(usable_sen: number, pay_out_sen: number | null, usual_sen: number | null, usual_months: number | null): { before: number; after: number } | null {
  if (pay_out_sen === null || !usual_sen || !usual_months) return null
  const months = (sen: number) => Math.round((Math.max(sen, 0) / usual_sen) * 10) / 10
  return { before: months(usable_sen), after: months(usable_sen - pay_out_sen) }
}

/** What is left in a source after paying out of it; never below nothing. */
export const afterPaying = (balance_sen: number, pay_out_sen: number) => Math.max(balance_sen - pay_out_sen, 0)
