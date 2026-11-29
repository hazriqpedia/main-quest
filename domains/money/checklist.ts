/**
 * This month's totals for the checklist: what comes in, what has to go out and how much of it is
 * paid. Everything with an amount counts, ticked or not. No balance is worked out here. Pure.
 */
import { savingKey, isAuto } from './assemble.ts'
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
    /** All statements typed last month. Null if none were. */
    last_month_sen: number | null
  }
  /** Charged to cards this month: it arrives with the next statement. */
  on_card_sen: number
  savings: Part & { pct: number | null; target_pct: number; status: 'met' | 'near' | 'far' | null }
  /** Things to tick: how many are done, and what the rest comes to. */
  to_do: { done: number; total: number; owed_sen: number; no_amount: number }
}

export function checklistOf({ month, setup, log, last }: {
  month: DraftMonth
  setup: Setup
  log: MonthLog | null
  /** Last month's entry, for comparing the cards. */
  last: MonthLog | null
}): Checklist {
  const owed = new Set(month.owed.map((o) => o.id))
  const part = (items: { id: string; sen: number }[]): Part => ({
    total_sen: sum(items.map((i) => i.sen)),
    paid_sen: sum(items.filter((i) => !owed.has(i.id)).map((i) => i.sen)),
  })
  const known = new Map(setup.commitments.map((c) => [c.id, c]))
  const counted = month.commitments.flatMap((c) => (c.paid_sen === null ? [] : [{ id: c.id, sen: c.paid_sen }]))

  const bankBills = part(counted.filter((c) => !known.get(c.id)?.card_id))
  const statements = month.cards
    .filter((card) => log?.card_statements.some((s) => s.card_id === card.id))
    .map((card) => ({ id: card.id, sen: card.statement_sen }))
  const cards = part(statements)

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
    cards: {
      ...cards,
      waiting: setup.cards.length - statements.length,
      last_month_sen: last?.card_statements.length ? sum(last.card_statements.map((s) => Math.round(s.amount_rm * 100))) : null,
    },
    on_card_sen: month.totals.on_card_sen,
    savings: { ...savings, pct, target_pct: target, status: pct === null ? null : savedStatus(pct, target) },
    to_do: {
      done,
      total: done + month.owed.length,
      owed_sen: sum(month.owed.map((o) => o.amount_sen ?? 0)),
      no_amount: month.owed.filter((o) => o.amount_sen === null).length,
    },
  }
}
