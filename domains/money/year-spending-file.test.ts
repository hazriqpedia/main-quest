import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sha256 } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from './demo.ts'
import { loadHabits } from './habits-file.ts'
import { closedMonths, writeYearFacts, yearBuying } from './pipeline.ts'

let root: string
let paths: DataPaths
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-yearbuy-'))
  runDemo(root) // invented: July to October 2026, all closed
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2026, 10, 15)
const year = () => yearBuying(paths, 2026, NOW).spending
const month = (m: string) => year().months.find((x) => x.month === m)!

/** All invented. */
const csv = (m: string, rows: [day: string, amount: string, category: string, note: string, subcategory?: string][]) =>
  writeFileSync(paths.csv(m), ['Date,Time,Amount,Type,Category,Subcategory,Notes', ...rows.map(([d, a, c, n, s = '']) => `${m}-${d},12:00,${a},expense,${c},${s},${n}`)].join('\n'))

type Line = [date: string, amount: number, description: string, kind?: string]
function statement(m: string, lines: Line[], off = 0) {
  const pdf = `%PDF-invented ${m}`
  for (const path of [paths.statementPdf(m, 'demo-card'), paths.statementLines(m, 'demo-card')]) mkdirSync(dirname(path), { recursive: true })
  writeFileSync(paths.statementPdf(m, 'demo-card'), pdf)
  writeFileSync(paths.statementLines(m, 'demo-card'), JSON.stringify({
    schema_version: 1,
    source_sha: sha256(readFileSync(paths.statementPdf(m, 'demo-card'))),
    previous_balance_rm: 0,
    total_due_rm: Math.round((lines.reduce((sum, l) => sum + l[1], 0) + off) * 100) / 100,
    lines: lines.map(([date, amount_rm, description, kind = 'purchase']) => ({ date, amount_rm, description, kind })),
  }))
}

