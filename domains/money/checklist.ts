/**
 * This month's totals for the checklist: what comes in, what has to go out and how much of it is
 * paid. Everything with an amount counts, ticked or not. No balance is worked out here. Pure.
 */
import { savingKey, isAuto, isUtility } from './assemble.ts'
import { savedStatus } from './compute.ts'
import type { DraftMonth, MonthLog, Setup } from './schemas.ts'

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** A total, and the part of it that is ticked. */
export interface Part {
  total_sen: number
  paid_sen: number
}

export interface Checklist {
  income_sen: number | null
  /** Bills paid from the bank, and card statements: the money that leaves this month. */
  out: Part
  bank_bills: Part
  cards: Part & {
    /** Cards with no statement amount yet. */
    waiting: number
  }
  /** Every bill of the month, however it is paid. Card ones are also inside a later statement. */
  all_bills: {
    total_sen: number
    bank_sen: number
    card_sen: number
    /** Of `card_sen`: what the cards charge by themselves, folded away on the screen. */
    auto_sen: number
    waiting: number
    /** The same total by what it is. The four add up to `total_sen`. */
    utilities_sen: number
    installments_sen: number
    cover_sen: number
    other_sen: number
  }
  /**
   * This month less last month. Null when there is no entry for last month, or either month still
   * waits for an amount, since a missing figure would look like a saving.
   */
  change: {
    out_sen: number | null
    cards_sen: number | null
    bank_bills_sen: number | null
    all_bills_sen: number | null
    utilities_sen: number | null
  }
  savings: Part & { pct: number | null; target_pct: number; status: 'met' | 'near' | 'far' | null }
  /** Things to tick: how many are done, and what the rest comes to. */
  to_do: { done: number; total: number; owed_sen: number; no_amount: number }
}

/** What a month comes to, and whether each figure is still missing an amount. */
function billsAndCards(month: DraftMonth, setup: Setup, log: MonthLog | null) {
  const owed = new Set(month.owed.map((o) => o.id))
  const part = (items: { id: string; sen: number }[]): Part => ({
    total_sen: sum(items.map((i) => i.sen)),
    paid_sen: sum(items.filter((i) => !owed.has(i.id)).map((i) => i.sen)),
  })
  const known = new Map(setup.commitments.map((c) => [c.id, c]))
  const onCard = (id: string) => Boolean(known.get(id)?.card_id)
  const counted = month.commitments.flatMap((c) => (c.paid_sen === null ? [] : [{ id: c.id, sen: c.paid_sen }]))
  // Due, not removed, and still without an amount.
  const waiting = month.commitments.filter((c) => c.status === 'unpaid' && !log?.skipped.includes(c.id))
  const statements = month.cards
    .filter((card) => log?.card_statements.some((s) => s.card_id === card.id))
    .map((card) => ({ id: card.id, sen: card.statement_sen }))

  const bankBills = part(counted.filter((c) => !onCard(c.id)))
  const cardBills = sum(counted.filter((c) => onCard(c.id)).map((c) => c.sen))
  const cards = part(statements)
  const of = (fits: (c: Setup['commitments'][number] | undefined) => boolean) =>
    sum(counted.filter((c) => fits(known.get(c.id))).map((c) => c.sen))
  const utility = (id: string) => known.has(id) && isUtility(known.get(id)!)
  const installments = of((c) => c?.kind === 'installment')
  const cover = of((c) => c?.kind === 'insurance' || c?.kind === 'subscription')
  const utilities = of((c) => c !== undefined && isUtility(c))
  const total = bankBills.total_sen + cardBills
  return {
    counted,
    statements,
    bankBills,
    cards,
    cardsWaiting: setup.cards.length - statements.length,
    bankWaiting: waiting.filter((c) => !onCard(c.id)).length,
    utilitiesWaiting: waiting.filter((c) => utility(c.id)).length,
    allBills: {
      total_sen: total,
      bank_sen: bankBills.total_sen,
      card_sen: cardBills,
      auto_sen: of((c) => c !== undefined && isAuto(c)),
      waiting: waiting.length,
      utilities_sen: utilities,
      installments_sen: installments,
      cover_sen: cover,
      other_sen: total - utilities - installments - cover,
    },
  }
}

type Totals = ReturnType<typeof billsAndCards>

function changeFrom(now: Totals, before: Totals | null): Checklist['change'] {
  const less = (complete: (t: Totals) => boolean, of: (t: Totals) => number) =>
    before && complete(now) && complete(before) ? of(now) - of(before) : null
  const bank = (t: Totals) => t.bankWaiting === 0
  const cards = (t: Totals) => t.cardsWaiting === 0
  return {
    out_sen: less((t) => bank(t) && cards(t), (t) => t.bankBills.total_sen + t.cards.total_sen),
    cards_sen: less(cards, (t) => t.cards.total_sen),
    bank_bills_sen: less(bank, (t) => t.bankBills.total_sen),
    all_bills_sen: less((t) => t.allBills.waiting === 0, (t) => t.allBills.total_sen),
    utilities_sen: less((t) => t.utilitiesWaiting === 0, (t) => t.allBills.utilities_sen),
  }
}

export function checklistOf({ month, setup, log, last }: {
  month: DraftMonth
  setup: Setup
  log: MonthLog | null
  /** Last month as entered, for comparing. Null if nothing was. */
  last: { month: DraftMonth; log: MonthLog } | null
}): Checklist {
  const now = billsAndCards(month, setup, log)
  const before = last && billsAndCards(last.month, setup, last.log)
  const { counted, statements, bankBills, cards } = now
  const owed = new Set(month.owed.map((o) => o.id))
  const known = new Map(setup.commitments.map((c) => [c.id, c]))

  // What was saved this month, matched to its tick by the same key the screen uses.
  const entries = log?.savings ?? setup.savings_plan
  const savings: Part = {
    total_sen: sum(month.savings.map((s) => s.amount_sen)),
    paid_sen: sum(month.savings.filter((s) => s.done).map((s) => s.amount_sen)),
  }
  const income = month.totals.income_sen
  const target = setup.budget.savings
  const pct = income ? Math.round((savings.total_sen / income) * 100) : null

  const manual = counted.filter((c) => {
    const commitment = known.get(c.id)
    return !commitment || !isAuto(commitment)
  })
  const done = [...manual, ...statements, ...entries.map((s) => ({ id: savingKey(s) }))].filter((i) => !owed.has(i.id)).length

  return {
    income_sen: income,
    out: { total_sen: bankBills.total_sen + cards.total_sen, paid_sen: bankBills.paid_sen + cards.paid_sen },
    bank_bills: bankBills,
    cards: { ...cards, waiting: now.cardsWaiting },
    all_bills: now.allBills,
    change: changeFrom(now, before),
    savings: { ...savings, pct, target_pct: target, status: pct === null ? null : savedStatus(pct, target) },
    to_do: {
      done,
      total: done + month.owed.length,
      owed_sen: sum(month.owed.map((o) => o.amount_sen ?? 0)),
      no_amount: month.owed.filter((o) => o.amount_sen === null).length,
    },
  }
}
