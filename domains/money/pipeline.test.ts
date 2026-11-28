import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readJson } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { reviewSchema } from '../../core/schemas.ts'
import { runDemo } from './demo.ts'
import { close, draft, init, rebuildState } from './pipeline.ts'
import { stateSchema } from './schemas.ts'

const FIXTURES = join(import.meta.dirname, '..', '..', 'fixtures', 'data')
const NOW = new Date(2026, 10, 3) // 3 November 2026, local
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10']

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-'))
  cpSync(FIXTURES, root, { recursive: true })
  paths = dataPaths(root)
  init(paths)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function narrate(month: string, summary = 'Fine.') {
  const { fingerprint } = draft(paths, month, NOW)
  writeFileSync(
    paths.narrative(month),
    JSON.stringify({ month, based_on: fingerprint, summary, going_well: [], improve: [], watch: [], coming_up: [] }),
  )
}

function closeMonth(month: string) {
  narrate(month)
  return close(paths, month, { now: NOW })
}

const codes = (flags: { code: string }[]) => flags.map((f) => f.code)

describe('draft', () => {
  it('adds up the month and reports what needs attention', () => {
    const result = draft(paths, '2026-10', NOW)

    // CSV rows minus the electricity row, which is counted under commitments.
    expect(result.totals).toEqual({
      income_sen: 400000,
      fixed_sen: 102000,
      variable_sen: 88010,
      spend_sen: 190010,
      savings_sen: 50000,
      left_over_sen: 159990,
      transaction_count: 10,
    })
    const byCategory = Object.values(result.variable_by_category_sen)
    expect(byCategory.reduce((a, b) => a + b, 0)).toBe(result.totals.variable_sen)
    expect(result.unmatched_merchants).toEqual([
      { merchant: 'Pasar Malam Stall', total_sen: 2500, count: 1 },
    ])
    expect(result.excluded_as_commitment[0]).toMatchObject({ total_sen: 12000 })
    expect(codes(result.flags)).toContain('commitment_unpaid')
    expect(codes(result.flags)).not.toContain('export_may_be_incomplete')
  })

  it('reports goals and the next three months', () => {
    const result = draft(paths, '2026-10', NOW)

    expect(result.goals[0]).toMatchObject({
      unit: 'sen',
      percent: 40,
      months_left: 14,
      required_per_month: 42858,
      on_track: true,
    })
    expect(result.goals[1]).toMatchObject({ unit: 'km', percent: 39, on_track: null })
    expect(result.upcoming_events).toEqual([
      { id: 'road-tax', name: 'Road tax', month: '2026-12', estimated_cost_sen: 24000, set_aside_per_month_sen: 12000 },
      { id: 'holiday', name: 'Year-end trip', month: '2026-12', estimated_cost_sen: 150000, set_aside_per_month_sen: 60000 },
    ])
  })

  it('records sources and keeps no raw transactions', () => {
    const result = draft(paths, '2026-10', NOW)
    expect(result.sources.csv.file).toBe(join('money', 'raw', 'belanja', '2026-10.csv'))
    expect(result.sources.csv.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(readFileSync(paths.draft('2026-10'), 'utf8')).not.toContain('2026-10-18')
  })

  it('ignores and reports rows from other months', () => {
    appendFileSync(paths.csv('2026-10'), '2026-11-01,Contoh Mart,Groceries,99.00,Card\n')
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals.variable_sen).toBe(88010)
    expect(codes(result.flags)).toContain('rows_outside_month')
  })

  it('warns when an excluded commitment is not marked paid', () => {
    const path = paths.snapshot('2026-10')
    const snapshot = JSON.parse(readFileSync(path, 'utf8'))
    snapshot.log.paid = [{ commitment_id: 'rent' }]
    writeFileSync(path, JSON.stringify(snapshot))
    expect(codes(draft(paths, '2026-10', NOW).flags)).toContain('excluded_but_not_counted')
  })

  it('rejects a snapshot that does not match the schema', () => {
    const path = paths.snapshot('2026-10')
    const snapshot = JSON.parse(readFileSync(path, 'utf8'))
    snapshot.log.income[0].amount_rm = '4000'
    writeFileSync(path, JSON.stringify(snapshot))
    expect(() => draft(paths, '2026-10', NOW)).toThrow('schema')
  })
})

