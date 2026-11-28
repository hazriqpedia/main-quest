import { describe, expect, it } from 'vitest'
import { categorize, findRule } from './categorize.ts'
import { parseAmount, parseBelanja, parseDate } from './parse.ts'

describe('parseAmount', () => {
  it('converts to integer sen', () => {
    expect(parseAmount('RM 1,234.50')).toBe(123450)
    expect(parseAmount('0.1')).toBe(10)
    expect(parseAmount('19.99')).toBe(1999)
    expect(parseAmount('-12.00')).toBe(-1200)
    expect(parseAmount('7')).toBe(700)
  })

  it('rejects what it cannot read', () => {
    for (const bad of ['', 'abc', '1.234', '12-']) expect(() => parseAmount(bad)).toThrow()
  })
})

describe('parseDate', () => {
  it('reads ISO and day-first dates', () => {
    expect(parseDate('2026-10-05')).toBe('2026-10-05')
    expect(parseDate('2026-10-05 23:59')).toBe('2026-10-05')
    expect(parseDate('5/10/2026')).toBe('2026-10-05')
  })

  it('rejects impossible dates', () => {
    expect(() => parseDate('31/09/2026')).toThrow('impossible')
    expect(() => parseDate('Oct 5')).toThrow('unreadable')
  })
})

describe('parseBelanja', () => {
  it('handles a BOM, quoted commas and a blank merchant', () => {
    const csv = '﻿Date,Merchant,Category,Amount\n2026-10-01,"Kedai, Contoh",Food,"1,000.00"\n2026-10-02,,Food,5\n'
    expect(parseBelanja(csv)).toEqual([
      { date: '2026-10-01', merchant: 'Kedai, Contoh', rawCategory: 'Food', amountSen: 100000 },
      { date: '2026-10-02', merchant: '(no merchant)', rawCategory: 'Food', amountSen: 500 },
    ])
  })

  it('names missing columns', () => {
    expect(() => parseBelanja('Date,Shop,Amount\n')).toThrow('Merchant')
  })

  it('stops on a bad row instead of skipping it', () => {
    expect(() => parseBelanja('Date,Merchant,Amount\n2026-10-01,A,oops\n')).toThrow('row 1')
  })
})

describe('categorize', () => {
  const row = { date: '2026-10-01', merchant: 'Sample  Burger KLCC', rawCategory: 'Others', amountSen: 100 }

  it('prefers the longest matching rule', () => {
    const rules = [
      { match: 'sample', category: 'shopping' as const },
      { match: 'sample burger', category: 'food' as const },
    ]
    expect(findRule(row.merchant, rules)?.category).toBe('food')
  })

  it('marks "other" without a rule as unmatched', () => {
    expect(categorize(row, [])).toMatchObject({ category: 'other', unmatched: true })
  })

  it('treats an explicit "other" rule as matched', () => {
    expect(categorize(row, [{ match: 'burger', category: 'other' }]).unmatched).toBe(false)
  })

  it('uses the export category when there is no rule', () => {
    expect(categorize({ ...row, rawCategory: 'Food & Drink' }, []).category).toBe('food')
  })
})
