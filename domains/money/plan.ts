/** A usual month as planned: what comes in, where it goes, and what looks off. Pure. */
import { addMonths, monthIndex } from '../../core/month.ts'
import { isCurrent, isUtility, payFor } from './assemble.ts'
import { COMMITMENT_KINDS, type Commitment, type Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** How far ahead the plan looks for yearly bills and last installments. */
const AHEAD_MONTHS = 6
/** A card planned this far under its last statement is worth a look. */
const UNDER_BY_SEN = 5000
const MAX_CHECKS = 3

const money = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rm = (sen: number) => `RM ${money.format(Math.abs(sen) / 100)}`
const monthName = (month: string) =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** What a card last charged: from the bank's statement once read, otherwise what was typed. */
export interface LastStatement {
  card_id: string
  /** The month it was paid. */
  month: string
  sen: number
  from: 'statement' | 'typed'
}

const KIND_GROUP: Record<(typeof COMMITMENT_KINDS)[number], string> = {
  bill: 'Bills',
  installment: 'Installments',
  subscription: 'Subscriptions',
  insurance: 'Insurance',
}

export interface Plan {
  month: string
  pay: {
    from: string
    net_sen: number
    gross_sen: number | null
    /** Change in take-home from the previous pay, rounded to one decimal. */
    change_pct: number | null
    status: 'current' | 'past' | 'upcoming'
  }[]
  commitments: Record<
    string,
    {
      status: 'current' | 'paused' | 'finished'
      /** Yearly or occasional payments spread over twelve months. */
      monthly_sen: number
      /** Installments with an end month: payments left including this month. */
      left: { months: number; sen: number } | null
    }
  >
  groups: Record<(typeof COMMITMENT_KINDS)[number], number>
  cards: Record<
    string,
    {
      /** Current payments charged to it, and their monthly equivalent. */
      count: number
      monthly_sen: number
      everyday_count: number
      everyday_sen: number
      /** What a usual statement should come to: payments plus everyday spending. */
      estimate_sen: number
      last: LastStatement | null
      /** What it already carries, by what it is: the lines of its bill besides everyday ones. */
      parts: { label: string; sen: number; names: string[] }[]
    }
  >
  /** Paid from the bank or in cash. Savings are counted apart. */
  bank: { payments_sen: number; everyday_sen: number }
  totals: {
    pay_sen: number | null
    commitments_sen: number
    /** Bills, subscriptions and insurance: commitments without the loans. */
    payments_sen: number
    /** Installments and buy now pay later. */
    loans_sen: number
    /** What goes out: commitments and everyday spending. Savings are kept, so they are not in it. */
    spending_sen: number
    savings_sen: number
    /** Take-home less payments and savings. */
    left_sen: number | null
    everyday_sen: number
    /** What is left in the plan once everyday spending is taken off too. */
    balance_sen: number | null
  }
  /** Savings planned against the savings share of the budget split. Null without pay. */
  savings_target: { target_sen: number; short_sen: number } | null
  /**
   * When the plan is over take-home: how much, and how much of everyday spending would clear it.
   * `cut_pct` is null when everyday spending alone could not cover it. Null when not over.
   */
  over: { short_sen: number; cut_pct: number | null } | null
  /** The budget split in money, from this month's take-home pay. */
  budget: { needs_sen: number; wants_sen: number; savings_sen: number } | null
  /** Where take-home goes, largest first, then what is left. */
  spread: { key: string; label: string; sen: number; pct: number | null }[]
  /** The month on one sheet: each card's usual bill, each bank payment, everyday cash and savings. */
  sheet: { key: string; label: string; sen: number }[]
  /**
   * This month and the five after, if nothing else changes: yearly payments in full in the month
   * they fall due, finished installments gone.
   */
  forecast: { month: string; left_sen: number | null; due: string[]; finished: string[]; freed_sen: number }[]
  /** Yearly bills and last installments coming up, by month. */
  ahead: {
    month: string
    yearly: { names: string[]; sen: number } | null
    ends: { names: string[]; sen: number } | null
  }[]
  /** Things about this plan worth a second look, most important first. */
  checks: { code: string; message: string }[]
}

function aheadOf(commitments: Commitment[], month: string): Plan['ahead'] {
  const group = (found: Commitment[]) =>
    found.length ? { names: found.map((c) => c.name), sen: sum(found.map((c) => toSen(c.amount_rm))) } : null
  const live = commitments.filter((c) => c.active)

  return Array.from({ length: AHEAD_MONTHS + 1 }, (_, i) => addMonths(month, i))
    .map((at, i) => ({
      month: at,
      // This month's yearly bills are already on This month.
      yearly: group(
        i === 0
          ? []
          : live.filter((c) => c.due_months && c.due_months.length <= 2 && c.due_months.includes(Number(at.slice(5))) && !(c.ends && c.ends < at)),
      ),
      ends: group(live.filter((c) => c.kind === 'installment' && c.ends === at)),
    }))
    .filter((m) => m.yearly || m.ends)
}

const CARD_PARTS: [string, (c: Commitment) => boolean][] = [
  ['Installments', (c) => c.kind === 'installment'],
  ['Utilities', isUtility],
  ['Other bills', (c) => c.kind === 'bill' && !isUtility(c)],
  ['Insurance', (c) => c.kind === 'insurance'],
  ['Subscriptions', (c) => c.kind === 'subscription'],
]

function forecastOf(setup: Setup, month: string): Plan['forecast'] {
  const everyMonth = sum(setup.savings_plan.map((s) => toSen(s.amount_rm))) + sum(setup.everyday.map((e) => toSen(e.amount_rm)))
  return Array.from({ length: AHEAD_MONTHS }, (_, i) => {
    const at = addMonths(month, i)
    const due = setup.commitments.filter((c) => isCurrent(c, at) && (!c.due_months || c.due_months.includes(Number(at.slice(5)))))
    const finished = setup.commitments.filter((c) => c.active && c.ends === addMonths(at, -1))
    const pay = payFor(setup.pay, at)
    return {
      month: at,
      left_sen: pay ? toSen(pay.net_rm) - sum(due.map((c) => toSen(c.amount_rm))) - everyMonth : null,
      due: due.filter((c) => c.due_months && c.due_months.length <= 2).map((c) => c.name),
      finished: finished.map((c) => c.name),
      freed_sen: sum(finished.map((c) => toSen(c.amount_rm))),
    }
  })
}

function checksOf(setup: Setup, plan: Omit<Plan, 'checks'>): Plan['checks'] {
  const checks: Plan['checks'] = []
  const add = (code: string, message: string) => checks.push({ code, message })
  const { balance_sen, savings_sen } = plan.totals

  if (balance_sen !== null && balance_sen < 0) add('over', `This plan is ${rm(balance_sen)} more than your take-home pay.`)
  const nothingEveryday = setup.everyday.length === 0
  if (nothingEveryday) {
    add('no_everyday', 'No everyday spending yet. Add food, groceries and fuel, or what is left looks bigger than it is.')
  }
  for (const card of setup.cards) {
    const { last, estimate_sen } = plan.cards[card.id]!
    if (last && last.sen - estimate_sen >= UNDER_BY_SEN) {
      const said = last.from === 'statement' ? 'the last statement charged' : 'you last paid'
      add(`under_${card.id}`, `${card.name} is planned at ${rm(estimate_sen)}, but ${said} ${rm(last.sen)}.`)
    }
  }
  const short = plan.budget ? plan.budget.savings_sen - savings_sen : 0
  if (short > 0) add('savings', `Savings are ${rm(short)} short of your ${setup.budget.savings}% target.`)
  if (!nothingEveryday) {
    const bare = setup.cards.filter((c) => plan.cards[c.id]!.count > 0 && plan.cards[c.id]!.everyday_count === 0)
    if (bare.length) add('card_without_everyday', `No everyday spending planned on ${listed(bare.map((c) => c.name))}. Is that right?`)
  }
  const ending = plan.ahead.find((m) => m.ends)
  if (ending) {
    add('ends', `${listed(ending.ends!.names)}: last payment ${monthName(ending.month)}, freeing ${rm(ending.ends!.sen)} a month. Decide where it goes.`)
  }
  return checks.slice(0, MAX_CHECKS)
}

export function planFor(setup: Setup, month: string, lastStatements: LastStatement[] = []): Plan {
  const current = payFor(setup.pay, month)
  const pay = [...setup.pay]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((p, i, all) => {
      const before = all[i - 1]
      return {
        from: p.from,
        net_sen: toSen(p.net_rm),
        gross_sen: p.gross_rm === undefined ? null : toSen(p.gross_rm),
        change_pct: before ? Math.round(((p.net_rm - before.net_rm) / before.net_rm) * 1000) / 10 : null,
        status: (p === current ? 'current' : p.from > month ? 'upcoming' : 'past') as Plan['pay'][number]['status'],
      }
    })
    .reverse()

  const commitments: Plan['commitments'] = {}
  for (const c of setup.commitments) {
    const finished = Boolean(c.ends && c.ends < month)
    const amount = toSen(c.amount_rm)
    const months = c.ends && !finished ? monthIndex(c.ends) - monthIndex(month) + 1 : null
    commitments[c.id] = {
      status: finished ? 'finished' : c.active ? 'current' : 'paused',
      monthly_sen: Math.round((amount * (c.due_months?.length ?? 12)) / 12),
      left: months === null ? null : { months, sen: amount * months },
    }
  }

  const live = setup.commitments.filter((c) => isCurrent(c, month))
  const monthly = (list: Commitment[]) => sum(list.map((c) => commitments[c.id]!.monthly_sen))
  const everyday = (list: Setup['everyday']) => sum(list.map((e) => toSen(e.amount_rm)))
  const groups = Object.fromEntries(
    COMMITMENT_KINDS.map((kind) => [kind, monthly(live.filter((c) => c.kind === kind))]),
  ) as Plan['groups']

  const cards = Object.fromEntries(
    setup.cards.map((card) => {
      const on = live.filter((c) => c.card_id === card.id)
      const lines = setup.everyday.filter((e) => e.card_id === card.id)
      return [
        card.id,
        {
          count: on.length,
          monthly_sen: monthly(on),
          everyday_count: lines.length,
          everyday_sen: everyday(lines),
          estimate_sen: monthly(on) + everyday(lines),
          last: lastStatements.find((s) => s.card_id === card.id) ?? null,
          parts: CARD_PARTS.flatMap(([label, fits]) => {
            const found = on.filter(fits)
            return found.length ? [{ label, sen: monthly(found), names: found.map((c) => c.name) }] : []
          }),
        },
      ]
    }),
  )

  const paySen = current ? toSen(current.net_rm) : null
  const commitmentsSen = sum(Object.values(groups))
  const savingsSen = sum(setup.savings_plan.map((s) => toSen(s.amount_rm)))
  const everydaySen = everyday(setup.everyday)
  const leftSen = paySen === null ? null : paySen - commitmentsSen - savingsSen
  const balanceSen = leftSen === null ? null : leftSen - everydaySen

  // Everyday bills sit with the payments called bills.
  const totals = new Map<string, number>()
  const count = (label: string, sen: number) => totals.set(label, (totals.get(label) ?? 0) + sen)
  for (const kind of COMMITMENT_KINDS) count(KIND_GROUP[kind], groups[kind])
  for (const e of setup.everyday) count(`${e.category[0]!.toUpperCase()}${e.category.slice(1)}`, toSen(e.amount_rm))
  count('Savings', savingsSen)
  const share = (sen: number) => (paySen ? Math.round((sen / paySen) * 100) : null)
  const spread = [...totals]
    .filter(([, sen]) => sen > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([label, sen]) => ({ key: label.toLowerCase(), label, sen, pct: share(sen) }))
  if (balanceSen !== null && balanceSen > 0) spread.push({ key: 'left', label: 'Left', sen: balanceSen, pct: share(balanceSen) })

  const fromBank = live.filter((c) => !c.card_id)
  const sheet = [
    ...setup.cards.map((card) => ({ key: `card-${card.id}`, label: card.name, sen: cards[card.id]!.estimate_sen })),
    ...fromBank.filter((c) => !c.due_months).map((c) => ({ key: c.id, label: c.name, sen: commitments[c.id]!.monthly_sen })),
    { key: 'yearly', label: 'Yearly ones, spread', sen: monthly(fromBank.filter((c) => c.due_months)) },
    { key: 'cash', label: 'Bank or cash spending', sen: everyday(setup.everyday.filter((e) => !e.card_id)) },
    { key: 'savings', label: 'Savings', sen: savingsSen },
  ].filter((row) => row.sen > 0)

  const plan: Omit<Plan, 'checks'> = {
    month,
    pay,
    commitments,
    groups,
    cards,
    bank: {
      payments_sen: monthly(live.filter((c) => !c.card_id)),
      everyday_sen: everyday(setup.everyday.filter((e) => !e.card_id)),
    },
    budget:
      paySen === null
        ? null
        : {
            needs_sen: Math.round((paySen * setup.budget.needs) / 100),
            wants_sen: Math.round((paySen * setup.budget.wants) / 100),
            savings_sen: Math.round((paySen * setup.budget.savings) / 100),
          },
    totals: {
      pay_sen: paySen,
      commitments_sen: commitmentsSen,
      payments_sen: commitmentsSen - groups.installment,
      loans_sen: groups.installment,
      spending_sen: commitmentsSen + everydaySen,
      savings_sen: savingsSen,
      left_sen: leftSen,
      everyday_sen: everydaySen,
      balance_sen: balanceSen,
    },
    savings_target:
      paySen === null ? null : { target_sen: Math.round((paySen * setup.budget.savings) / 100), short_sen: Math.max(Math.round((paySen * setup.budget.savings) / 100) - savingsSen, 0) },
    over:
      balanceSen === null || balanceSen >= 0
        ? null
        : { short_sen: -balanceSen, cut_pct: everydaySen >= -balanceSen ? Math.ceil((-balanceSen / everydaySen) * 100) : null },
    spread,
    sheet,
    forecast: forecastOf(setup, month),
    ahead: aheadOf(setup.commitments, month),
  }
  return { ...plan, checks: checksOf(setup, plan) }
}
