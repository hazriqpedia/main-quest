/**
 * Finds the bills that were logged as a purchase too. A bill is already counted from Planning and
 * This month, so its row in the export must not count again as shopping. Pure.
 *
 * A row is a bill only when both agree: the row's note or subcategory names it, and the amount is
 * exactly what is counted for it this month. A subscription may be a little off, since prices move
 * with the exchange rate. The amount alone proves nothing, so such a row stays a purchase. Each bill
 * takes one row at most, the closest in price: a second one may be a real second payment.
 */
import type { Categorized } from './categorize.ts'

export interface CountedBill {
  id: string
  name: string
  kind: string
  /** What is counted for it this month. Null when nothing is. */
  paid_sen: number | null
}

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
const within = (some: string[], all: string[]) => some.length > 0 && some.every((word) => all.includes(word))

/** The same name but for its spaces: card statements run names together. */
const sameName = (some: string[], other: string[]) => some.length > 0 && some.join('') === other.join('')

/**
 * "Car loan" names "Car loan (Demo Bank)", and so does "Demo Bank Dec": either part of the name is enough.
 * "Demo Films" names "DEMOFILMS".
 */
export function names(text: string, bill: string): boolean {
  const said = wordsOf(text)
  return [bill, ...bill.split(/[()]/)].some((part) => sameName(said, wordsOf(part))) || within(said, wordsOf(bill)) || bill.split(/[()]/).some((part) => within(wordsOf(part), said))
}

/** Prices drift a little: with the exchange rate, and from what Planning says today. */
const NEAR = 0.05
const isNear = (amount: number, expected: number) => Math.abs(amount - expected) <= expected * NEAR

/** The rows of one month, with those that repeat a bill marked. A link made by a merchant rule comes first. */
export function markBills(rows: Categorized[], bills: CountedBill[]): Categorized[] {
  const linked = new Map<Categorized, string>()
  const taken = new Set(rows.flatMap((row) => (row.commitmentId ? [row.commitmentId] : [])))
  const pairs = rows
    .filter((row) => !row.commitmentId && row.amountSen > 0)
    .flatMap((row) =>
      bills.flatMap(({ id, name, kind, paid_sen }) => {
        if (paid_sen === null || ![row.merchant, row.subcategory ?? ''].some((text) => names(text, name))) return []
        const fits = paid_sen === row.amountSen || (kind === 'subscription' && isNear(row.amountSen, paid_sen))
        return fits ? [{ row, id, gap: Math.abs(row.amountSen - paid_sen) }] : []
      }),
    )
    .sort((a, b) => a.gap - b.gap)
  for (const { row, id } of pairs) {
    if (linked.has(row) || taken.has(id)) continue
    linked.set(row, id)
    taken.add(id)
  }
  return rows.map((row) => (linked.has(row) ? { ...row, commitmentId: linked.get(row)!, unmatched: false } : row))
}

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
        (b.variable || isNear(row.amountSen, b.amount_sen)) &&
        [row.merchant, row.subcategory ?? ''].some((text) => names(text, b.name)),
    )
    if (!bill) return row
    taken.add(bill.id)
    return { ...row, commitmentId: bill.id, unmatched: false }
  })
}
