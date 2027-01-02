/** Pure math: parsed inputs in, month numbers out. No file or clock access. */
import { addMonths, lastDay, monthIndex } from '../../core/month.ts'
import { spendingLeft } from './spending.ts'
import type { Goal } from '../../core/schemas.ts'
import { cardDueDate, dayIn, savingKey } from './assemble.ts'
import { markBills } from './bill-match.ts'
import type { Categorized } from './categorize.ts'
import { allowedRm, type Guess } from './event-guesses.ts'
import { categoryUsual, type MonthSpend } from './usual.ts'
import type { ClosedMonth, DraftMonth, Flag, Snapshot } from './schemas.ts'

export const THRESHOLDS = {
  /** "other" above this share of variable spend gets a warning. */
  otherShare: 0.15,
  /** A rise from the month before smaller than this is not named. */
  categoryRiseSen: 5000,
  /** Last transaction this many days before month end suggests an early export. */
  exportGapDays: 5,
  trendMonths: 3,
  /** Saving within this many points under the target counts as near it. */
  nearTargetPoints: 3,
  topMerchants: 5,
  eventHorizonMonths: 3,
}

export const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const average = (values: number[]) =>
  values.length === 0 ? null : Math.round(sum(values) / values.length)
const amountText = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rmText = (sen: number) => `RM ${amountText.format(sen / 100)}`
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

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
  const { commitments } = snapshot
  const paid = new Map<string, number | undefined>()
  for (const entry of snapshot.paid) {
    if (!commitments.some((c) => c.id === entry.commitment_id)) {
      throw new Error(
        `"${entry.commitment_id}" is marked paid but is not in Setup. Open This month and save again.`,
      )
    }
    if (paid.has(entry.commitment_id)) {
      throw new Error(`The log lists commitment "${entry.commitment_id}" as paid twice.`)
    }
    paid.set(entry.commitment_id, entry.amount_rm)
  }

  const calendarMonth = (monthIndex(month) % 12) + 1
  return commitments.map((c) => {
    const isPaid = paid.has(c.id)
    const due = !c.due_months || c.due_months.includes(calendarMonth)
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

/** The saved share against its target. Judged on the rounded figure, so the colour never disagrees with it. */
export const savedStatus = (pct: number, target: number): 'met' | 'near' | 'far' =>
  pct >= target ? 'met' : pct >= target - THRESHOLDS.nearTargetPoints ? 'near' : 'far'

export function goalProgress(month: string, goal: Goal): DraftMonth['goals'][number] {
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
  const renewals = snapshot.commitments
    .filter((c) => c.due_months && c.active)
    .flatMap((c) =>
      horizon
        .filter((m) => c.due_months!.includes((monthIndex(m) % 12) + 1) && !(c.ends && c.ends < m))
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

/**
 * Expected cost of the events dated in the month. Not renewals: those are bills, never shop spending.
 * A yearly one may already have been moved on to next year by the time the month is closed.
 */
function eventsIn(month: string, snapshot: Snapshot, guesses: Guess[] | undefined): number {
  const nextYear = addMonths(month, 12)
  return sum(
    snapshot.events
      .filter((e) => e.date.startsWith(`${month}-`) || (e.yearly && e.date.startsWith(`${nextYear}-`)))
      .map((e) => toSen(allowedRm(month, e, guesses))),
  )
}

/** Averages over whichever of the previous months are closed. */
function trend(month: string, history: ClosedMonth[]): DraftMonth['trend'] {
  const wanted = Array.from({ length: THRESHOLDS.trendMonths }, (_, i) =>
    addMonths(month, -(i + 1)),
  )
  const used = history
    .filter((past) => wanted.includes(past.month))
    .sort((a, b) => a.month.localeCompare(b.month))
  // Categories come from Belanja, so months without an export would drag the averages down.
  const detailed = used.filter((past) => past.totals.transaction_count > 0)
  const categories = new Set(detailed.flatMap((past) => Object.keys(past.variable_by_category_sen)))

  return {
    months_used: used.map((past) => past.month),
    average_spend_sen: average(used.map((past) => past.totals.spend_sen)),
    average_by_category_sen: Object.fromEntries(
      [...categories]
        .sort()
        .map((c) => [c, average(detailed.map((past) => past.variable_by_category_sen[c] ?? 0))!]),
    ),
  }
}

export interface ComputeInput {
  month: string
  /** Every parsed row, including any outside the month. Null without a Belanja export. */
  transactions: Categorized[] | null
  snapshot: Snapshot
  history: ClosedMonth[]
  /** Purchases by kind of every earlier month with complete records, closed or not. */
  full?: MonthSpend[]
  /** When each dated cost was guessed, so a late guess is not allowed for. */
  guesses?: Guess[] | undefined
  /** By card: the due date printed on the month's statement, which beats the day in Setup. */
  printed_due?: Record<string, string>
}

export type MonthNumbers = Pick<
  DraftMonth,
  | 'spending'
  | 'totals'
  | 'variable_by_category_sen'
  | 'top_merchants'
  | 'unmatched_merchants'
  | 'excluded_as_commitment'
  | 'income'
  | 'savings'
  | 'owed'
  | 'cards'
  | 'commitments'
  | 'goals'
  | 'shares'
  | 'budget'
  | 'trend'
  | 'upcoming_events'
  | 'events_sen'
  | 'category_usual'
  | 'flags'
>

function cardTotals(snapshot: Snapshot): DraftMonth['cards'] {
  const seen = new Set<string>()
  return snapshot.card_statements.map((statement) => {
    const card = snapshot.cards.find((c) => c.id === statement.card_id)
    if (!card) throw new Error(`The log has a statement for unknown card "${statement.card_id}".`)
    if (seen.has(card.id)) throw new Error(`The log has two statements for card "${card.name}".`)
    seen.add(card.id)
    return { id: card.id, name: card.name, statement_sen: toSen(statement.amount_rm) }
  })
}

export function computeMonth({ month, transactions, snapshot, history, full, guesses, printed_due = {} }: ComputeInput): MonthNumbers {
  const rows = transactions ?? []
  const commitments = commitmentStatus(month, snapshot)
  const inMonth = markBills(rows.filter((t) => t.date.startsWith(`${month}-`)), commitments)
  const counted = inMonth.filter((t) => !t.commitmentId)
  const excluded = inMonth.filter((t) => t.commitmentId)

  // Money counts once it has moved: anything still to pay or transfer is left out.
  const pending = new Set(snapshot.owed.map((o) => o.id))
  const savings = snapshot.savings.map((s) => ({
    name: s.name,
    amount_sen: toSen(s.amount_rm),
    done: !pending.has(savingKey(s)),
  }))
  const cards = cardTotals(snapshot)

  // Money out is what is actually paid this month: bank payments and card statements. Anything
  // put on a card now arrives with a later statement, so it is not added again.
  const onCard = new Set(snapshot.commitments.filter((c) => c.card_id).map((c) => c.id))
  const paidFrom = (card: boolean, counts: (id: string) => boolean = () => true) =>
    sum(commitments.filter((x) => onCard.has(x.id) === card && counts(x.id)).map((x) => x.paid_sen ?? 0))
  const ticked = (id: string) => !pending.has(id)
  const bank = paidFrom(false, ticked)
  const statements = sum(cards.filter((x) => ticked(x.id)).map((x) => x.statement_sen))
  const logged = sum(counted.map((t) => t.amountSen))
  const saved = sum(savings.filter((s) => s.done).map((s) => s.amount_sen))
  const planned =
    paidFrom(false) + sum(cards.map((x) => x.statement_sen)) + sum(savings.map((s) => s.amount_sen))
  const received = snapshot.income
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
  const leftOver = income === null ? null : income - bank - statements - saved
  const leftAfter = income === null ? null : income - planned

  const spending = spendingLeft({
    income_sen: income,
    commitments,
    pending: snapshot.pending ?? [],
    savings,
    purchases: transactions ? counted : null,
  })

  const owed = snapshot.owed.map((o) => {
    const card = snapshot.cards.find((c) => c.id === o.id)
    const commitment = snapshot.commitments.find((c) => c.id === o.id)
    const day = commitment?.due_day
    const saving = snapshot.savings.find((s) => savingKey(s) === o.id)
    return {
      id: o.id,
      name: card ? `${card.name} statement` : saving ? `Transfer to ${saving.name}` : (commitment?.name ?? o.id),
      amount_sen: o.amount_rm === undefined ? null : toSen(o.amount_rm),
      due: card ? (printed_due[card.id] ?? cardDueDate(card, month)) : day === undefined ? null : dayIn(month, day),
    }
  })

  const byCategory = categoryTotals(counted)
  const unmatched = groupByMerchant(counted.filter((t) => t.unmatched))
  const past = trend(month, history)

  const flags: Flag[] = []
  const warn = (code: string, message: string) => flags.push({ code, severity: 'warn', message })
  const info = (code: string, message: string) => flags.push({ code, severity: 'info', message })

  const outside = rows.length - inMonth.length
  if (outside > 0) {
    info('rows_outside_month', `${count(outside, 'line', 'lines')} in the Belanja file from another month ${outside === 1 ? 'was' : 'were'} ignored.`)
  }

  const latest = inMonth.map((t) => t.date).sort().at(-1)
  if (transactions && !latest) {
    warn('no_transactions', `The Belanja file has no purchases from ${monthName(month)}.`)
  } else if (latest && lastDay(month) - Number(latest.slice(8)) >= THRESHOLDS.exportGapDays) {
    warn('export_may_be_incomplete', `The last purchase in the Belanja file is dated ${latest}. Export it again to include later days.`)
  }
  for (const card of snapshot.cards) {
    if (!cards.some((c) => c.id === card.id)) {
      warn('statement_missing', `No ${card.name} statement entered yet, so your bank balance looks better than it is.`)
    }
  }

  if (unmatched.length > 0) {
    info('unmatched_merchants', `${count(unmatched.length, 'shop has', 'shops have')} no category yet.`)
  }
  const other = byCategory.other ?? 0
  if (logged > 0 && other / logged > THRESHOLDS.otherShare) {
    warn('other_share_high', `${Math.round((other / logged) * 100)}% of your purchases are filed under “other”, so it is hard to see where they went.`)
  }

  const usual = full && categoryUsual(month, byCategory, full)
  for (const [category, total] of Object.entries(byCategory)) {
    const kind = usual?.categories[category]
    if (!kind?.above) continue
    warn('category_up', `${capital(category)} has been above your usual two months running: ${rmText(total)} this month (usually ${rmText(kind.usual_sen)}, going by ${usual!.months.length} months).`)
  }

  for (const c of commitments.filter((c) => c.status === 'unpaid')) {
    warn('commitment_unpaid', `${c.name} (usually ${rmText(c.expected_sen)}) is not counted: no amount entered, or removed for this month.`)
  }

  for (const id of new Set(excluded.map((t) => t.commitmentId!))) {
    const name = commitments.find((c) => c.id === id)?.name ?? id
    const total = rmText(sum(excluded.filter((t) => t.commitmentId === id).map((t) => t.amountSen)))
    info('excluded_as_commitment', `${total} in Belanja is your ${name} payment. It is already counted as a bill, so it is not counted again as a purchase.`)
  }

  const percent = (part: number) => Math.round((part / income!) * 100)
  const hasIncome = income !== null && income > 0
  const { needs, wants, savings: savingsTarget } = snapshot.budget
  // Judged on the rounded figure, so the colour never disagrees with the number shown.
  const shares = hasIncome
    ? {
        bills_pct: percent(bank),
        cards_pct: percent(statements),
        saved_pct: percent(saved),
        left_pct: percent(leftOver!),
        saved_target_pct: savingsTarget,
        saved_status: savedStatus(percent(saved), savingsTarget),
      }
    : null
  const budget = hasIncome
    ? ([
        ['spending', needs + wants, bank + statements],
        ['savings', savingsTarget, saved],
      ] as const).map(([bucket, target, actual]) => ({
        bucket,
        target_pct: target,
        actual_pct: percent(actual),
        target_sen: Math.round((income! * target) / 100),
        actual_sen: actual,
      }))
    : null
  if (shares && shares.saved_pct < savingsTarget) {
    info('savings_below_target', `You saved ${shares.saved_pct}% of your income. Your goal is ${savingsTarget}%.`)
  }

  if (owed.length > 0) {
    warn(
      'still_unpaid',
      `Not paid yet: ${owed
        .map((o) => `${o.name} ${o.amount_sen === null ? '(amount not entered)' : rmText(o.amount_sen)}`)
        .join(', ')}.`,
    )
  }
  if (snapshot.new_pay) info('pay_changed', 'Your pay changes this month.')

  if (income === null) {
    info('no_income', 'No income entered, so we cannot tell what is left.')
  } else {
    if (spending && spending.left_sen < 0) warn('spending_over', `You have used ${rmText(-spending.left_sen)} more than your spending money.`)
    if (leftAfter! < 0) warn('overspent', `In your bank, bills, the card statement and savings come to ${rmText(-leftAfter!)} more than you earned.`)

    const last = history.find((m) => m.month === addMonths(month, -1))
    const before = last?.totals.income_sen
    if (last && before != null && before !== income) {
      const message = `Your income is ${rmText(Math.abs(income - before))} ${income > before ? 'higher' : 'lower'} than in ${monthName(last.month)} (${rmText(before)}).`
      if (income > before) info('income_changed', message)
      else warn('income_changed', message)
    }
  }

  const events = eventsIn(month, snapshot, guesses)

  return {
    spending,
    ...(events > 0 ? { events_sen: events } : {}),
    ...(usual ? { category_usual: usual } : {}),
    totals: {
      income_sen: income,
      bank_sen: bank,
      card_sen: statements,
      on_card_sen: paidFrom(true),
      spend_sen: bank + statements,
      savings_sen: saved,
      left_over_sen: leftOver,
      left_after_sen: leftAfter,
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
    owed,
    cards,
    commitments,
    shares,
    budget,
    goals: snapshot.goals.map((goal) => goalProgress(month, goal)),
    trend: past,
    upcoming_events: upcomingEvents(month, snapshot),
    flags,
  }
}
