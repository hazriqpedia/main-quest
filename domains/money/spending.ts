/**
 * Spending money left: take-home less this month's bills, savings and what has been bought.
 * Card statements are left out, since they are last month's purchases and bills already counted;
 * purchases come from the expense export, so a shared bill counts only your part. Pure.
 */
export interface Spending {
  income_sen: number
  /** Every bill of the month, on a card or not, paid or not. */
  bills_sen: number
  /** How many of those still wait for their amount and count at the usual one. */
  estimated_bills: number
  savings_sen: number
  /** Null when no export has been added. */
  spent_sen: number | null
  left_sen: number
  /** The date of the latest purchase counted. */
  recorded_to: string | null
}

export function spendingLeft({ income_sen, commitments, pending, savings, purchases }: {
  income_sen: number | null
  commitments: { id: string; status: 'paid' | 'unpaid' | 'not_due'; paid_sen: number | null; expected_sen: number }[]
  /** Bills due that have no amount yet (not ones removed for the month). */
  pending: string[]
  savings: { amount_sen: number }[]
  /** This month's purchases that are not bills. Null without an export. */
  purchases: { date: string; amountSen: number }[] | null
}): Spending | null {
  if (income_sen === null) return null
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const waiting = commitments.filter((c) => c.status === 'unpaid' && pending.includes(c.id))
  const bills = sum(commitments.map((c) => c.paid_sen ?? 0)) + sum(waiting.map((c) => c.expected_sen))
  const saved = sum(savings.map((s) => s.amount_sen))
  const spent = purchases && sum(purchases.map((p) => p.amountSen))
  return {
    income_sen,
    bills_sen: bills,
    estimated_bills: waiting.length,
    savings_sen: saved,
    spent_sen: spent,
    left_sen: income_sen - bills - saved - (spent ?? 0),
    recorded_to: purchases?.map((p) => p.date).sort().at(-1) ?? null,
  }
}
