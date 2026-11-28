/** Pure math: parsed inputs in, month numbers out. No file or clock access. */
import { addMonths, lastDay, monthIndex } from '../../core/month.ts'
import type { Goal } from '../../core/schemas.ts'
import type { Categorized } from './categorize.ts'
import type { ClosedMonth, DraftMonth, Flag, Snapshot } from './schemas.ts'

export const THRESHOLDS = {
  /** "other" above this share of variable spend gets a warning. */
  otherShare: 0.15,
  /** A category is flagged when it beats its average by both of these. */
  categoryRise: 0.25,
  categoryRiseSen: 5000,
  /** Last transaction this many days before month end suggests an early export. */
  exportGapDays: 5,
  trendMonths: 3,
  topMerchants: 5,
  eventHorizonMonths: 3,
}

export const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const average = (values: number[]) =>
  values.length === 0 ? null : Math.round(sum(values) / values.length)
const rmText = (sen: number) => `RM ${(sen / 100).toFixed(2)}`

function groupByMerchant(transactions: Categorized[]) {
  const groups = new Map<string, { merchant: string; total_sen: number; count: number }>()
  for (const { merchant, amountSen } of transactions) {
    const key = merchant.toLowerCase()
    const group = groups.get(key) ?? { merchant, total_sen: 0, count: 0 }
    group.total_sen += amountSen
    group.count += 1
    groups.set(key, group)
  }
  return [...groups.values()].sort(
    (a, b) => b.total_sen - a.total_sen || a.merchant.localeCompare(b.merchant),
  )
}

function categoryTotals(transactions: Categorized[]) {
  const totals: Record<string, number> = {}
  for (const { category, amountSen } of transactions) {
    totals[category] = (totals[category] ?? 0) + amountSen
  }
  return totals
}

function commitmentStatus(month: string, snapshot: Snapshot): DraftMonth['commitments'] {
  const { commitments } = snapshot.profile
  const paid = new Map<string, number | undefined>()
  for (const entry of snapshot.log.paid) {
    if (!commitments.some((c) => c.id === entry.commitment_id)) {
      throw new Error(`Notion log marks unknown commitment "${entry.commitment_id}" as paid.`)
    }
    if (paid.has(entry.commitment_id)) {
      throw new Error(`Notion log lists commitment "${entry.commitment_id}" as paid twice.`)
    }
    paid.set(entry.commitment_id, entry.amount_rm)
  }

  const calendarMonth = (monthIndex(month) % 12) + 1
  return commitments.map((c) => {
    const isPaid = paid.has(c.id)
    const due = c.kind !== 'annual' || c.due_month === calendarMonth
    return {
      id: c.id,
      name: c.name,
      kind: c.kind,
      status: isPaid ? 'paid' : due ? 'unpaid' : 'not_due',
      expected_sen: toSen(c.amount_rm),
      paid_sen: isPaid ? toSen(paid.get(c.id) ?? c.amount_rm) : null,
    }
  })
}

function goalProgress(month: string, goal: Goal): DraftMonth['goals'][number] {
  const isMoney = goal.unit.toUpperCase() === 'RM'
  const convert = (value: number) => (isMoney ? toSen(value) : value)
  const target = convert(goal.target)
  const current = convert(goal.current)
  const remaining = Math.max(target - current, 0)
  const contribution =
    goal.monthly_contribution === undefined ? null : convert(goal.monthly_contribution)

  // Months after the one being reviewed, up to and including the deadline month.
  const monthsLeft = goal.deadline
    ? Math.max(monthIndex(goal.deadline.slice(0, 7)) - monthIndex(month), 0)
    : null
  const required =
    monthsLeft === null
      ? null
      : remaining === 0
        ? 0
        : Math.ceil(remaining / Math.max(monthsLeft, 1))

  return {
    id: goal.id,
    name: goal.name,
    domain: goal.domain,
    unit: isMoney ? 'sen' : goal.unit,
    target,
    current,
    // Rounded down, so progress is never overstated.
    percent: Math.min(Math.floor((current / target) * 100), 100),
    deadline: goal.deadline ?? null,
    months_left: monthsLeft,
    required_per_month: required,
    monthly_contribution: contribution,
    on_track:
      remaining === 0
        ? true
        : required === null || contribution === null
          ? null
          : monthsLeft !== 0 && contribution >= required,
  }
}

