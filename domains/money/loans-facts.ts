/**
 * What an advisor needs to judge the loans: what is owed and when it ends, how the load changed over
 * the closed months, and where freed money could go. Worked out once so advice never does its own sums.
 * Pure. Money is integer sen.
 */
import { sha256 } from '../../core/files.ts'
import { isOnce, payFor } from './assemble.ts'
import type { AdviceFacts } from './insights.ts'
import type { LoanCheck } from './loan-check.ts'
import { loansOf, loansPart } from './loans.ts'
import type { Account, ClosedMonth, DraftMonth, Setup } from './schemas.ts'

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** Changes only when the loans or the pay do, so the written view can be marked as older. */
export function loansBasis(setup: Setup, month: string, checks: LoanCheck[] = []): string {
  // The number marks views written before the sums changed (one-off bills, some-months plans), or before the statements were compared.
  return sha256(JSON.stringify([3, payFor(setup.pay, month)?.net_rm ?? null, loansPart(setup), checks.map((c) => [c.id, c.verdict, c.fix?.key ?? null])]))
}

export function loansFacts({ month, setup, worked, months, accounts, checks = [] }: {
  month: string
  setup: Setup
  worked: AdviceFacts
  /** Months with something entered, closed or still open. */
  months: (DraftMonth | ClosedMonth)[]
  accounts: Account[]
  /** Each loan against the card statements that were read. */
  checks?: LoanCheck[]
}) {
  const loans = loansOf(setup, month)
  const statementOn = (id: string) => {
    const check = checks.find((c) => c.id === id)
    return check ? { verdict: check.verdict, card: cardName(check.card_id), paid_in: check.month, bank_count: check.count, why: check.why } : null
  }
  const cardName = (id: string | null) => setup.cards.find((c) => c.id === id)?.name ?? 'bank'
  // A purchase paid on one bill is not a monthly load.
  const oneOffs = new Set(setup.commitments.filter(isOnce).map((c) => c.id))
  const recent = [...months].sort((a, b) => a.month.localeCompare(b.month)).slice(-12)

  return {
    month,
    based_on: loansBasis(setup, month, checks),
    you: worked.you,
    pay: worked.pay,
    loans: {
      count: loans.count,
      monthly_sen: loans.monthly_sen,
      owed_sen: loans.owed_sen,
      loans_without_last_month: loans.open_ended,
      share_of_pay_pct: loans.share_pct,
      /** Paid in one go this month, beside `monthly_sen`. */
      paid_once_sen: loans.once_sen,
      debt_free_from: loans.debt_free,
      payoff_schedule: loans.schedule,
      checks: loans.checks,
      paused: loans.paused,
    },
    by_lender: loans.lenders.map((group) => ({
      lender: group.label || null,
      monthly_sen: group.monthly_sen,
      owed_sen: group.owed_sen,
      last_payment: group.last_end,
      plans: group.loans.map((l) => ({
        name: l.name,
        status: l.status,
        monthly_sen: l.monthly_sen,
        paid_with: cardName(l.card_id),
        /** The first payment when it is still ahead: owed, but not in what is paid each month yet. */
        starts: l.starts,
        last_payment: l.ends,
        /** The whole price on one bill: it frees nothing each month when paid. */
        paid_once: l.once,
        months_left: l.left?.months ?? null,
        owed_sen: l.left?.sen ?? null,
        progress: l.progress,
        extra_cost: l.extra,
        /** What the card statement says: verdict, the month it was paid, the bank's count. Null: nothing was compared, so it is not verified. */
        statement: statementOn(l.id),
        /** Bought for someone else: who, and what they usually give back a month. Still counted in full above. */
        for_someone: l.for_someone,
      })),
    })),
    cleared: loans.finished,
    /** Months, oldest first: what loans took, against pay then. Shows whether the load is coming down. */
    history: recent.map((m) => {
      const taken = sum(m.commitments.filter((c) => c.kind === 'installment' && !oneOffs.has(c.id)).map((c) => c.expected_sen))
      const share = m.totals.income_sen ? Math.round((taken / m.totals.income_sen) * 100) : null
      return {
        month: m.month,
        preview: m.status === 'draft',
        loans_sen: taken,
        income_sen: m.totals.income_sen,
        share_of_pay_pct: share,
      }
    }),
    /** Money that loans free from a month on, and what else the plan does with it. */
    frees_up: worked.frees_up,
    savings_plan: setup.savings_plan.map((s) => ({ name: s.name, amount_sen: Math.round(s.amount_rm * 100) })),
    accounts: accounts.map((a) => ({ name: a.name, purpose: a.purpose, goal: a.goal ?? null })),
  }
}