describe('income', () => {
  function setIncome(month: string, income: object[]) {
    const path = paths.snapshot(month)
    const snapshot = JSON.parse(readFileSync(path, 'utf8'))
    snapshot.log.income = income
    writeFileSync(path, JSON.stringify(snapshot))
  }

  it('totals every dated entry and flags a change from last month', () => {
    closeMonth('2026-09')
    setIncome('2026-10', [
      { date: '2026-10-25', amount_rm: 4000, note: 'salary' },
      { date: '2026-10-02', amount_rm: 250.5 },
    ])
    const result = draft(paths, '2026-10', NOW)

    expect(result.totals.income_sen).toBe(425050)
    expect(result.income.map((entry) => entry.date)).toEqual(['2026-10-02', '2026-10-25'])
    expect(result.flags).toContainEqual({
      code: 'income_changed',
      severity: 'info',
      message: 'Income is RM 250.50 higher than in 2026-09 (RM 4000.00).',
    })
  })

  it('keeps gross pay for the record but totals net', () => {
    setIncome('2026-10', [{ date: '2026-10-25', amount_rm: 4000, gross_rm: 4800 }])
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals.income_sen).toBe(400000)
    expect(result.income[0]?.gross_sen).toBe(480000)
  })

  it('warns when income drops', () => {
    closeMonth('2026-09')
    setIncome('2026-10', [{ date: '2026-10-25', amount_rm: 3000 }])
    const flag = draft(paths, '2026-10', NOW).flags.find((f) => f.code === 'income_changed')
    expect(flag?.severity).toBe('warn')
  })

  it('leaves left-over unknown until income arrives', () => {
    setIncome('2026-10', [])
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals).toMatchObject({ income_sen: null, left_over_sen: null })
    expect(codes(result.flags)).toContain('no_income')
  })

  it('rejects income dated in another month', () => {
    setIncome('2026-10', [{ date: '2026-09-25', amount_rm: 4000 }])
    expect(() => draft(paths, '2026-10', NOW)).toThrow('does not belong')
  })
})

describe('close', () => {
  it('compares against up to three closed months', () => {
    expect(closeMonth('2026-07').trend.months_used).toEqual([])
    closeMonth('2026-08')
    closeMonth('2026-09')
    const october = closeMonth('2026-10')

    expect(october.trend.months_used).toEqual(MONTHS.slice(0, 3))
    expect(codes(october.flags)).toContain('category_up')
    expect(readJson(paths.review('2026-10'), reviewSchema).domains.money.summary).toBe('Fine.')
    expect(readJson(paths.state, stateSchema)).toMatchObject({ months: MONTHS, latest_month: '2026-10' })
  })

  it('refuses a month that has not ended', () => {
    narrate('2026-10')
    expect(() => close(paths, '2026-10', { now: new Date(2026, 9, 31, 23, 59) })).toThrow('not ended')
    expect(existsSync(paths.monthFile('2026-10'))).toBe(false)
  })

  it('refuses a narrative written for other numbers', () => {
    narrate('2026-10')
    appendFileSync(paths.csv('2026-10'), '2026-10-30,Contoh Mart,Groceries,10.00,Card\n')
    expect(() => close(paths, '2026-10', { now: NOW })).toThrow('different numbers')
  })

  it('writes a closed month once', () => {
    closeMonth('2026-10')
    const before = readFileSync(paths.monthFile('2026-10'), 'utf8')
    expect(() => close(paths, '2026-10', { now: NOW })).toThrow('already closed')
    expect(readFileSync(paths.monthFile('2026-10'), 'utf8')).toBe(before)
  })

  it('keeps the old file when a month is revised', () => {
    closeMonth('2026-10')
    const before = readFileSync(paths.monthFile('2026-10'), 'utf8')
    narrate('2026-10', 'Corrected.')
    const revised = close(paths, '2026-10', { now: NOW, reviseReason: 'missed a receipt' })

    expect(revised).toMatchObject({ revision: 2, revision_reason: 'missed a receipt' })
    const archived = join(paths.superseded, '2026-10.r1.json')
    expect(JSON.parse(readFileSync(archived, 'utf8'))).toEqual(JSON.parse(before))
  })

  it('needs a reason to revise, and something to revise', () => {
    narrate('2026-10')
    expect(() => close(paths, '2026-10', { now: NOW, reviseReason: 'typo' })).toThrow('nothing to revise')
    close(paths, '2026-10', { now: NOW })
    expect(() => close(paths, '2026-10', { now: NOW, reviseReason: '  ' })).toThrow('already closed')
  })

  it('rebuilds state from closed months alone', () => {
    closeMonth('2026-09')
    rmSync(paths.state)
    rebuildState(paths, NOW)
    expect(readJson(paths.state, stateSchema).months).toEqual(['2026-09'])
  })
})

describe('demo', () => {
  it('can be run twice and compares against three closed months', () => {
    const target = join(root, 'demo')
    runDemo(target)
    expect(runDemo(target).trend.months_used).toEqual(MONTHS.slice(0, 3))
  })
})