function upcomingEvents(month: string, snapshot: Snapshot): DraftMonth['upcoming_events'] {
  const horizon = Array.from({ length: THRESHOLDS.eventHorizonMonths }, (_, i) =>
    addMonths(month, i + 1),
  )
  const planned = snapshot.events
    .filter((event) => horizon.includes(event.date.slice(0, 7)))
    .map((event) => ({
      id: event.id,
      name: event.name,
      month: event.date.slice(0, 7),
      cost: event.estimated_cost_rm === undefined ? null : toSen(event.estimated_cost_rm),
      saved: toSen(event.saved_rm ?? 0),
    }))
  const renewals = snapshot.profile.commitments
    .filter((c) => c.kind === 'annual')
    .flatMap((c) =>
      horizon
        .filter((m) => (monthIndex(m) % 12) + 1 === c.due_month)
        .map((m) => ({ id: c.id, name: c.name, month: m, cost: toSen(c.amount_rm), saved: 0 })),
    )

  return [...planned, ...renewals]
    .sort((a, b) => a.month.localeCompare(b.month) || a.name.localeCompare(b.name))
    .map(({ id, name, month: eventMonth, cost, saved }) => ({
      id,
      name,
      month: eventMonth,
      estimated_cost_sen: cost,
      set_aside_per_month_sen:
        cost === null
          ? null
          : Math.ceil(Math.max(cost - saved, 0) / (monthIndex(eventMonth) - monthIndex(month))),
    }))
}

/** Averages over whichever of the previous months are closed. */
function trend(month: string, history: ClosedMonth[]): DraftMonth['trend'] {
  const wanted = Array.from({ length: THRESHOLDS.trendMonths }, (_, i) =>
    addMonths(month, -(i + 1)),
  )
  const used = history
    .filter((past) => wanted.includes(past.month))
    .sort((a, b) => a.month.localeCompare(b.month))
  const categories = new Set(used.flatMap((past) => Object.keys(past.variable_by_category_sen)))

  return {
    months_used: used.map((past) => past.month),
    average_spend_sen: average(used.map((past) => past.totals.spend_sen)),
    average_variable_sen: average(used.map((past) => past.totals.variable_sen)),
    average_by_category_sen: Object.fromEntries(
      [...categories]
        .sort()
        .map((c) => [c, average(used.map((past) => past.variable_by_category_sen[c] ?? 0))!]),
    ),
  }
}

export interface ComputeInput {
  month: string
  /** Every parsed row, including any outside the month. */
  transactions: Categorized[]
  snapshot: Snapshot
  history: ClosedMonth[]
}

export type MonthNumbers = Pick<
  DraftMonth,
  | 'totals'
  | 'variable_by_category_sen'
  | 'top_merchants'
  | 'unmatched_merchants'
  | 'excluded_as_commitment'
  | 'income'
  | 'savings'
  | 'commitments'
  | 'goals'
  | 'trend'
  | 'upcoming_events'
  | 'flags'
>

