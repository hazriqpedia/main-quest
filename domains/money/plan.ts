/** A usual month as planned: what comes in, where it goes, and what looks off. Pure. */
import { addMonths, monthIndex } from '../../core/month.ts'
import { isCurrent, isOnce, isUpcoming, isUtility, neverPaid, payFor, paymentsIn } from './assemble.ts'
import type { Category } from './categories.ts'
import { COMMUTE_ID, WEEKS_A_MONTH, commuteSen, everydayOf } from './everyday.ts'
import { COMMITMENT_KINDS, type Commitment, type Everyday, type Setup, type SHARES } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** How far ahead the plan looks for yearly bills and last installments. */
const AHEAD_MONTHS = 6
/** A card planned this far under its last statement is worth a look. */
const UNDER_BY_SEN = 5000
const MAX_CHECKS = 3
/** A need or want this many points of take-home over its target is worth a look. */
const OVER_TARGET_POINTS = 5
/** The commute table runs from one office day a week to this many. */
const MOST_DAYS = 5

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

export type Share = (typeof SHARES)[number]

/** What a payment is when the user has not said: only subscriptions are wants. */
const KIND_SHARE: Record<(typeof COMMITMENT_KINDS)[number], Share> = {
  bill: 'need',
  installment: 'need',
  subscription: 'want',
  insurance: 'need',
}
/** Everyday categories that are needs when the user has not said; the rest are wants. */
const NEED_CATEGORIES = new Set<Category>(['groceries', 'transport', 'bills', 'health', 'family', 'pets', 'education'])

export const shareOfPayment = (c: Commitment): Share => c.share ?? KIND_SHARE[c.kind]
export const shareOfEveryday = (e: Everyday): Share => e.share ?? (NEED_CATEGORIES.has(e.category) ? 'need' : 'want')

