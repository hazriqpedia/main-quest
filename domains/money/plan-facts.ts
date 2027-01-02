/**
 * What an advisor needs to question the plan: the plan itself beside what really happened.
 * Worked out once so advice never has to do its own sums. Pure. Money is integer sen.
 */
import { sha256 } from '../../core/files.ts'
import { isCurrent, payFor } from './assemble.ts'
import { isComplete } from './complete.ts'
import { everydayOf } from './everyday.ts'
import type { AdviceFacts } from './insights.ts'
import { extraCosts } from './loans.ts'
import { monthsAhead, type PlanEvent } from './plan-months.ts'
import { planAgainstReal } from './plan-real.ts'
import type { MonthSpend } from './usual.ts'
import { planFor, shareOfEveryday, shareOfPayment, type LastStatement } from './plan.ts'
import type { ClosedMonth, DraftMonth, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)

/** Changes only when the plan does, so the written view can be marked as older. */
export function planBasis(setup: Setup, month: string): string {
  const { savings_plan, cards, commitments, everyday, budget, commute } = setup
  return sha256(JSON.stringify([payFor(setup.pay, month)?.net_rm ?? null, savings_plan, cards, commitments, everyday, budget, ...(commute ? [commute] : [])]))
}

/** One card statement that was paid, as far as it is known. */
export interface PaidStatement {
  month: string
  card: string
  entered_sen: number | null
  /** From the bank's statement, once read. */
  charged_sen: number | null
  due_sen: number | null
  others_sen: number | null
  not_recorded_sen: number | null
  fees_sen: number | null
}

export function planFacts({ month, setup, last, worked, months, statements, events = [], full = [] }: {
  month: string
  setup: Setup
  last: LastStatement[]
  worked: AdviceFacts
  /** Months with something entered, closed or still open. */
  months: (DraftMonth | ClosedMonth)[]
  statements: PaidStatement[]
  /** Dated costs: named beside a month, never part of its figure. */
  events?: PlanEvent[]
  /** Purchases by kind of each complete month. */
  full?: MonthSpend[]
}) {
  const plan = planFor(setup, month, last)
  const cardName = (id: string | undefined) => setup.cards.find((c) => c.id === id)?.name ?? 'bank'
  const recent = [...months].sort((a, b) => a.month.localeCompare(b.month)).slice(-6)

  const planned = new Map<string, number>()
  // The way to the office is an everyday line too.
  for (const e of everydayOf(setup, month)) planned.set(e.category, (planned.get(e.category) ?? 0) + toSen(e.amount_rm))
  // A month whose purchases are not all in would read as spending nothing.
  const whole = recent.filter((m) => m.totals.transaction_count > 0 && isComplete(m))
  const categories = new Set([...planned.keys(), ...whole.flatMap((m) => Object.keys(m.variable_by_category_sen))])

  return {
    month,
    based_on: planBasis(setup, month),
    you: worked.you,
    pay: worked.pay,
    plan: {
      totals: plan.totals,
      budget_target: plan.budget,
      budget_percent: setup.budget,
      /** The plan as needs, wants and savings beside the split; only the plan is split this way. */
      split: plan.split,
      where_it_goes: plan.spread,
      checks: plan.checks,
      ahead: plan.ahead,
      month_by_month: plan.forecast,
      /** Past those six months, to December: the months nothing covers, after what earlier months leave. */
      short_to_december: plan.short,
      /** Before saving more. The rest about loans is in the loans facts. */
      instalments_with_extra_cost: extraCosts(setup, month),
      cards: setup.cards.map((card) => ({ name: card.name, ...plan.cards[card.id]! })),
      bank: plan.bank,
    },
    payments: setup.commitments
      .filter((c) => isCurrent(c, month))
      .map((c) => ({
        name: c.name,
        kind: c.kind,
        amount_sen: toSen(c.amount_rm),
        monthly_sen: plan.commitments[c.id]!.monthly_sen,
        varies: c.variable,
        paid_with: cardName(c.card_id),
        ends: c.ends ?? null,
        months_left: plan.commitments[c.id]!.left?.months ?? null,
        share: shareOfPayment(c),
        /** Paid for someone else: who, and what usually comes back a month. Only the rest is counted in what is left. */
        for_someone: c.for_someone ? { who: c.for_someone.who, back_sen: plan.commitments[c.id]!.back_sen } : null,
      })),
    everyday: setup.everyday.map((e) => ({ name: e.name, category: e.category, amount_sen: toSen(e.amount_rm), paid_with: cardName(e.card_id), share: shareOfEveryday(e) })),
    /** Dated costs in the months ahead, and what each month leaves with and without them. */
    months_with_dated_costs: monthsAhead(() => setup, month, events).filter((m) => m.costs.length).map((m) => ({ month: m.month, left_sen: m.left_sen, costs: m.costs, short_with_costs_sen: m.short_with_costs_sen })),
    /** Each kind planned beside its usual over complete months, as Planning shows it. */
    against_usual: planAgainstReal(setup, month, full),
    /** Ways to the office priced at the usual office days; the chosen one is already in the totals. */
    commute: plan.commute && {
      ...plan.commute,
      options: plan.commute.options.map((o) => {
        const way = setup.commute!.options.find((c) => c.id === o.id)
        const bill = setup.commitments.find((c) => c.id === way?.bill_id && isCurrent(c, month))
        /** `in_payments`: its monthly part is one of `payments`, under this name. The same money, not a second cost. */
        return { ...o, paid_with: cardName(way?.card_id), in_payments: bill?.name ?? null }
      }),
    },
    savings: setup.savings_plan.map((s) => ({ name: s.name, amount_sen: toSen(s.amount_rm) })),
    /** Purchases recorded in the export, bills left out, beside what was planned. Complete months only. */
    planned_against_recorded: [...categories].sort().map((category) => ({
      category,
      planned_sen: planned.get(category) ?? 0,
      recorded: whole.map((m) => ({
        month: m.month,
        sen: m.variable_by_category_sen[category] ?? 0,
        up_to: m.spending?.recorded_to ?? null,
      })),
    })),
    months: recent.map((m) => ({
      month: m.month,
      preview: m.status === 'draft',
      income_sen: m.totals.income_sen,
      money_out_sen: m.totals.spend_sen,
      savings_sen: m.totals.savings_sen,
      left_in_bank_sen: m.totals.left_over_sen,
      spending_money: m.spending ?? null,
    })),
    statements,
    frees_up: worked.frees_up,
    yearly_costs: worked.yearly_costs,
    usual_money_out: worked.outgoings,
  }
}
