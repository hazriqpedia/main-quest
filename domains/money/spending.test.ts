import { describe, expect, it } from 'vitest'
import { spendingLeft } from './spending.ts'

// All invented.
const input = {
  income_sen: 500000,
  commitments: [
    { id: 'rent', status: 'paid' as const, paid_sen: 120000, expected_sen: 120000 },
    { id: 'power', status: 'unpaid' as const, paid_sen: null, expected_sen: 11000 },
    { id: 'gym', status: 'unpaid' as const, paid_sen: null, expected_sen: 9000 },
    { id: 'tax', status: 'not_due' as const, paid_sen: null, expected_sen: 5000 },
  ],
  pending: ['power'],
  savings: [{ amount_sen: 50000 }, { amount_sen: 20000 }],
  purchases: [{ date: '2031-04-02', amountSen: 30000 }, { date: '2031-04-09', amountSen: 4550 }],
}

describe('spending money left', () => {
  it('is take-home less bills, savings and what you have bought', () => {
    expect(spendingLeft(input)).toEqual({
      income_sen: 500000,
      bills_sen: 131000,
      estimated_bills: 1,
      savings_sen: 70000,
      spent_sen: 34550,
      left_sen: 264450,
      recorded_to: '2031-04-09',
    })
  })

  it('counts a bill still waiting for its amount at the usual figure, and a removed one not at all', () => {
    // power is pending (counted), gym was removed for the month (not pending, not paid).
    expect(spendingLeft(input)!.bills_sen).toBe(131000)
  })

  it('says nothing is counted yet without an export, and nothing at all without income', () => {
    expect(spendingLeft({ ...input, purchases: null })).toMatchObject({ spent_sen: null, left_sen: 299000, recorded_to: null })
    expect(spendingLeft({ ...input, income_sen: null })).toBeNull()
  })
})
