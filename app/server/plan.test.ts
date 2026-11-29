import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { preview, writePlanFacts } from '../../domains/money/pipeline.ts'
import { planOf, readPlanView } from './plan.ts'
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
