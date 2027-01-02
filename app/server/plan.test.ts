import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { preview, writeLoansFacts, writePlanFacts } from '../../domains/money/pipeline.ts'
import { loansFor, planOf, readLoansView, readPlanView } from './plan.ts'
import { readRecords, saveLog, saveSetup } from './records.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-plan-'))
  runDemo(root)
  paths = dataPaths(root)
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2026, 10, 10)
const month = () => preview(paths, '2026-11', NOW)

describe('the plan', () => {
  it('compares each card with what was last typed for it', () => {
    saveLog(paths, '2026-11', { schema_version: 1, month: '2026-11', card_statements: [{ card_id: 'demo-card', amount_rm: 1400 }] }, null, false)
    expect(planOf(paths, '2026-11')!.cards['demo-card']!.last).toEqual({ card_id: 'demo-card', month: '2026-11', sen: 140000, from: 'typed' })
  })

  it('never counts everyday lines as money spent', () => {
    const { setup, setupVersion } = readRecords(paths, '2026-11')
    const before = month()
    saveSetup(paths, { ...setup!, everyday: [] }, setupVersion)
    const after = month()
    expect(after.totals).toEqual(before.totals)
    expect(after.spending).toEqual(before.spending)
  })

  it('marks Claude’s view older once the plan changes, and survives a broken one', () => {
    expect(readPlanView(paths, '2026-10')).toMatchObject({ outdated: false, problem: null })
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, everyday: [] }, setupVersion)
    expect(readPlanView(paths, '2026-10').outdated).toBe(true)
    writeFileSync(paths.planView, '{}')
    expect(readPlanView(paths, '2026-10')).toMatchObject({ view: null })
    expect(readPlanView(paths, '2026-10').problem).toBeTruthy()
  })

  it('writes the facts a review needs, planned beside recorded', () => {
    const facts = writePlanFacts(paths, NOW)
    expect(JSON.parse(readFileSync(paths.planFacts, 'utf8')).based_on).toBe(facts.based_on)
    expect(facts.plan.totals.everyday_sen).toBe(120000)
    const food = facts.planned_against_recorded.find((c) => c.category === 'food')!
    expect(food.planned_sen).toBe(62000)
    expect(food.recorded.some((m) => m.sen > 0)).toBe(true)
  })
})

describe('planned beside recorded, for the review', () => {
  it('counts the way to the office as planned transport', () => {
    const planned = () => writePlanFacts(paths, NOW).planned_against_recorded.find((c) => c.category === 'transport')?.planned_sen ?? 0
    const before = planned()
    const { setup, setupVersion } = readRecords(paths, '2026-11')
    saveSetup(paths, { ...setup!, commute: { days_per_week: 3, chosen: 'train', options: [{ id: 'train', name: 'Train', monthly_rm: 50, per_day_rm: 0 }] } }, setupVersion)
    expect(planned()).toBe(before + 5000)
  })

  it('leaves out a month whose purchases are not in', () => {
    saveLog(paths, '2026-11', { schema_version: 1, month: '2026-11' }, null, false)
    const months = writePlanFacts(paths, NOW).planned_against_recorded[0]!.recorded.map((m) => m.month)
    expect(months.length).toBeGreaterThan(0)
    // November is under way with no export.
    expect(months).not.toContain('2026-11')
  })
})

const loan = { id: 'demo-loan', name: 'Demo loan', kind: 'installment' as const, amount_rm: 73.5, ends: '2027-02', lender: 'Demo Lender', active: true, variable: false }

describe('the loans', () => {
  it('come from the same payment lines as the plan, so the two cannot disagree', () => {
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, commitments: [...setup!.commitments, loan] }, setupVersion)
    const seen = readRecords(paths, '2026-10')
    expect(seen.loans!.monthly_sen).toBe(7350)
    expect(seen.plan!.groups.installment).toBe(seen.loans!.monthly_sen)
    expect(loansFor(null, '2026-10', null)).toBeNull()
  })

  it('change what is left in the plan when a loan changes, with no other step', () => {
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, commitments: [...setup!.commitments, loan] }, setupVersion)
    const before = readRecords(paths, '2026-10')
    const next = before.setup!.commitments.map((c) => (c.id === loan.id ? { ...c, amount_rm: 100 } : c))
    saveSetup(paths, { ...before.setup!, commitments: next }, before.setupVersion)
    const after = readRecords(paths, '2026-10')
    expect(before.plan!.totals.balance_sen! - after.plan!.totals.balance_sen!).toBe(2650)
    expect(after.loans!.monthly_sen).toBe(10000)
  })

  it('mark Claude’s view older once a loan changes, but not when only the plan changes', () => {
    expect(readLoansView(paths, '2026-10')).toMatchObject({ outdated: false, problem: null })
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, everyday: [] }, setupVersion)
    expect(readLoansView(paths, '2026-10').outdated).toBe(false)
    const again = readRecords(paths, '2026-10')
    saveSetup(paths, { ...again.setup!, commitments: [...again.setup!.commitments, loan] }, again.setupVersion)
    expect(readLoansView(paths, '2026-10').outdated).toBe(true)
  })

  it('write the facts a review needs, with the months so far', () => {
    const { setup, setupVersion } = readRecords(paths, '2026-11')
    saveSetup(paths, { ...setup!, commitments: [...setup!.commitments, loan] }, setupVersion)
    const facts = writeLoansFacts(paths, NOW)
    expect(JSON.parse(readFileSync(paths.loansFacts, 'utf8')).based_on).toBe(facts.based_on)
    expect(facts.loans).toMatchObject({ count: 1, monthly_sen: 7350 })
    expect(facts.by_lender[0]).toMatchObject({ lender: 'Demo Lender', owed_sen: 7350 * 4 })
    expect(facts.history.length).toBeGreaterThan(0)
    expect(facts.bnpl.as_of).toBeTruthy()
  })
})
