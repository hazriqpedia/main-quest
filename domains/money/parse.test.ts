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

// The headers Belanja exports. Rows are invented.
const HEADER = 'Date,Time,Amount,Type,Category,Subcategory,Payment Method,Account,Platform,Notes,Campaign,Post links,Non-cash,To account'
const line = (date: string, amount: string, category: string, notes: string, type = 'expense') =>
  `${date},12:00,${amount},${type},${category},,card,Demo Bank,,${notes},,,,`
const belanja = (...lines: string[]) => [HEADER, ...lines].join('\n') + '\n'

describe('parseBelanja', () => {
  it('reads the shop from Notes, without the Apple Pay prefix', () => {
    const csv = '\uFEFF' + belanja(line('2026-10-01', '12.5', 'food', 'Apple Pay - Kedai Contoh'), line('2026-10-02', '5', 'groceries', '"Mart, Contoh"'))
    expect(parseBelanja(csv)).toEqual([
      { date: '2026-10-01', merchant: 'Kedai Contoh', rawCategory: 'food', amountSen: 1250, method: 'card', time: '12:00' },
      { date: '2026-10-02', merchant: 'Mart, Contoh', rawCategory: 'groceries', amountSen: 500, method: 'card', time: '12:00' },
    ])
  })

  it('reads the time of day when there is one, and carries on when there is not', () => {
    const late = `${HEADER}\n2026-10-01,23:45,5,expense,food,,card,Demo Bank,,Kedai,,,,\n2026-10-02,,5,expense,food,,card,Demo Bank,,Kedai,,,,\n`
    expect(parseBelanja(late).map((t) => t.time)).toEqual(['23:45', undefined])
    expect(parseBelanja(`${HEADER}\n2026-10-01,9:05,5,expense,food,,card,Demo Bank,,Kedai,,,,\n`)[0]!.time).toBe('09:05')
  })

  it('names a purchase with no note', () => {
    expect(parseBelanja(belanja(line('2026-10-01', '5', 'food', '')))[0]!.merchant).toBe('(no note)')
  })

  it('leaves out savings, income and transfers, which are not spending', () => {
    const csv = belanja(
      line('2026-10-01', '500', 'savings', 'Demo fund'),
      line('2026-10-01', '4000', 'salary', '', 'income'),
      line('2026-10-02', '100', '', '', 'transfer'),
      line('2026-10-03', '9', 'food', 'Kedai Contoh'),
    )
    expect(parseBelanja(csv).map((row) => row.amountSen)).toEqual([900])
  })

  it('stops on a type it does not know rather than guessing', () => {
    expect(() => parseBelanja(belanja(line('2026-10-01', '5', 'food', 'A', 'mystery')))).toThrow('row 1: unknown type "mystery"')
  })

  it('names missing columns', () => {
    expect(() => parseBelanja('Date,Merchant,Amount\n')).toThrow('Type, Category, Notes')
  })

  it('stops on a bad row instead of skipping it', () => {
    expect(() => parseBelanja(belanja(line('2026-10-01', 'oops', 'food', 'A')))).toThrow('row 1')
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

  it('still asks about a shop saved as "other", since that says nothing', () => {
    expect(categorize(row, [{ match: 'burger', category: 'other' }]).unmatched).toBe(true)
  })

  it('uses the export category when there is no rule', () => {
    expect(categorize({ ...row, rawCategory: 'Food & Drink' }, []).category).toBe('food')
  })
})