function commuteOf(setup: Setup): Plan['commute'] {
  const commute = setup.commute
  if (!commute || commute.options.length === 0) return null
  const options = commute.options.map((o) => ({
    id: o.id,
    name: o.name,
    monthly_sen: commuteSen(o, commute.days_per_week),
    by_days: Array.from({ length: MOST_DAYS }, (_, i) => commuteSen(o, i + 1)),
  }))
  const cheapest = options.reduce((best, o) => (o.monthly_sen < best.monthly_sen ? o : best))
  return {
    days_per_week: commute.days_per_week,
    days_per_month: Math.round(commute.days_per_week * WEEKS_A_MONTH * 10) / 10,
    chosen: options.some((o) => o.id === commute.chosen) ? commute.chosen! : null,
    cheapest: cheapest.id,
    cheapest_by_days: Array.from({ length: MOST_DAYS }, (_, i) => options.reduce((best, o) => (o.by_days[i]! < best.by_days[i]! ? o : best)).id),
    options: options.map((o) => ({ ...o, more_than_cheapest_sen: o.monthly_sen - cheapest.monthly_sen })),
  }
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
      /** `upcoming`: owed, but the first payment is in a later month, so it is in no total yet. */
      status: 'current' | 'upcoming' | 'paused' | 'finished'
      /** Yearly or occasional payments spread over twelve months. */
      monthly_sen: number
      /** The same at the usual amount; differs only when another was typed for this month. */
      usual_sen: number
      /** What it comes to in a year at this amount. */
      yearly_sen: number
      /** Installments with an end month: payments left, from this month or from the first payment if that is later. */
      left: { months: number; sen: number } | null
      /** What someone else usually gives back for it, spread like `monthly_sen`. Zero when it is all yours. */
      back_sen: number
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
  /** Payments whose amount typed for this month is not the usual one. This month's figures use the typed one. */
  differs: { id: string; name: string; sen: number; usual_sen: number }[]
  totals: {
    pay_sen: number | null
    commitments_sen: number
    /** Bills, subscriptions and insurance: commitments without the loans. */
    payments_sen: number
    /** Installments and buy now pay later, as they are paid each month: the figure the Loans screen leads with. */
    loans_sen: number
    /** Paid this month and not after: a purchase on one bill, or the last payment of a plan paid off early. */
    loans_once_sen: number
    /** What goes out: commitments and everyday spending. Savings are kept, so they are not in it. */
    spending_sen: number
    savings_sen: number
    /** What others usually give back for payments made for them. Already in `left_sen` and `balance_sen`. */
    back_sen: number
    /** Take-home less payments and savings, plus what others give back. */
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
   * they fall due, finished installments gone, new ones from their first payment. `due` names what
   * lands only then: yearly payments, and purchases paid in one go.
   */
  forecast: {
    month: string
    left_sen: number | null
    due: string[]
    /** Every payment that lands in this month and not in every month, at its full amount. */
    lands: { name: string; sen: number }[]
    finished: string[]
    freed_sen: number
  }[]
  /**
   * After this month, to the December of the last month in `forecast`: the months the plan does not
   * cover, even with what the months before them leave. Null without pay or everyday spending.
   */
  short: { through: string; months: { month: string; short_sen: number }[]; total_sen: number } | null
  /** Yearly bills and last installments coming up, by month. */
  ahead: {
    month: string
    yearly: { names: string[]; sen: number } | null
    ends: { names: string[]; sen: number } | null
  }[]
  /** Ways to the office priced at the usual office days, and the one counted. Null when none are listed. */
  commute: {
    days_per_week: number
    /** Office days in an average month, one decimal. */
    days_per_month: number
    chosen: string | null
    cheapest: string
    /** The cheapest way at 1, 2 … 5 office days a week. */
    cheapest_by_days: string[]
    options: {
      id: string
      name: string
      monthly_sen: number
      more_than_cheapest_sen: number
      /** What it would cost a month at 1, 2 … 5 office days a week. */
      by_days: number[]
    }[]
  } | null
  /**
   * The plan as needs, wants and savings beside the budget split. Null without pay.
   * Only the plan is split this way: real spending is not, because a card statement cannot be split.
   */
  split: {
    parts: { share: Share | 'savings'; sen: number; pct: number; target_pct: number }[]
    /** Take-home not given a job; below zero when the plan is over. */
    left_sen: number
    /** Every planned line but savings, largest first. `set` is true when the user chose its share. */
    lines: { key: string; label: string; sen: number; share: Share; set: boolean }[]
  } | null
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
      ends: group(live.filter((c) => c.kind === 'installment' && c.ends === at && !isOnce(c))),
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

/**
 * How much of each month nothing covers: a yearly bill is no trouble when the months before it leave
 * enough, so what is left is carried forward, starting from nothing.
 */
export function uncovered(months: { month: string; left_sen: number }[]): { month: string; short_sen: number; kept_sen: number }[] {
  let kept = 0
  return months.map(({ month, left_sen }) => {
    kept += left_sen
    const short_sen = Math.max(-kept, 0)
    kept = Math.max(kept, 0)
    /** `kept_sen`: what this month and those before it still leave afterwards. */
    return { month, short_sen, kept_sen: kept }
  })
}

function shortOf(setup: Setup, month: string): Plan['short'] {
  if (!setup.everyday.length) return null
  const through = `${addMonths(month, AHEAD_MONTHS - 1).slice(0, 4)}-12`
  const coming = forecastTo(setup, month, through).slice(1)
  const known = coming.flatMap((m) => (m.left_sen === null ? [] : [{ month: m.month, left_sen: m.left_sen }]))
  if (known.length < coming.length) return null
  const months = uncovered(known)
    .filter((m) => m.short_sen > 0)
    .map(({ month, short_sen }) => ({ month, short_sen }))
  return { through, months, total_sen: sum(months.map((m) => m.short_sen)) }
}

/** The same forecast, as far as a chosen month: a goal needs the plan to its own December. */
export const forecastTo = (setup: Setup, month: string, through: string, typed: Typed = {}): Plan['forecast'] =>
  forecastOf(setup, month, Math.max(monthIndex(through) - monthIndex(month) + 1, 0), typed)

function forecastOf(setup: Setup, month: string, count = AHEAD_MONTHS, typed: Typed = {}): Plan['forecast'] {
  const everyMonth = sum(setup.savings_plan.map((s) => toSen(s.amount_rm)))
  return Array.from({ length: count }, (_, i) => {
    const at = addMonths(month, i)
    const due = setup.commitments.filter((c) => isCurrent(c, at) && (!c.due_months || c.due_months.includes(Number(at.slice(5)))))
    const finished = setup.commitments.filter((c) => c.active && c.ends === addMonths(at, -1) && !isOnce(c) && !neverPaid(c))
    const pay = payFor(setup.pay, at)
    const everyday = sum(everydayOf(setup, at).map((e) => toSen(e.amount_rm)))
    return {
      month: at,
      left_sen: pay ? toSen(pay.net_rm) - sum(due.map((c) => { const amount = toSen(i === 0 ? typedFor(c, typed) : c.amount_rm); return amount - Math.min(toSen(c.for_someone?.back_rm ?? 0), amount) })) - everyMonth - everyday : null,
      due: due.filter((c) => isOnce(c) || (c.due_months && c.due_months.length <= 2)).map((c) => c.name),
      lands: due.filter((c) => isOnce(c) || (c.due_months && c.due_months.length < 12)).map((c) => ({ name: c.name, sen: toSen(c.amount_rm) })),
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
  // Saving more is no advice for a plan that some months cannot carry, or whose months are not known.
  const short = plan.budget && plan.short && !plan.short.months.length ? plan.budget.savings_sen - savings_sen : 0
  if (short > 0) add('savings', `Savings are ${rm(short)} short of your ${setup.budget.savings}% target.`)
  const pay = plan.totals.pay_sen
  for (const part of plan.split?.parts ?? []) {
    if (part.share === 'savings' || !pay) continue
    if ((part.sen / pay) * 100 - part.target_pct > OVER_TARGET_POINTS) {
      add(`${part.share}s_over`, `${part.share === 'need' ? 'Needs' : 'Wants'} are ${part.pct}% of take-home, above your ${part.target_pct}%.`)
    }
  }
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

function splitOf(
  setup: Setup,
  live: Commitment[],
  everyday: Everyday[],
  commitments: Plan['commitments'],
  savingsSen: number,
  leftSen: number,
  paySen: number,
): Plan['split'] {
  const lines = [
    // Only your part: what someone else gives back is not yours to split.
    ...live.map((c) => ({ key: `payment:${c.id}`, label: c.name, sen: commitments[c.id]!.monthly_sen - commitments[c.id]!.back_sen, share: shareOfPayment(c), set: c.share !== undefined })),
    ...everyday.map((e) =>
      e.id === COMMUTE_ID
        ? { key: COMMUTE_ID, label: e.name, sen: toSen(e.amount_rm), share: 'need' as const, set: false }
        : { key: `everyday:${e.id}`, label: e.name, sen: toSen(e.amount_rm), share: shareOfEveryday(e), set: e.share !== undefined },
    ),
  ]
    .filter((line) => line.sen > 0)
    .sort((a, b) => b.sen - a.sen)
  const pct = (sen: number) => Math.round((sen / paySen) * 100)
  const part = (share: Share | 'savings', sen: number, target_pct: number) => ({ share, sen, pct: pct(sen), target_pct })
  return {
    parts: [
      part('need', sum(lines.filter((l) => l.share === 'need').map((l) => l.sen)), setup.budget.needs),
      part('want', sum(lines.filter((l) => l.share === 'want').map((l) => l.sen)), setup.budget.wants),
      part('savings', savingsSen, setup.budget.savings),
    ],
    left_sen: leftSen,
    lines,
  }
}

/** Where take-home goes in four parts that make the whole, and the share of each. Null without pay. */
export function payParts({ totals }: Pick<Plan, 'totals'>): Record<'commitments' | 'everyday' | 'savings' | 'left', { sen: number; pct: number }> | null {
  const { pay_sen, commitments_sen, back_sen, everyday_sen, savings_sen, balance_sen } = totals
  if (pay_sen === null || balance_sen === null) return null
  const part = (sen: number) => ({ sen, pct: Math.round((sen * 100) / Math.max(pay_sen, 1)) })
  return { commitments: part(commitments_sen - back_sen), everyday: part(everyday_sen), savings: part(savings_sen), left: part(Math.max(balance_sen, 0)) }
}

/** Amounts typed on This month, by payment, in RM. */
export type Typed = Record<string, number>

/**
 * What a line takes in a month someone typed an amount for. A variable bill differs by nature and a
 * yearly one is spread, so neither moves.
 */
const typedFor = (c: Commitment, typed: Typed) => (!c.variable && !c.due_months ? (typed[c.id] ?? c.amount_rm) : c.amount_rm)

export function planFor(setup: Setup, month: string, lastStatements: LastStatement[] = [], typed: Typed = {}): Plan {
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
    const now = toSen(typedFor(c, typed))
    const upcoming = isUpcoming(c, month)
    // Paid off early: nothing is left, even in the month whose instalment was still paid.
    const months = c.ends && !finished ? (c.settled ? 0 : paymentsIn(c, upcoming ? c.started! : month, c.ends)) : null
    const spread = (sen: number) => Math.round((sen * (c.due_months?.length ?? 12)) / 12)
    commitments[c.id] = {
      status: finished || c.settled ? 'finished' : !c.active ? 'paused' : upcoming ? 'upcoming' : 'current',
      monthly_sen: spread(now),
      usual_sen: spread(amount),
      yearly_sen: amount * (c.due_months?.length ?? 12),
      left: months === null ? null : { months, sen: amount * months },
      back_sen: spread(Math.min(toSen(c.for_someone?.back_rm ?? 0), now)),
    }
  }

  const live = setup.commitments.filter((c) => isCurrent(c, month))
  const lines = everydayOf(setup, month)
  const monthly = (list: Commitment[]) => sum(list.map((c) => commitments[c.id]!.monthly_sen))
  const everyday = (list: Setup['everyday']) => sum(list.map((e) => toSen(e.amount_rm)))
  const groups = Object.fromEntries(
    COMMITMENT_KINDS.map((kind) => [kind, monthly(live.filter((c) => c.kind === kind))]),
  ) as Plan['groups']

  const cards = Object.fromEntries(
    setup.cards.map((card) => {
      const on = live.filter((c) => c.card_id === card.id)
      const onCard = lines.filter((e) => e.card_id === card.id)
      return [
        card.id,
        {
          count: on.length,
          monthly_sen: monthly(on),
          everyday_count: onCard.length,
          everyday_sen: everyday(onCard),
          estimate_sen: monthly(on) + everyday(onCard),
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
  const everydaySen = everyday(lines)
  const backSen = sum(live.map((c) => commitments[c.id]!.back_sen))
  const loansOnceSen = monthly(live.filter((c) => c.kind === 'installment' && (isOnce(c) || c.settled)))
  const loansSen = groups.installment - loansOnceSen
  const leftSen = paySen === null ? null : paySen - commitmentsSen - savingsSen + backSen
  const balanceSen = leftSen === null ? null : leftSen - everydaySen

  // Everyday bills sit with the payments called bills.
  const totals = new Map<string, number>()
  const count = (label: string, sen: number) => totals.set(label, (totals.get(label) ?? 0) + sen)
  for (const kind of COMMITMENT_KINDS) count(KIND_GROUP[kind], kind === 'installment' ? loansSen : groups[kind])
  count('Loan payments, this month only', loansOnceSen)
  for (const e of lines) count(`${e.category[0]!.toUpperCase()}${e.category.slice(1)}`, toSen(e.amount_rm))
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
    { key: 'cash', label: 'Bank or cash spending', sen: everyday(lines.filter((e) => !e.card_id)) },
    { key: 'savings', label: 'Savings', sen: savingsSen },
  ].filter((row) => row.sen > 0)

  const plan: Omit<Plan, 'checks'> = {
    month,
    pay,
    commitments,
    groups,
    cards,
    differs: live.flatMap((c) => {
      const { monthly_sen, usual_sen } = commitments[c.id]!
      return monthly_sen === usual_sen ? [] : [{ id: c.id, name: c.name, sen: monthly_sen, usual_sen }]
    }),
    bank: {
      payments_sen: monthly(live.filter((c) => !c.card_id)),
      everyday_sen: everyday(lines.filter((e) => !e.card_id)),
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
      loans_sen: loansSen,
      loans_once_sen: loansOnceSen,
      spending_sen: commitmentsSen + everydaySen,
      savings_sen: savingsSen,
      back_sen: backSen,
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
    short: shortOf(setup, month),
    ahead: aheadOf(setup.commitments, month),
    commute: commuteOf(setup),
    split: paySen === null ? null : splitOf(setup, live, lines, commitments, savingsSen, balanceSen!, paySen),
  }
  return { ...plan, checks: checksOf(setup, plan) }
}
