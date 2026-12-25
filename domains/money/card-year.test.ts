import { describe, expect, it } from 'vitest'
import { cardYear, direction, spreadBuys, takenBack, unrecorded, type YearStatement } from './card-year.ts'
import type { Commitment } from './schemas.ts'

// All invented.
type Row = [date: string, amount: number, description: string, kind?: 'purchase' | 'fee' | 'payment' | 'refund']
const lines = (rows: Row[]) => rows.map(([date, amount_rm, description, kind = 'purchase']) => ({ date, amount_rm, description, kind }))
const of = (month: string, rows: Row[], more: Partial<YearStatement> & { before?: number; due?: number } = {}): YearStatement => {
  const { before = 0, due = 0, ...rest } = more
  return { month, card_id: 'a', card: 'Kad A', plan: [], others_sen: 0, statement: { schema_version: 1, source_sha: 'x', previous_balance_rm: before, total_due_rm: due, lines: lines(rows) }, ...rest }
}
const m = (i: number) => `2031-${String(i).padStart(2, '0')}`

describe('a year of cards', () => {
  it('is nothing without a statement of the year', () => {
    expect(cardYear(2031, [])).toBeNull()
    expect(cardYear(2031, [of('2030-12', [['2030-12-02', 5, 'KEDAI']])])).toBeNull()
  })

  it('adds up each card and what it was for, leaving payments out', () => {
    const plan = [{ id: 'net', name: 'Demo Fibre', kind: 'bill', amount_rm: 61, card_id: 'a', active: true, variable: false }] as Commitment[]
    const year = cardYear(2031, [
      of('2031-03', [['2031-02-20', -900, 'PAYMENT', 'payment'], ['2031-02-21', 40, 'KEDAI'], ['2031-02-22', 61, 'DEMO FIBRE'], ['2031-02-23', 33, 'SPAYLATER'], ['2031-02-24', 17, 'PERABOT 2/ 6 INSTALMENT'], ['2031-02-25', 3, 'LATE CHARGE', 'fee'], ['2031-02-26', -10, 'KEDAI LAIN', 'refund']], { plan }),
      of('2031-03', [['2031-03-01', 8, 'GERAI']], { card_id: 'b', card: 'Kad B' }),
    ])!
    expect(year.cards.map((c) => [c.name, c.months[2], c.total_sen])).toEqual([['Kad A', 14400, 14400], ['Kad B', 800, 800]])
    expect(year.charged.months.slice(1, 4)).toEqual([null, 15200, null])
    expect(Object.fromEntries(year.kinds.map((k) => [k.id, k.total_sen]))).toEqual({ bought: 3800, bills: 6100, later: 3300, instalments: 1700, fees: 300 })
    expect(year.kinds.reduce((sum, k) => sum + k.total_sen, 0)).toBe(year.charged.total_sen)
  })

  it('says whether each statement was paid in full on the next one', () => {
    const year = cardYear(2031, [
      of(m(1), [['2031-01-02', 50, 'KEDAI']], { due: 50 }),
      of(m(2), [['2031-01-22', -50, 'PAYMENT', 'payment'], ['2031-02-02', 70, 'KEDAI']], { due: 70 }),
      of(m(3), [['2031-02-22', -20, 'PAYMENT', 'payment']], { due: 50 }),
    ])!
    expect(year.paid).toEqual({ checked: 2, in_full: 1 })
  })

  it('leaves a month with one card missing out of the highest and the direction', () => {
    const both = (i: number, rm: number) => [of(m(i), [[`${m(i)}-02`, rm, 'KEDAI']]), of(m(i), [[`${m(i)}-02`, 1, 'KEDAI']], { card_id: 'b', card: 'Kad B' })]
    const year = cardYear(2031, [...both(1, 10), ...both(2, 30), of(m(3), [['2031-03-02', 999, 'KEDAI']])])!
    expect(year.highest).toMatchObject({ month: '2031-02', sen: 3100 })
    expect(year.trend).toBeNull()
  })
})

describe('which way it is going', () => {
  it('waits for six months', () => {
    expect(direction([1, 2, 3, 4, 5])).toBeNull()
  })
  it('calls ups and downs ordinary, and a clear step real', () => {
    expect(direction([30, 38, 62, 29, 41, 35, 33, 40, 27, 36, 58, 31])).toMatchObject({ months: 6, real: false })
    expect(direction([10, 12, 11, 13, 10, 12, 30, 33, 31, 29, 34, 32])).toMatchObject({ first_sen: 12, last_sen: 32, real: true })
    expect(direction([7, 7, 7, 7, 7, 7])!.real).toBe(false)
  })
})

describe('a purchase turned into instalments', () => {
  const rows = lines([['2031-03-05', 1200, 'BASIKAL DEMO-GUDANG CONTOH MY'], ['2031-03-05', -1200, 'BASIKAL DEMO-GUDANG', 'refund'], ['2031-03-11', 200, 'BASIKAL DEMO-G - 1/ 6 INSTALMENT'], ['2031-03-19', 60, 'KASUT DEMO'], ['2031-03-25', -60, 'KASUT DEMO', 'refund']])
  const statement = { schema_version: 1 as const, source_sha: 'x', previous_balance_rm: 0, total_due_rm: 200, lines: rows }
  it('takes both lines away, and names only the one with instalments after it', () => {
    expect([...takenBack(rows)]).toHaveLength(4)
    expect(spreadBuys([statement])).toEqual([{ ...rows[0], instalments: 6 }])
  })
  it('leaves a part refund alone', () => {
    expect(takenBack(lines([['2031-03-19', 60, 'KASUT'], ['2031-03-25', -20, 'KASUT', 'refund']])).size).toBe(0)
  })
})

describe('charges that are in no record', () => {
  const line = (date: string, amount_sen: number, description = 'KEDAI') => ({ date, amount_sen, description })
  it('takes a rounded amount near the day as the same purchase', () => {
    expect(unrecorded([line('2031-05-02', 3960)], [line('2031-05-03', 4000)]).missing).toEqual([])
    expect(unrecorded([line('2031-05-02', 3960)], [line('2031-05-09', 4000)]).missing).toHaveLength(1)
  })
  it('takes equal parts as a shared bill, and gives the rest to the friends', () => {
    const found = unrecorded([line('2031-05-02', 90035)], [line('2031-05-02', 30000)])
    expect(found.missing).toEqual([])
    expect(found.others[0]!.sen).toBe(60035)
  })
  it('uses each purchase once, and never guesses sharing from a small amount', () => {
    expect(unrecorded([line('2031-05-02', 1500), line('2031-05-02', 1500)], [line('2031-05-02', 1500)]).missing).toHaveLength(1)
    expect(unrecorded([line('2031-05-02', 2000)], [line('2031-05-02', 500)]).missing).toHaveLength(1)
  })
})
