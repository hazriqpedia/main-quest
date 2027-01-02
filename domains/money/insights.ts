/**
 * The facts an advisor needs, worked out once so advice never has to do its own sums. Pure.
 * Money is integer sen, except account balances in grams.
 */
import { addMonths, lastDay, monthIndex } from '../../core/month.ts'
import type { profileSchema } from '../../core/schemas.ts'
import type { z } from 'zod'
import { ledger, type Transfer } from './accounts.ts'
import { isCurrent, isOnce, isOwed, payFor } from './assemble.ts'
import { planFor } from './plan.ts'
import type { Account, ClosedMonth, DraftMonth, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const percent = (part: number, whole: number) => Math.round((part / whole) * 100)
const change = (now: number, before: number) => Math.round(((now - before) / before) * 1000) / 10

export interface FactsInput {
  month: string
  setup: Setup
  profile: z.infer<typeof profileSchema> | null
  accounts: Account[]
  transfers: Transfer[]
  /** The month being reviewed. */
  current: DraftMonth | ClosedMonth
  /** Closed months, any order. */
  history: ClosedMonth[]
}

export function age(birthday: string | undefined, month: string): number | null {
  if (!birthday) return null
  const end = `${month}-${String(lastDay(month)).padStart(2, '0')}`
  const years = Number(end.slice(0, 4)) - Number(birthday.slice(0, 4))
  return end.slice(5) < birthday.slice(5) ? years - 1 : years
}

/** Money out in a usual month: the closed months, or failing that this one. */
export function usualSpending(closed: ClosedMonth[], current: DraftMonth | ClosedMonth) {
  const recent = [...closed].sort((a, b) => a.month.localeCompare(b.month)).slice(-3)
  return recent.length
    ? { usual_monthly_sen: Math.round(sum(recent.map((m) => m.totals.spend_sen)) / recent.length), basis: `average of ${recent.length} closed month(s)`, months: recent.map((m) => ({ month: m.month, spend_sen: m.totals.spend_sen })) }
    : { usual_monthly_sen: current.totals.spend_sen, basis: current.status === 'draft' ? 'this month so far' : 'this month', months: [{ month: current.month, spend_sen: current.totals.spend_sen }] }
}

export function adviceFacts({ month, setup, profile, accounts, transfers, current, history }: FactsInput) {
  const plan = planFor(setup, month)
  const jobs = [...(profile?.career ?? [])].sort((a, b) => a.from.localeCompare(b.from))
  const job = jobs.filter((j) => !j.to && j.from <= month).at(-1)

  const pay = payFor(setup.pay, month)
  const row = plan.pay.find((p) => p.status === 'current')
  const yearAgo = payFor(setup.pay, addMonths(month, -12))

  const live = setup.commitments.filter((c) => isCurrent(c, month))
  const fixed = plan.totals.commitments_sen
  // Owed ones, so a plan that starts next month is not missed; `starts` says it is not paid yet.
  const installments = setup.commitments
    .filter((c) => c.kind === 'installment' && isOwed(c, month) && !c.settled)
    .map((c) => ({
      name: c.name,
      monthly_sen: plan.commitments[c.id]!.monthly_sen,
      starts: isCurrent(c, month) ? null : c.started!,
      ends: c.ends ?? null,
      paid_once: isOnce(c),
      lender: c.lender ?? null,
      months_left: plan.commitments[c.id]!.left?.months ?? null,
      left_sen: plan.commitments[c.id]!.left?.sen ?? null,
      on_card: Boolean(c.card_id),
    }))
    .sort((a, b) => (a.ends ?? '9').localeCompare(b.ends ?? '9'))

  /** One line per lender: a provider sends a single repayment for all its plans, which is what a statement shows. */
  const byLender = [...new Set(installments.flatMap((i) => (i.lender ? [i.lender] : [])))].map((lender) => {
    const plans = installments.filter((i) => i.lender === lender)
    return { lender, plans: plans.length, monthly_sen: sum(plans.filter((i) => !i.starts && !i.paid_once).map((i) => i.monthly_sen)), left_sen: sum(plans.map((i) => i.left_sen ?? 0)) }
  })

  const endings = [...new Set(installments.flatMap((i) => (i.ends && !i.paid_once ? [i.ends] : [])))]
  let freed = 0
  const freesUp = endings.map((ends) => {
    const done = installments.filter((i) => i.ends === ends && !i.paid_once)
    const monthly = sum(done.map((i) => i.monthly_sen))
    freed += monthly
    return { from: addMonths(ends, 1), names: done.map((i) => i.name), monthly_sen: monthly, total_monthly_sen: freed }
  })

  const yearly = Array.from({ length: 12 }, (_, i) => addMonths(month, i + 1))
    .flatMap((m) =>
      setup.commitments
        .filter((c) => c.active && c.due_months?.includes((monthIndex(m) % 12) + 1) && !(c.ends && c.ends < m))
        .map((c) => ({ name: c.name, month: m, amount_sen: toSen(c.amount_rm) })),
    )

  const closed = [...history].filter((m) => m.month < month).sort((a, b) => a.month.localeCompare(b.month))
  const usual = usualSpending(closed, current)

  const year = month.slice(0, 4)
  const list = accounts.map((account) => {
    const { balance, checked, history: moves } = ledger(account, transfers, month)
    const total = (types: string[]) => sum(moves.filter((m) => m.date.startsWith(year) && types.includes(m.type)).map((m) => m.amount))
    const held = balance / 100
    return {
      name: account.name,
      unit: account.unit,
      /** RM, or grams. */
      balance: held,
      last_checked: checked,
      months_of_spending:
        account.unit === 'RM' && usual.usual_monthly_sen > 0 ? Math.round((balance / usual.usual_monthly_sen) * 10) / 10 : null,
      goal: account.goal
        ? {
            target: account.goal.target,
            by: account.goal.by ?? null,
            percent: Math.min(Math.floor((held / account.goal.target) * 100), 100),
            remaining: Math.max(Math.round((account.goal.target - held) * 100) / 100, 0),
          }
        : null,
      put_in_this_year_sen: account.unit === 'RM' ? total(['in', 'transfer']) : null,
      dividends_this_year_sen: account.unit === 'RM' ? total(['dividend']) : null,
      taken_out_this_year_sen: account.unit === 'RM' ? total(['out']) : null,
    }
  })

  const paySen = plan.totals.pay_sen
  const best = [...setup.pay].filter((p) => p.from <= month).sort((a, b) => b.net_rm - a.net_rm || b.from.localeCompare(a.from))[0]
  const cards = current.cards.map((card) => {
    const regular = sum(live.filter((c) => c.card_id === card.id && !c.due_months).map((c) => toSen(c.amount_rm)))
    return {
      name: card.name,
      statement_sen: card.statement_sen,
      /** What is charged to this card every month, from Setup. */
      regular_sen: regular,
      /** Roughly the everyday spending on the statement. */
      beyond_regular_sen: Math.max(card.statement_sen - regular, 0),
      /** Worth asking about: a wrong amount, or payments that are not really on this card. */
      smaller_than_regular: card.statement_sen < regular,
    }
  })
  const goal = paySen === null ? null : Math.round((paySen * setup.budget.savings) / 100)
  return {
    month,
    you: {
      age: age(profile?.about.birthday, month),
      job: job ? { employer: job.employer, role: job.role ?? null, since: job.from, months: monthIndex(month) - monthIndex(job.from) } : null,
    },
    pay: {
      net_sen: paySen,
      gross_sen: row?.gross_sen ?? null,
      since: pay?.from ?? null,
      months_since_change: pay ? monthIndex(month) - monthIndex(pay.from) : null,
      last_change_pct: row?.change_pct ?? null,
      last_change_reason: pay?.reason ?? null,
      change_over_year_pct: pay && yearAgo ? change(pay.net_rm, yearAgo.net_rm) : null,
      highest: best ? { net_sen: toSen(best.net_rm), from: best.from } : null,
    },
    fixed: {
      monthly_sen: fixed,
      share_of_pay_pct: paySen ? percent(fixed, paySen) : null,
      by_kind_sen: plan.groups,
    },
    installments,
    installments_by_lender: byLender,
    frees_up: freesUp,
    subscriptions_and_insurance: live
      .filter((c) => c.kind === 'subscription' || c.kind === 'insurance')
      .map((c) => ({ name: c.name, kind: c.kind, monthly_sen: plan.commitments[c.id]!.monthly_sen }))
      .sort((a, b) => b.monthly_sen - a.monthly_sen),
    yearly_costs: {
      items: yearly,
      total_sen: sum(yearly.map((y) => y.amount_sen)),
      per_month_sen: Math.round(sum(yearly.map((y) => y.amount_sen)) / 12),
    },
    savings_plan: {
      monthly_sen: plan.totals.savings_sen,
      share_of_pay_pct: paySen ? percent(plan.totals.savings_sen, paySen) : null,
      usual_left_after_fixed_and_savings_sen: plan.totals.left_sen,
      short_of_goal_each_month_sen: goal === null ? null : Math.max(goal - plan.totals.savings_sen, 0),
    },
    outgoings: usual,
    /** Take-home less bills, savings and purchases: the figure to lead with. */
    spending_money: current.spending ?? null,
    /** When the month was last pulled from Belanja and up to which day. Null if never. While `month_ended` is false the figures are so far. */
    belanja_sync: current.belanja_sync ?? null,
    everyday: {
      room_each_month_sen: plan.totals.left_sen,
      /** Everyday spending as planned on Planning, and what that leaves. Zero and unchanged without lines. */
      planned_sen: plan.totals.everyday_sen,
      left_in_plan_sen: plan.totals.balance_sen,
      logged_this_month_sen: sum(Object.values(current.variable_by_category_sen)),
    },
    this_month: {
      cards,
      card_statements_sen: current.totals.card_sen,
      card_share_of_income_pct: current.shares?.cards_pct ?? null,
      charged_to_cards_for_later_sen: current.totals.on_card_sen,
    },
    accounts: { total_sen: sum(list.filter((a) => a.unit === 'RM').map((a) => toSen(a.balance))), list },
    months: [...closed, current].map((m) => ({
      month: m.month,
      preview: m.status === 'draft',
      income_sen: m.totals.income_sen,
      spend_sen: m.totals.spend_sen,
      savings_sen: m.totals.savings_sen,
      left_sen: m.totals.left_over_sen,
      saved_pct: m.shares?.saved_pct ?? null,
    })),
  }
}

export type AdviceFacts = ReturnType<typeof adviceFacts>
