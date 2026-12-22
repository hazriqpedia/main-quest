import { describe, expect, it } from 'vitest'
import { markBills } from './bill-match.ts'
import type { Categorized } from './categorize.ts'

// All invented.
const bills = [
  { id: 'van', name: 'Van loan (Demo Bank)', paid_sen: 47711 },
  { id: 'flat', name: 'Upkeep (Contoh Court)', paid_sen: 7319 },
  { id: 'power', name: 'Electricity', paid_sen: null },
]
const row = (amountSen: number, merchant: string, more: Partial<Categorized> = {}): Categorized => ({
  date: '2031-04-02', merchant, rawCategory: 'transport', category: 'transport', unmatched: false, amountSen, ...more,
})
const linked = (...rows: Categorized[]) => markBills(rows, bills).map((r) => r.commitmentId)

describe('bills logged as purchases too', () => {
  it('knows a bill by its subcategory when there is no note', () => {
    expect(linked(row(47711, '(no note)', { subcategory: 'Van Loan' }))).toEqual(['van'])
  })

  it('knows a bill by either part of its name in the note', () => {
    expect(linked(row(7319, 'Contoh Court'))).toEqual(['flat'])
    expect(linked(row(7319, 'Upkeep April'))).toEqual(['flat'])
  })

  it('leaves a row alone when only the amount or only the name agrees', () => {
    expect(linked(row(47711, 'Kedai Contoh'), row(47711, '(no note)'), row(6000, 'Contoh Court'))).toEqual([undefined, undefined, undefined])
  })

  it('takes one row for each bill, so a second payment still counts', () => {
    expect(linked(row(7319, 'Contoh Court'), row(7319, 'Contoh Court'))).toEqual(['flat', undefined])
  })

  it('lets a merchant rule decide first', () => {
    expect(linked(row(7319, 'Contoh Court'), row(7319, 'Somewhere', { commitmentId: 'flat' }))).toEqual([undefined, 'flat'])
  })

  it('never matches a refund, or a bill nothing is counted for', () => {
    expect(linked(row(-7319, 'Contoh Court'), row(8203, 'Electricity'))).toEqual([undefined, undefined])
  })
})
