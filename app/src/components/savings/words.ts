/** Names and number formats used across the Savings screen. */
import { addMonths } from '../../../../core/month.ts'
import type { GoldKind, Holds, Purpose, SavingsView } from '../../../shared.ts'
import { shortMonth } from '../../form.ts'
import { quantity, rm } from '../../format.ts'

export const PURPOSE: Record<Purpose, string> = {
  emergency: 'Emergency',
  hajj: 'Hajj',
  growing: 'Growing',
  retirement: 'Retirement',
  other: 'Other',
}
export const HOLDS_LABEL: Record<Holds, string> = {
  cash: 'Cash and e-wallets',
  savings_fund: 'Savings funds',
  retirement_fund: 'Retirement funds',
  epf: 'EPF (KWSP)',
  invest_fund: 'Investment funds',
  crypto: 'Crypto',
  gold: 'Gold',
  other: 'Not tagged',
}
export const KIND: Record<GoldKind, string> = { gap: 'GAP', physical: 'Physical', card: 'Wealth Card' }
export const VERDICT: Record<SavingsView['accounts'][number]['verdict'], string> = {
  keep: 'Keep going',
  add: 'Add more',
  hold: 'Hold',
  look: 'Look again',
}

/** Balances come in hundredths of the account's unit. */
export const held = (value: number, unit: 'RM' | 'g') => (unit === 'RM' ? rm(value) : quantity(value / 100, 'g'))

const compact = new Intl.NumberFormat('en-MY', { notation: 'compact', maximumFractionDigits: 1 })
export const shortRm = (sen: number) => compact.format(sen / 100)
export const shortGrams = (value: number) => compact.format(value / 100)

/** "+RM 10.00" or "no change". */
export const moved = (value: number, unit: 'RM' | 'g' = 'RM') =>
  value === 0 ? 'no change' : `${value > 0 ? '+' : '−'}${held(Math.abs(value), unit)}`

/**
 * The change, and honestly over how long: "in a year" only when the earlier figure is about a
 * year old, otherwise the month it really comes from.
 */
export function changed(value: number, from: string | null, today: string, unit: 'RM' | 'g' = 'RM') {
  const aboutAYearAgo = addMonths(today.slice(0, 7), -14)
  return `${moved(value, unit)} ${!from || from >= aboutAYearAgo ? 'in a year' : `since ${shortMonth(from)}`}`
}
