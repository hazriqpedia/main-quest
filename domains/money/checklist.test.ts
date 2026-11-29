import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeJson } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { checklistOf } from './checklist.ts'
import { preview } from './pipeline.ts'
import { logSchema, setupSchema } from './schemas.ts'

// All invented.
const setup = setupSchema.parse({
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 5000 }],
  savings_plan: [{ name: 'Rainy day', amount_rm: 1000 }],
  cards: [{ id: 'blue', name: 'Blue card' }, { id: 'red', name: 'Red card' }],
  commitments: [
    { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 1500 },
    { id: 'power', name: 'Power', kind: 'bill', amount_rm: 100, card_id: 'blue' },
    { id: 'water', name: 'Water', kind: 'bill', amount_rm: 30, variable: true },
  ].map((c) => ({ variable: false, active: true, ...c })),
})
const entry = (month: string, changes: object = {}) => logSchema.parse({ schema_version: 1, month, ...changes })

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-checklist-'))
  paths = dataPaths(root)
  writeJson(paths.setup, setup)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function checklist(changes: object, last: object | null = null) {
  const log = entry('2026-11', changes)
  writeJson(paths.log('2026-11'), log)
  let before = null
  if (last) {
    const lastLog = entry('2026-10', last)
    writeJson(paths.log('2026-10'), lastLog)
    before = { month: preview(paths, '2026-10'), log: lastLog }
  }
  return checklistOf({ month: preview(paths, '2026-11'), setup, log, last: before })
}

describe('this month’s totals', () => {
  it('counts what has an amount, ticked or not, and says how much is paid', () => {
    const result = checklist({ card_statements: [{ card_id: 'blue', amount_rm: 800 }], settled: ['rent'] })
    expect(result.income_sen).toBe(500000)
    expect(result.bank_bills).toEqual({ total_sen: 150000, paid_sen: 150000 })
    expect(result.cards).toEqual({ total_sen: 80000, paid_sen: 0, waiting: 1 })
    // Every bill however it is paid; water still waits for its amount.
    expect(result.all_bills).toMatchObject({ total_sen: 160000, bank_sen: 150000, card_sen: 10000, auto_sen: 0, waiting: 1, utilities_sen: 160000, other_sen: 0 })
    expect(result.out).toEqual({ total_sen: 230000, paid_sen: 150000 })
    expect(result.change).toEqual({ out_sen: null, cards_sen: null, bank_bills_sen: null, all_bills_sen: null, utilities_sen: null })
    // Rent is done; the card bill, one card, the saving and water remain, and so does the other card.
    expect(result.to_do).toMatchObject({ done: 1, no_amount: 2 })
    expect(result.to_do.total).toBe(6)
  })

  it('judges the saved share against the target', () => {
    expect(checklist({}).savings).toEqual({ total_sen: 100000, paid_sen: 0, pct: 20, target_pct: 20, status: 'met' })
  })

  it('splits the bills by what they are, leaving out a bill that is not a utility', () => {
    const commitments = [
      ...setup.commitments.map((c) => (c.id === 'rent' ? { ...c, utility: false } : c)),
      { id: 'sofa', name: 'Sofa', kind: 'installment' as const, amount_rm: 200, card_id: 'blue', variable: false, active: true },
    ]
    writeJson(paths.setup, { ...setup, commitments })
    const log = entry('2026-11', { amounts: { water: 30 } })
    writeJson(paths.log('2026-11'), log)
    const { all_bills } = checklistOf({ month: preview(paths, '2026-11'), setup: setupSchema.parse({ ...setup, commitments }), log, last: null })
    expect(all_bills).toMatchObject({ total_sen: 183000, utilities_sen: 13000, installments_sen: 20000, cover_sen: 0, other_sen: 150000, auto_sen: 20000 })
  })

  const statements = (blue: number) => [{ card_id: 'blue', amount_rm: blue }, { card_id: 'red', amount_rm: 50 }]

  it('says how much higher or lower than last month', () => {
    const result = checklist(
      { card_statements: statements(900), amounts: { water: 45 } },
      { card_statements: statements(700), amounts: { water: 25 } },
    )
    expect(result.change).toEqual({ out_sen: 22000, cards_sen: 20000, bank_bills_sen: 2000, all_bills_sen: 2000, utilities_sen: 2000 })
  })

  it('does not compare a figure that still waits for an amount', () => {
    const result = checklist({ card_statements: statements(900) }, { card_statements: statements(700), amounts: { water: 25 } })
    expect(result.change).toEqual({ out_sen: null, cards_sen: 20000, bank_bills_sen: null, all_bills_sen: null, utilities_sen: null })
  })
})
