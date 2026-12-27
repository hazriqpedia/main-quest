/**
 * Finds the bills that were logged as a purchase too. A bill is already counted from Planning and
 * This month, so its row in the export must not count again as shopping. Pure.
 *
 * A row is a bill only when both agree: the amount is exactly what is counted for the bill this
 * month, and the row's note or subcategory names it. The same amount alone proves nothing, so such a
 * row stays a purchase. Each bill takes one row at most: a second one may be a real second payment.
 */
import type { Categorized } from './categorize.ts'

export interface CountedBill {
  id: string
  name: string
  /** What is counted for it this month. Null when nothing is. */
  paid_sen: number | null
}

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
const within = (some: string[], all: string[]) => some.length > 0 && some.every((word) => all.includes(word))

/** "Car loan" names "Car loan (Demo Bank)", and so does "Demo Bank Dec": either part of the name is enough. */
export function names(text: string, bill: string): boolean {
  const said = wordsOf(text)
  return within(said, wordsOf(bill)) || bill.split(/[()]/).some((part) => within(wordsOf(part), said))
}

/** The rows of one month, with those that repeat a bill marked. A link made by a merchant rule comes first. */
export function markBills(rows: Categorized[], bills: CountedBill[]): Categorized[] {
  const taken = new Set(rows.flatMap((row) => (row.commitmentId ? [row.commitmentId] : [])))
  return rows.map((row) => {
    if (row.commitmentId || row.amountSen <= 0) return row
    const bill = bills.find(
      (b) => !taken.has(b.id) && b.paid_sen === row.amountSen && [row.merchant, row.subcategory ?? ''].some((text) => names(text, b.name)),
    )
    if (!bill) return row
    taken.add(bill.id)
    return { ...row, commitmentId: bill.id, unmatched: false }
  })
}

/** Past prices drift a little from what Planning says today. */
const NEAR = 0.05

/**
 * The same, for a month that was never entered here, so what was paid is not known: only what Planning
 * says now. A row is a bill when it names one and is close to its amount, or the bill varies.
 */
export function markUnlogged(rows: Categorized[], bills: { id: string; name: string; amount_sen: number; variable: boolean }[]): Categorized[] {
  const taken = new Set(rows.flatMap((row) => (row.commitmentId ? [row.commitmentId] : [])))
  return rows.map((row) => {
    if (row.commitmentId || row.amountSen <= 0) return row
    const bill = bills.find(
      (b) =>
        !taken.has(b.id) &&
        (b.variable || Math.abs(row.amountSen - b.amount_sen) <= b.amount_sen * NEAR) &&
        [row.merchant, row.subcategory ?? ''].some((text) => names(text, b.name)),
    )
    if (!bill) return row
    taken.add(bill.id)
    return { ...row, commitmentId: bill.id, unmatched: false }
  })
}
