/** Days food was bought reach the screen and Claude's facts as a count, and nothing else of a purchase does. All invented. */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { readFoodDays } from '../../domains/life/food-days-file.ts'
import { lifeFacts } from '../../domains/life/pipeline.ts'
import { readLife } from './life.ts'

const SHOP = 'Warung Rekaan Zeta'
/** 2026-11-30 is a Monday. */
const NOW = new Date('2026-12-28T10:00:00')
let root: string
let paths: DataPaths

/** Food on `days`, and something else on every day of the month up to `to`. */
const month = (name: string, to: number, food = 'food') => {
  const head = 'Date,Time,Amount,Type,Category,Subcategory,Payment Method,Account,Platform,Notes,Campaign,Post links,Non-cash,To account'
  const rows = Array.from({ length: to }, (_, i) => {
    const date = `${name}-${String(i + 1).padStart(2, '0')}`
    return [`${date},12:00,73.19,expense,${food},,card,Demo Bank,,${SHOP},,,,`, `${date},13:00,61.37,expense,transport,,card,Demo Bank,,${SHOP},,,,`]
  })
  writeFileSync(join(paths.rawBelanja, `${name}.csv`), [head, ...rows.flat()].join('\n'))
}
const synced = (name: string, on: string, through: string) => {
  mkdirSync(dirname(paths.belanjaSync(name)), { recursive: true })
  writeFileSync(paths.belanjaSync(name), JSON.stringify({ schema_version: 1, month: name, synced_on: on, through, entries: 1, belanja_spending_sen: 100 }))
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-food-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  rmSync(paths.rawBelanja, { recursive: true, force: true })
  mkdirSync(paths.rawBelanja, { recursive: true })
  month('2026-11', 30)
  month('2026-12', 27)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('days food was bought, outside money', () => {
  it('leaves as a count, with no shop and no amount, for the screen and for Claude', () => {
    const screen = readLife(paths, NOW)
    lifeFacts(paths, NOW)
    const facts = readFileSync(paths.lifeFacts, 'utf8')
    expect(screen.food_days!.last.days_a_week).toBe(7)
    expect(Object.keys(screen.food_days!).sort()).toEqual(['before', 'last', 'through'])
    expect(JSON.parse(facts).food_days).toEqual(screen.food_days)
    for (const text of [JSON.stringify(screen), facts]) for (const secret of [SHOP, '73.19', '7319', '61.37', '6137']) expect(text).not.toContain(secret)
  })

  it('keeps public tips out of what Claude reads', () => {
    expect(readLife(paths, NOW).tips).toBeDefined()
    lifeFacts(paths, NOW)
    expect(JSON.parse(readFileSync(paths.lifeFacts, 'utf8'))).not.toHaveProperty('tips')
  })

  it('is nothing, never zero, without purchases', () => {
    rmSync(paths.rawBelanja, { recursive: true, force: true })
    expect(readLife(paths, NOW).food_days).toBeNull()
  })

  it('counts a day only once a sync has seen all of it', () => {
    // Synced at midday on the Sunday that ends a week: that week is not whole yet.
    synced('2026-12', new Date('2026-12-27T12:00:00').toISOString(), '2026-12-27')
    expect(readFoodDays(paths)!.through).toBe('2026-12-20')
    synced('2026-12', new Date('2026-12-28T08:00:00').toISOString(), '2026-12-27')
    expect(readFoodDays(paths)!.through).toBe('2026-12-27')
  })

  it('takes a month without a sync as far as its last purchase, or its end when that is near', () => {
    expect(readFoodDays(paths)!.through).toBe('2026-12-27')
    rmSync(join(paths.rawBelanja, '2026-12.csv'))
    month('2026-11', 29)
    expect(readFoodDays(paths)!.through).toBe('2026-11-29')
  })
})
