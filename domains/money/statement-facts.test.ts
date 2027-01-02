import { describe, expect, it } from 'vitest'
import type { PdfPage } from '../../core/pdf-text.ts'
import { datesSaid } from './statement-dates.ts'
import { datesIn, factsFrom, priceOf, type StatementFacts } from './statement-facts.ts'

// All invented: two ways banks lay out a statement.
const page = (...rows: string[][]): PdfPage => ({ from: 'text', words: rows.flatMap((cells, y) => cells.map((text, x) => ({ text, x: x / 10, y: (y + 1) / 60, h: 0.01 }))) })

describe('the dates on a statement', () => {
  it('reads labels and dates side by side, and dates in a row under their labels', () => {
    expect(factsFrom([page(['Statement Date', '17 Mar 2031', 'Payment Due Date', '06 April 2031'])])).toMatchObject({ statement_date: '2031-03-17', due_date: '2031-04-06' })
    expect(factsFrom([page(['Statement Date/', 'Payment Due Date/'], ['Tarikh Penyata', 'Tarikh Akhir'], ['CONTOH', '4,000.00'], ['17 MAC 31', '06 APR 31'])])).toMatchObject({ statement_date: '2031-03-17', due_date: '2031-04-06' })
  })

  it('says nothing when the two cannot be a statement and its due date', () => {
    for (const dates of [['17 Mar 2031', '17 Mar 2031'], ['17 Mar 2031', '06 Aug 2031'], ['17 Mar 2031', '31 Apr 2031'], ['17 Mar 2031']]) {
      expect(factsFrom([page(['Statement Date', 'Payment Due Date', ...dates])])).toMatchObject({ statement_date: null, due_date: null })
    }
  })

  it('reads days first and leaves counts and amounts alone', () => {
    expect(datesIn('06/04/2031 CONTOH 3/12 1,204.50 17 DIS 31')).toEqual(['2031-04-06', '2031-12-17'])
  })
})

describe('the table of instalment plans', () => {
  const table = (...rows: string[][]) => factsFrom([page(['CONTOH KEDAI', '1,234.00', '0.00%', '102.83', '9', '925.50']), page(['Summary of Instalment Plan'], ...rows)], ['Zzyzx']).plans

  it('reads a row from its right end, and only under its heading', () => {
    expect(table(['LAMP HOUSE 2', '1,057.20', '0.00%', '88.10', '5', '440.50'])).toEqual([{ description: 'LAMP HOUSE 2', principal_rm: 1057.2, rate_pct: 0, monthly_rm: 88.1, months_left: 5, unbilled_rm: 440.5 }])
  })

  it('leaves a figure it could not read empty, and a row that makes no sense out', () => {
    expect(table(['LAMP HOUSE', '1,057.20', '0.00%', '88.10', '440.50'])).toMatchObject([{ months_left: null }])
    expect(table(['LAMP HOUSE', '1,057.20', '0.00%', '88.10', '5', '4,405.00'], ['Total', '1,057.20'])).toEqual([])
  })

  it('hides a private term in a name', () => {
    expect(table(['LAMP ZZYZX', '1,057.20', '0.00%', '88.10', '5', '440.50'])[0]!.description).not.toMatch(/zzyzx/i)
  })
})

describe('the price of a plan', () => {
  const facts = (...plans: Partial<StatementFacts['plans'][number]>[]): StatementFacts => ({
    schema_version: 1, source_sha: 'x', read_on: '2031-05-20', statement_date: null, due_date: null,
    plans: plans.map((p) => ({ description: 'LAMP HOUSE', principal_rm: 1057.2, rate_pct: 0, monthly_rm: 88.1, months_left: 5, unbilled_rm: 440.5, ...p })),
  })
  const plan = { card_id: 'demo', description: 'LAMP HOUSE', amount_sen: 8810, month: '2031-05', paid: 7, of: 12 }

  it('is used only when the row agrees with the line', () => {
    expect([priceOf(plan, facts({})), priceOf(plan, facts({ months_left: null }))]).toEqual([105720, 105720])
    for (const wrong of [{ months_left: 4 }, { monthly_rm: 91.4 }, { description: 'SOFA PLACE' }, { months_left: null, unbilled_rm: 704.8 }]) expect(priceOf(plan, facts(wrong))).toBeNull()
  })

  it('is not guessed between two that fit', () => {
    expect(priceOf(plan, facts({}, { principal_rm: 1057.25 }))).toBeNull()
  })
})

describe('a statement’s dates against Setup', () => {
  const dates = { statement: '2031-03-17', due: '2031-04-06' }
  it('is quiet about a weekend, and says when the day or the month is another', () => {
    expect(datesSaid(dates, '2031-03', { statement_day: 17, due_day: 4 })).toEqual({ words: 'Due 6 Apr 2031, as printed on it.', setup: false })
    expect(datesSaid(dates, '2031-04', { statement_day: 17, due_day: 12 })).toEqual({ words: 'Due 6 Apr 2031, as printed on it. Setup says day 12.', setup: true })
    expect(datesSaid(dates, '2031-03', {}).setup).toBe(true)
    expect(datesSaid(dates, '2031-06', { due_day: 6 }).words).toContain('may belong to another month')
  })
})
