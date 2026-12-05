import { describe, expect, it } from 'vitest'
import { checkStatement, type StatementLines } from './statement.ts'

// All invented.
const line = (date: string, description: string, amount_rm: number, kind: StatementLines['lines'][number]['kind'] = 'purchase') => ({ date, description, amount_rm, kind })
const buy = (date: string, merchant: string, sen: number) => ({ date, merchant, rawCategory: 'food', amountSen: sen, method: 'card' })
const statement: StatementLines = {
  schema_version: 1,
  source_sha: 'x',
  previous_balance_rm: 100,
  total_due_rm: 563,
  lines: [
    line('2031-03-02', 'PAYMENT RECEIVED', -100, 'payment'),
    line('2031-03-03', 'CONTOH MART KUALA LUMPUR MY', 45.5),
    line('2031-03-05', 'SAMPLE STEAKHOUSE BANGSAR', 400),
    line('2031-03-09', 'DEMO STREAM SERVICE', 35),
    line('2031-03-11', 'UNKNOWN ONLINE SHOP', 72.5),
    line('2031-03-20', 'LATE CHARGE', 10, 'fee'),
  ],
}
const input = {
  statement,
  purchases: [
    buy('2031-03-03', 'Contoh Mart', 4550),
    buy('2031-03-05', 'Sample Steakhouse', 8000),
    buy('2031-03-07', 'Corner Kopi', 900),
    { ...buy('2031-03-08', 'Night Market', 2000), method: 'cash' },
  ],
  bills: [{ name: 'Streaming', amount_sen: 3500 }],
  entered_sen: 56000,
}

describe('checking a card statement against what you recorded', () => {
  const result = checkStatement(input)

  it('makes sure it was read correctly: last balance plus every line is the total', () => {
    expect(result.read_ok).toBe(true)
    expect(checkStatement({ ...input, statement: { ...statement, total_due_rm: 999 } }).read_ok).toBe(false)
  })

  it('matches purchases, and spots your part of a shared one', () => {
    expect(result.matched).toBe(1)
    expect(result.shared).toEqual([{ date: '2031-03-05', description: 'SAMPLE STEAKHOUSE BANGSAR', statement_sen: 40000, yours_sen: 8000, others_sen: 32000 }])
    expect(result.others_sen).toBe(32000)
  })

  it('knows the bills from Setup, and lists what was never recorded', () => {
    expect(result.bills).toEqual([{ date: '2031-03-09', description: 'DEMO STREAM SERVICE', amount_sen: 3500, name: 'Streaming' }])
    expect(result.not_recorded).toEqual([{ date: '2031-03-11', description: 'UNKNOWN ONLINE SHOP', amount_sen: 7250 }])
    expect(result.fees).toEqual([{ date: '2031-03-20', description: 'LATE CHARGE', amount_sen: 1000 }])
  })

  it('matches an instalment a sen or two off Setup, but not one that is far off', () => {
    const near = { ...statement, previous_balance_rm: 0, total_due_rm: 35.01, lines: [line('2031-03-09', 'DEMO STREAM SERVICE', 35.01)] }
    expect(checkStatement({ ...input, statement: near }).bills).toHaveLength(1)
    const far = { ...near, total_due_rm: 35.5, lines: [line('2031-03-09', 'DEMO STREAM SERVICE', 35.5)] }
    expect(checkStatement({ ...input, statement: far }).bills).toHaveLength(0)
  })

  it('lists card purchases you recorded that are not on it, leaving cash out', () => {
    expect(result.not_on_statement).toEqual([{ date: '2031-03-07', description: 'Corner Kopi', amount_sen: 900 }])
  })

  it('says when the amount entered differs from the statement', () => {
    expect(result.entered_differs_sen).toBe(-300)
    expect(checkStatement({ ...input, entered_sen: 56300 }).entered_differs_sen).toBeNull()
  })

  it('does not call lines from before your records unrecorded', () => {
    const late = checkStatement({ ...input, purchases: [buy('2031-03-10', 'Corner Kopi', 900)] })
    expect(late.records_from).toBe('2031-03-10')
    expect(late.not_recorded.map((l) => l.description)).toEqual(['UNKNOWN ONLINE SHOP'])
    expect(late.before_records).toBe(2)
  })
})
