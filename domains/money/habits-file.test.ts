import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from './demo.ts'
import { loadHabits, purchasesOf } from './habits-file.ts'
import { closedMonths, facts } from './pipeline.ts'
import type { ClosedMonth } from './schemas.ts'
import { readFileSync } from 'node:fs'

let root: string
let paths: DataPaths
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-habits-'))
  runDemo(root) // invented months
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('habits from the records', () => {
  it('works out every month from one reading of the exports', () => {
    const months = closedMonths(paths)
    const habits = loadHabits(paths, months)
    expect(Object.keys(habits)).toEqual(months.map((m) => m.month))
    const latest = habits[months.at(-1)!.month]!
    expect(latest.months_of_purchases).toBeGreaterThan(1)
    expect(latest.shops.some((s) => s.visits >= 2)).toBe(true)
    expect(latest.categories.length).toBeGreaterThan(0)
  })

  it('does not break on an export that cannot be read', () => {
    writeFileSync(paths.csv('2026-06'), 'not,a,belanja,file\n1,2,3,4\n')
    expect(() => loadHabits(paths, closedMonths(paths))).not.toThrow()
  })

  it('is written beside the other facts when a month’s facts are', () => {
    facts(paths, '2026-10')
    const written = JSON.parse(readFileSync(paths.habitsFacts, 'utf8'))
    expect(written.month).toBe('2026-10')
    expect(written.shops.length).toBeGreaterThan(0)
  })

  it('says nothing when nothing is set up', () => {
    rmSync(paths.setup)
    expect(loadHabits(paths, [])).toEqual({})
  })

  it('leaves out of a closed month only what was left out when it closed', () => {
    const [first] = closedMonths(paths)
    const month = first!.month
    writeFileSync(paths.csv(month), `Date,Amount,Type,Category,Notes\n${month}-03,31.17,expense,Entertainment,Contoh Films\n`)
    const sub = { id: 'films', name: 'CONTOHFILMS', kind: 'subscription', status: 'paid' as const, expected_sen: 3109, paid_sen: 3109 }
    const closed: ClosedMonth = { ...first!, commitments: [sub], excluded_as_commitment: [] }
    const link = (m: ClosedMonth) => purchasesOf(paths, [m]).filter((p) => p.date.startsWith(month)).map((p) => p.commitmentId)
    expect(link(closed)).toEqual([undefined])
    expect(link({ ...closed, excluded_as_commitment: [{ merchant: 'Contoh Films', total_sen: 3117, count: 1 }] })).toEqual(['films'])
  })
})
