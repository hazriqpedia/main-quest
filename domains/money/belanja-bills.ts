/**
 * Which of the payments on This month Belanja says are paid, or partly. Only a hint beside the tick:
 * nothing is ticked, saved or counted from it. Pure, and used by the screen.
 */
import { names } from './bill-match.ts'
import type { BelanjaBill } from './schemas.ts'

export interface Payment {
  id: string
  name: string
  /** What the screen counts for it: the amount entered, else the usual one. */
  amount_sen: number
}

export interface BillHints {
  /** By payment id. */
  paid: Map<string, BelanjaBill>
  /** Paid or part paid in Belanja, with no single payment here that it names. */
  unmatched: BelanjaBill[]
}

/**
 * A bill belongs to the one payment its name fits. Where two fit, only one whose amount is exactly what
 * was paid is taken; otherwise it is left unmatched. Each payment takes one bill.
 */
export function billHints(bills: BelanjaBill[], payments: Payment[]): BillHints {
  const paid = new Map<string, BelanjaBill>()
  const unmatched: BelanjaBill[] = []
  for (const bill of bills) {
    if (bill.paid_sen === 0) continue
    let fits = payments.filter((p) => !paid.has(p.id) && names(bill.name, p.name))
    if (fits.length > 1) fits = fits.filter((p) => p.amount_sen === bill.paid_sen + bill.left_sen)
    if (fits.length === 1) paid.set(fits[0]!.id, bill)
    else unmatched.push(bill)
  }
  return { paid, unmatched }
}
