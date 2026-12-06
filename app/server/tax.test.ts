import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { taxBasis } from '../../domains/money/tax-facts.ts'
import { readTax, saveTax } from './tax.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-tax-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2026, 10, 15)
// All invented.
const entry = (id: string, more: object = {}) => ({ id, date: '2026-04-09', relief: 'prs', item: 'Test fund', amount_rm: 318.45, receipt: false, ...more })
const file = (entries: object[], year = 2026) => ({ schema_version: 1, year, entries })

describe('the tax records of a year', () => {
  it('reads an empty year without writing anything', () => {
    const seen = readTax(paths, 2026, NOW)
    expect(seen).toMatchObject({ year: 2026, version: null, entries: [], now: 2026 })
    expect(seen.summary.totals.entries).toBe(0)
    expect(seen.view).toEqual({ view: null, outdated: false, problem: null })
    expect(existsSync(paths.tax(2026))).toBe(false)
    expect(seen.years.at(-1)).toBe(2026)
  })

  it('saves, reads back with the sums, and offers the years that have records', () => {
    saveTax(paths, 2023, file([entry('a', { date: '2023-02-01' })], 2023), null)
    const version = saveTax(paths, 2026, file([entry('a'), entry('b', { relief: 'sports', amount_rm: 1500.2 })]), null)
    const seen = readTax(paths, 2026, NOW)
    expect(seen.version).toBe(version)
    expect(seen.summary.lines.find((l) => l.id === 'sports')).toMatchObject({ used_sen: 150020, over_sen: 50020 })
    expect(seen.years[0]).toBe(2023)
  })

  it('refuses a file for another year, a date outside the year, a duplicate id and an amount that is not above nothing', () => {
    expect(() => saveTax(paths, 2026, file([], 2025), null)).toThrow(/not 2026/)
    expect(() => saveTax(paths, 2026, file([entry('a', { date: '2025-12-31' })]), null)).toThrow(/outside the year/)
    expect(() => saveTax(paths, 2026, file([entry('a'), entry('a')]), null)).toThrow(/share an id/)
    expect(() => saveTax(paths, 2026, file([entry('a', { amount_rm: 0 })]), null)).toThrow()
    expect(() => readTax(paths, 1999, NOW)).toThrow(/Give a year/)
    expect(existsSync(paths.tax(2026))).toBe(false)
  })

  it('will not overwrite a file that changed somewhere else', () => {
    saveTax(paths, 2026, file([entry('a')]), null)
    expect(() => saveTax(paths, 2026, file([entry('b')]), 'stale')).toThrow(/changed somewhere else/)
  })

  it('shows Claude’s view, and says when the records changed after it was written', () => {
    saveTax(paths, 2026, file([entry('a')]), null)
    const view = { schema_version: 1, written_on: '2026-11-01', based_on: taxBasis(2026, readTax(paths, 2026, NOW).entries), year: 2026, summary: 'One entry so far.', working: [], questioning: [], tries: [], questions: [] }
    writeFileSync(paths.taxView(2026), JSON.stringify(view))
    expect(readTax(paths, 2026, NOW).view).toMatchObject({ outdated: false, view: { summary: 'One entry so far.' } })
    saveTax(paths, 2026, file([entry('a'), entry('b')]), readTax(paths, 2026, NOW).version)
    expect(readTax(paths, 2026, NOW).view.outdated).toBe(true)
  })

  it('hides a view it cannot read instead of failing the screen', () => {
    writeFileSync(paths.taxView(2026), '{"nonsense": true}')
    const seen = readTax(paths, 2026, NOW)
    expect(seen.view.view).toBeNull()
    expect(seen.view.problem).toBeTruthy()
    expect(readFileSync(paths.taxView(2026), 'utf8')).toContain('nonsense')
  })
})
