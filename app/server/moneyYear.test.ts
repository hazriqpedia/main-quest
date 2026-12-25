import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { writeBelanjaSync } from '../../domains/money/belanja-sync.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { RAW_FOLDER_RULE, SEALED_NOTE_RULES, claudeArgs } from './assist.ts'
import { readMoneyYear, saveMoneyYear } from './moneyYear.ts'

let root: string
let paths: DataPaths
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-moneyyear-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const DEC = new Date(2026, 11, 10)
const read = (year = 2026, now = DEC) => readMoneyYear(paths, year, now)

describe('Finance › Year', () => {
  it('shows a year with nothing in it without failing, and this one with its months', () => {
    expect(read(2025)).toMatchObject({ card: null, score: null, spending: { bought_sen: null } })
    const data = read()
    expect(data.years).toEqual([2025, 2026])
    expect(data.card!.months_closed).toBe(4)
    expect(data.on_review).toEqual(['2026-07', '2026-08', '2026-09', '2026-10'])
    expect(() => read(1999)).toThrow(/Give a year/)
  })

  it('offers the ended months Belanja has not given, newest first, and stops at one that came back empty', () => {
    expect(read().fill.belanja).toEqual(['2026-11', '2026-06', '2026-05', '2026-04', '2026-03', '2026-02', '2026-01'])
    writeBelanjaSync(paths, '2026-05', { through: '2026-05-31', entries: 0, belanja_spending_sen: 0, shared_bills: 0, others_sen: 0, shared: {} }, DEC)
    expect(read().fill.belanja).toEqual(['2026-11', '2026-06'])
    expect(read(2025).fill.belanja).toEqual([])
  })

  it('asks for statements only for the time before Belanja', () => {
    expect(read().fill.statements.map((s) => s.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07'])
  })

  it('keeps whether a buy was worth it, taking the purchase from the records', () => {
    const buy = read().spending.biggest[0]!
    saveMoneyYear(paths, 2026, { worth: { key: buy.key, worth_it: false, amount_sen: 1 }, version: null }, DEC)
    const after = read()
    expect(after.worth).toEqual({ [buy.key]: false })
    expect(JSON.parse(readFileSync(paths.yearAnswers(2026), 'utf8')).worth[0]).toMatchObject({ amount_sen: buy.amount_sen, on: '2026-12-10' })
    saveMoneyYear(paths, 2026, { worth: { key: buy.key, worth_it: null }, version: after.version }, DEC)
    expect(read().worth).toEqual({})
  })

  it('refuses a purchase that is not there, a stale page and nothing at all', () => {
    const buy = read().spending.biggest[0]!
    expect(() => saveMoneyYear(paths, 2026, { worth: { key: 'made up', worth_it: true }, version: null }, DEC)).toThrow(/has changed/)
    expect(() => saveMoneyYear(paths, 2026, { worth: { key: buy.key, worth_it: 'yes' }, version: null }, DEC)).toThrow(/worth it/)
    expect(() => saveMoneyYear(paths, 2026, { worth: { key: buy.key, worth_it: true }, version: 'stale' }, DEC)).toThrow(/changed somewhere else/)
    expect(() => saveMoneyYear(paths, 2026, { version: null }, DEC)).toThrow(/Nothing to save/)
  })

  it('seals a note until next December, keeping its words off the page until then', () => {
    saveMoneyYear(paths, 2026, { note: 'Surat contoh', version: null }, DEC)
    const sealed = read()
    expect(sealed.note).toEqual({ from_last_year: null, sealed_on: '2026-12-10', can_write: true })
    expect(JSON.stringify(sealed)).not.toContain('Surat contoh')
    expect(read(2027, new Date(2027, 10, 30)).note.from_last_year).toBeNull()
    expect(read(2027, new Date(2027, 11, 1)).note.from_last_year).toEqual({ year: 2026, text: 'Surat contoh', written_on: '2026-12-10' })
    saveMoneyYear(paths, 2026, { note: ' ', version: sealed.version }, DEC)
    expect(read().note.sealed_on).toBeNull()
  })

  it('takes a note only at the turn of the year', () => {
    expect(() => saveMoneyYear(paths, 2026, { note: 'Contoh', version: null }, new Date(2026, 9, 1))).toThrow(/December/)
    saveMoneyYear(paths, 2026, { note: 'Contoh', version: null }, new Date(2027, 0, 5))
    expect(read(2026, new Date(2027, 0, 5)).note.sealed_on).toBe('2027-01-05')
  })

  it('keeps the note, and the original documents, from every Claude run that can read files', () => {
    for (const args of [claudeArgs(), claudeArgs('x')]) for (const rule of [RAW_FOLDER_RULE, ...SEALED_NOTE_RULES]) expect(args).toContain(rule)
  })

  it('puts Claude’s quip on the award it is about', () => {
    const about = read().spending.awards.find((a) => a.id === 'year-calm')!.text
    const quip = (words: string) => {
      const view = { schema_version: 1, written_on: '2026-12-01', based_on: 'old', year: 2026, summary: 'Steady.', fun: [{ id: 'year-calm', quip: 'Quietly done.', about: words }] }
      writeFileSync(paths.yearView(2026), JSON.stringify(view))
      return read().spending.awards.find((a) => a.id === 'year-calm')!.quip
    }
    expect(quip(about)).toBe('Quietly done.')
    // Another month took the award since: the joke would be about the wrong one.
    expect(quip('Something else.')).toBeUndefined()
  })
})
