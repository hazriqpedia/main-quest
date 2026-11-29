import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { draft, preview } from '../../domains/money/pipeline.ts'
import { loadMonths } from './dashboardData.ts'
import { saveShops, versionOf } from './records.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-advice-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  runDemo(root)
  paths = dataPaths(root)
  rmSync(paths.monthFile('2026-10')) // October is open again
  rmSync(paths.narrative('2026-10'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const write = (narrative: object) => {
  const { fingerprint } = draft(paths, '2026-10')
  writeFileSync(paths.narrative('2026-10'), JSON.stringify({
    month: '2026-10', based_on: fingerprint, summary: 'Invented.', going_well: [], improve: [], watch: [], coming_up: [], ...narrative,
  }))
}

describe('advice for an open month', () => {
  it('is shown with the preview, with points, questions and shop suggestions', () => {
    write({
      improve: [{ title: 'Invented point', detail: 'Because.' }],
      consider: ['A plain one.'],
      questions: ['Anything else?'],
      shops: [{ merchant: 'Pretend Pharmacy', category: 'health' }],
    })
    const { advice, problems } = loadMonths(paths)

    expect(problems).toEqual([])
    expect(advice['2026-10']).toMatchObject({ outdated: false, narrative: { questions: ['Anything else?'], consider: ['A plain one.'] } })
  })

  it('says when figures changed after it was written', () => {
    write({})
    const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
    writeFileSync(paths.log('2026-10'), JSON.stringify({ ...log, notes: 'changed' }))

    expect(loadMonths(paths).advice['2026-10']?.outdated).toBe(true)
  })

  it('reports advice that cannot be read, and still shows the month', () => {
    writeFileSync(paths.narrative('2026-10'), '{"month":"2026-10"}')
    const { months, advice, problems } = loadMonths(paths)

    expect(months.some((m) => m.month === '2026-10')).toBe(true)
    expect(advice['2026-10']).toBeUndefined()
    expect(problems).toHaveLength(1)
  })
})

describe('shop categories', () => {
  const unmatched = () => preview(paths, '2026-10').unmatched_merchants.map((m) => m.merchant)

  it('remembers a shop so it is no longer unsorted', () => {
    const name = unmatched()[0]!
    saveShops(paths, [{ match: name, category: 'health' }], versionOf(paths.merchantRules))

    expect(unmatched()).not.toContain(name)
  })

  it('replaces the rule for the same text and keeps the rest', () => {
    saveShops(paths, [{ match: 'SAMPLE BURGER', category: 'entertainment' }], versionOf(paths.merchantRules))
    const rules = JSON.parse(readFileSync(paths.merchantRules, 'utf8')).rules

    expect(rules).toHaveLength(2)
    expect(rules.find((r: { match: string }) => r.match.toLowerCase() === 'sample burger').category).toBe('entertainment')
  })

  it('refuses an unknown category or a stale page', () => {
    const version = versionOf(paths.merchantRules)
    expect(() => saveShops(paths, [{ match: 'x', category: 'nonsense' }], version)).toThrow()
    saveShops(paths, [{ match: 'x', category: 'food' }], version)
    expect(() => saveShops(paths, [{ match: 'y', category: 'food' }], version)).toThrow('changed somewhere else')
  })
})
