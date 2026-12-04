import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths } from '../../core/paths.ts'
import { runDemo } from './demo.ts'
import { closedMonths } from './pipeline.ts'
import type { ClosedMonth } from './schemas.ts'
import { MIN_MONTHS, yearFacts, yearForReview } from './year.ts'

let root: string
let closed: ClosedMonth[]
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-year-'))
  runDemo(root)
  closed = closedMonths(dataPaths(root))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('a year of closed months', () => {
  it('adds up what the months say, and nothing else', () => {
    const year = yearFacts(2026, closed)
    expect(year.months_closed).toBe(4)
    expect(year.enough).toBe(true)
    expect(year.totals.income_sen).toBe(closed.reduce((total, m) => total + (m.totals.income_sen ?? 0), 0))
    expect(year.totals.saved_sen).toBe(closed.reduce((total, m) => total + m.totals.savings_sen, 0))
    expect(year.months.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10'])
  })

  it('is a year to look back on from one closed month, and says when it is only part of a year', () => {
    expect(MIN_MONTHS).toBe(1)
    expect(yearFacts(2026, closed.slice(0, 1)).enough).toBe(true)
    expect(yearFacts(2026, closed).partial).toBe(true)
    expect(yearFacts(2025, closed).enough).toBe(false)
    expect(yearFacts(2025, closed).months_closed).toBe(0)
  })

  it('does not compare with last year when there is no last year', () => {
    const year = yearFacts(2026, closed)
    expect(year.compared_with_last_year).toBe(false)
    for (const category of year.categories) expect(category.change_pct).toBeNull()
  })

  it('shares out the categories so they add to about a whole', () => {
    const year = yearFacts(2026, closed)
    const share = year.categories.reduce((total, c) => total + c.share_pct, 0)
    expect(Math.abs(share - 100)).toBeLessThanOrEqual(year.categories.length)
  })

  it('marks the facts so a changed month makes an older review out of date', () => {
    const before = yearForReview(2026, closed)
    expect(before.public_tax.reliefs.prs_rm).toBe(3000)
    const changed = closed.map((m, index) => (index === 0 ? { ...m, totals: { ...m.totals, savings_sen: m.totals.savings_sen + 100 } } : m))
    expect(yearForReview(2026, changed).based_on).not.toBe(before.based_on)
    expect(yearForReview(2026, closed).based_on).toBe(before.based_on)
  })
})