describe('a year of buying, from the records', () => {
  it('agrees with every closed month', () => {
    const closed = closedMonths(paths)
    expect(closed).toHaveLength(4)
    for (const m of closed) {
      expect(month(m.month)).toMatchObject({ cover: 'full', bought_sen: m.spending!.spent_sen, bills_sen: m.spending!.bills_sen })
    }
    expect(year().bought_sen).toBe(closed.reduce((sum, m) => sum + m.spending!.spent_sen!, 0))
  })

  it('never counts savings or a planned bill as bought in an older month nobody entered', () => {
    csv('2026-06', [['02', '905.00', 'bills', 'Rent June'], ['03', '143.20', 'bills', 'Electricity'], ['04', '512.00', 'savings', 'Tabung'], ['05', '41.70', 'food', 'Kedai Contoh'], ['06', '906.00', 'shopping', 'Kerusi Contoh']])
    expect(month('2026-06')).toMatchObject({ cover: 'full', bought_sen: 4170 + 90600, bills_sen: null })
  })

  it('marks the month recording began as part of a month, and keeps it out of Review’s usual', () => {
    const compared = () => loadHabits(paths, closedMonths(paths))['2026-10']!.categories[0]!.usual_months
    const before = compared()
    csv('2026-06', [['19', '3.10', 'food', 'Kedai Contoh'], ['28', '3.10', 'food', 'Kedai Contoh']])
    expect(month('2026-06')).toMatchObject({ cover: 'part', days: { from: '2026-06-19', to: '2026-06-30' } })
    expect(compared()).toBe(before)
    csv('2026-06', [['01', '3.10', 'food', 'Kedai Contoh'], ['28', '3.10', 'food', 'Kedai Contoh']])
    expect(month('2026-06').cover).toBe('full')
    expect(compared()).toBe(before + 1)
  })

  it('takes each day from one source only: Belanja once it begins, statements before', () => {
    csv('2026-06', [['19', '61.30', 'food', 'Kedai Contoh']])
    statement('2026-06', [['2026-05-20', 72.4, 'AP GERAI DEMO'], ['2026-06-18', 13.5, 'KEDAI LAMA'], ['2026-06-19', 61.3, 'KEDAI CONTOH'], ['2026-06-20', 99.9, 'KEDAI BARU']])
    expect(month('2026-05')).toMatchObject({ cover: 'cards', bought_sen: 7240, days: { from: '2026-05-20', to: '2026-05-31' } })
    expect(month('2026-05').biggest!.merchant).toBe('GERAI DEMO')
    expect(month('2026-06')).toMatchObject({ cover: 'part', bought_sen: 1350 + 6130 })
  })

  it('leaves payments, planned charges, pay later, instalments and fees out of what a statement says was bought', () => {
    statement('2026-03', [
      ['2026-02-20', -400, 'PAYMENT RECEIVED', 'payment'],
      ['2026-02-21', 35, 'STREAMING ONLINE'],
      ['2026-02-22', 88.8, 'SPAYLATER'],
      ['2026-02-23', 120.4, 'KEDAI PERABOT 2/ 6 INSTALMENT'],
      ['2026-02-24', 10.6, 'LATE CHARGE', 'fee'],
      ['2026-02-25', 50.2, 'KEDAI BAJU'],
      ['2026-02-26', -20.2, 'KEDAI BAJU', 'refund'],
    ])
    expect(month('2026-02')).toMatchObject({ cover: 'cards', bought_sen: 3000 })
    expect(year().fees_sen).toBe(1060)
  })

  it('leaves out a statement that does not add up or has not been read, and says so', () => {
    statement('2026-03', [['2026-02-25', 50.2, 'KEDAI BAJU']], 5)
    writeFileSync(paths.statementPdf('2026-04', 'demo-card'), '%PDF-not read')
    expect(month('2026-02').cover).toBe('none')
    expect(year()).toMatchObject({ left_out: [{ month: '2026-03', card: 'Demo card' }, { month: '2026-04', card: 'Demo card' }] })
  })

  it('puts the cards side by side, and says what they hold that Belanja does not, without adding it', () => {
    const before = year().bought_sen
    const [known] = year().days.filter((d) => d.date >= '2026-09-19' && d.date <= '2026-09-30').flatMap((d) => d.items.map((i) => ({ ...i, date: d.date })))
    statement('2026-10', [
      ['2026-09-20', 71.3, 'AP KEDAI TERLUPA-CONTOH'],
      ['2026-09-21', 120.4, 'KEDAI PERABOT 2/ 6 INSTALMENT'],
      [known!.date, known!.amount_sen / 100, known!.merchant.toUpperCase()],
    ])
    const after = year()
    expect(after.bought_sen).toBe(before)
    expect(after.missing).toMatchObject({ total_sen: 7130, months: [{ month: '2026-09', sen: 7130, count: 1 }], list: [{ description: 'KEDAI TERLUPA-CONTOH', card: 'Demo card' }] })
    expect(after.cards!.charged.months[9]).toBe(7130 + 12040 + known!.amount_sen)
    const facts = writeYearFacts(paths, 2026, NOW).spending
    expect(facts.missing_from_belanja).toEqual({ total_sen: 7130, months: [{ month: '2026-09', sen: 7130, count: 1 }] })
    expect(facts.cards!.statements).toBe(1)
  })

  it('gives Claude what was worth it and never the note', () => {
    const buy = year().biggest[0]!
    writeFileSync(paths.yearAnswers(2026), JSON.stringify({
      schema_version: 1, year: 2026,
      worth: [{ key: buy.key, date: buy.date, merchant: buy.merchant, amount_sen: buy.amount_sen, worth_it: false, on: '2026-11-02' }],
      note: { text: 'Rahsia contoh untuk tahun depan', written_on: '2026-12-02' },
    }))
    const written = writeYearFacts(paths, 2026, NOW)
    expect(written.spending.worth_it).toEqual([{ date: buy.date, merchant: buy.merchant, amount_sen: buy.amount_sen, worth_it: false }])
    expect(readFileSync(paths.yearFacts(2026), 'utf8')).not.toContain('Rahsia')
  })

  it('ties the review to whole months and the answers, not to a month still running', () => {
    const basis = () => JSON.stringify(yearBuying(paths, 2026, NOW).basis)
    const before = basis()
    csv('2026-11', [['02', '15.15', 'food', 'Kedai Contoh']])
    expect(month('2026-11').cover).toBe('part')
    expect(basis()).toBe(before)
    csv('2026-06', [['01', '15.15', 'food', 'Kedai Contoh']])
    expect(basis()).not.toBe(before)
  })
})