export function computeMonth({ month, transactions, snapshot, history }: ComputeInput): MonthNumbers {
  const inMonth = transactions.filter((t) => t.date.startsWith(`${month}-`))
  const counted = inMonth.filter((t) => !t.commitmentId)
  const excluded = inMonth.filter((t) => t.commitmentId)

  const commitments = commitmentStatus(month, snapshot)
  const savings = snapshot.log.savings.map((s) => ({ name: s.name, amount_sen: toSen(s.amount_rm) }))

  const fixed = sum(commitments.map((c) => c.paid_sen ?? 0))
  const variable = sum(counted.map((t) => t.amountSen))
  const saved = sum(savings.map((s) => s.amount_sen))
  const received = snapshot.log.income
    .map((entry) => {
      if (!entry.date.startsWith(`${month}-`)) {
        throw new Error(`Income dated ${entry.date} does not belong to ${month}.`)
      }
      return {
        date: entry.date,
        amount_sen: toSen(entry.amount_rm),
        gross_sen: entry.gross_rm === undefined ? null : toSen(entry.gross_rm),
        note: entry.note ?? null,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const income = received.length === 0 ? null : sum(received.map((entry) => entry.amount_sen))
  const leftOver = income === null ? null : income - fixed - variable - saved

  const byCategory = categoryTotals(counted)
  const unmatched = groupByMerchant(counted.filter((t) => t.unmatched))
  const past = trend(month, history)

  const flags: Flag[] = []
  const warn = (code: string, message: string) => flags.push({ code, severity: 'warn', message })
  const info = (code: string, message: string) => flags.push({ code, severity: 'info', message })

  const outside = transactions.length - inMonth.length
  if (outside > 0) info('rows_outside_month', `${outside} CSV row(s) outside ${month} were ignored.`)

  const latest = inMonth.map((t) => t.date).sort().at(-1)
  if (!latest) {
    warn('no_transactions', `The CSV has no transactions dated in ${month}.`)
  } else if (lastDay(month) - Number(latest.slice(8)) >= THRESHOLDS.exportGapDays) {
    warn('export_may_be_incomplete', `Latest transaction is ${latest}. Was the export taken early?`)
  }

  if (unmatched.length > 0) {
    info('unmatched_merchants', `${unmatched.length} merchant(s) have no category rule.`)
  }
  const other = byCategory.other ?? 0
  if (variable > 0 && other / variable > THRESHOLDS.otherShare) {
    warn('other_share_high', `"other" is ${Math.round((other / variable) * 100)}% of variable spend.`)
  }

  for (const [category, total] of Object.entries(byCategory)) {
    const usual = past.average_by_category_sen[category]
    if (usual === undefined) continue
    const rise = total - usual
    if (rise > THRESHOLDS.categoryRiseSen && rise > usual * THRESHOLDS.categoryRise) {
      warn('category_up', `${category} is ${rmText(rise)} above its recent average of ${rmText(usual)}.`)
    }
  }

  for (const c of commitments.filter((c) => c.status === 'unpaid')) {
    warn('commitment_unpaid', `${c.name} (${rmText(c.expected_sen)}) is not marked paid.`)
  }

  for (const id of new Set(excluded.map((t) => t.commitmentId!))) {
    const commitment = commitments.find((c) => c.id === id)
    const total = rmText(sum(excluded.filter((t) => t.commitmentId === id).map((t) => t.amountSen)))
    if (commitment?.status === 'paid') {
      info('excluded_as_commitment', `${total} left out of variable spend: counted under ${commitment.name}.`)
    } else {
      warn(
        'excluded_but_not_counted',
        `${total} was excluded for commitment "${id}", which is not marked paid in Notion. It is missing from the totals.`,
      )
    }
  }

  if (income === null) {
    info('no_income', `No income dated in ${month}, so left-over is unknown.`)
  } else {
    if (leftOver! < 0) warn('overspent', `Spending plus savings exceed income by ${rmText(-leftOver!)}.`)

    const last = history.find((m) => m.month === addMonths(month, -1))
    const before = last?.totals.income_sen
    if (last && before != null && before !== income) {
      const message = `Income is ${rmText(Math.abs(income - before))} ${income > before ? 'higher' : 'lower'} than in ${last.month} (${rmText(before)}).`
      if (income > before) info('income_changed', message)
      else warn('income_changed', message)
    }
  }

  return {
    totals: {
      income_sen: income,
      fixed_sen: fixed,
      variable_sen: variable,
      spend_sen: fixed + variable,
      savings_sen: saved,
      left_over_sen: leftOver,
      transaction_count: counted.length,
    },
    variable_by_category_sen: Object.fromEntries(
      Object.entries(byCategory).sort(([, a], [, b]) => b - a),
    ),
    top_merchants: groupByMerchant(counted).slice(0, THRESHOLDS.topMerchants),
    unmatched_merchants: unmatched,
    excluded_as_commitment: groupByMerchant(excluded),
    income: received,
    savings,
    commitments,
    goals: snapshot.goals.map((goal) => goalProgress(month, goal)),
    trend: past,
    upcoming_events: upcomingEvents(month, snapshot),
    flags,
  }
}
