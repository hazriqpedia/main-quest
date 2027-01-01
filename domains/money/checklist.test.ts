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
    expect(result.bank_bills).toEqual({ total_sen: 150000, paid_sen: 150000, waiting: 1 })
    expect(result.cards).toEqual({ total_sen: 80000, paid_sen: 0, waiting: 1 })
    // Utilities however they are paid; water still waits for its amount.
    expect(result.bills).toEqual({ total_sen: 160000, waiting: 1 })
    expect(result.out).toEqual({ total_sen: 230000, paid_sen: 150000 })
    expect(result.change).toEqual({ out_sen: null, cards_sen: null, bank_bills_sen: null, bills_sen: null })
    // Rent is done; the card bill, one card, the saving and water remain, and so does the other card.
    expect(result.to_do).toMatchObject({ done: 1, no_amount: 2 })
    expect(result.to_do.total).toBe(6)
  })

  it('judges the saved share against the target', () => {
    expect(checklist({}).savings).toEqual({ total_sen: 100000, paid_sen: 0, pct: 20, target_pct: 20, status: 'met', short_sen: 0 })
  })

  it('says what more would reach the savings target', () => {
    const { savings } = checklist({ savings: [{ name: 'Rainy day', amount_rm: 700 }] })
    expect(savings).toMatchObject({ pct: 14, status: 'far', short_sen: 30000 })
  })

  it('says how far money out is above money in, and nothing when it is not', () => {
    const blue = (amount_rm: number) => checklist({ card_statements: [{ card_id: 'blue', amount_rm }] }).over_sen
    // Rent is 1,500 of the 5,000 that comes in.
    expect(blue(3600)).toBe(10000)
    expect(blue(3500)).toBeNull()
    expect(blue(900)).toBeNull()
    expect(checklist({ salary: { received: false }, card_statements: [{ card_id: 'blue', amount_rm: 900 }] }).over_sen).toBeNull()
  })

  it('counts only utilities as bills: no installments, and nothing marked otherwise', () => {
    const commitments = [
      ...setup.commitments.map((c) => (c.id === 'rent' ? { ...c, utility: false } : c)),
      { id: 'sofa', name: 'Sofa', kind: 'installment' as const, amount_rm: 200, card_id: 'blue', variable: false, active: true },
    ]
    writeJson(paths.setup, { ...setup, commitments })
    const log = entry('2026-11', { amounts: { water: 30 } })
    writeJson(paths.log('2026-11'), log)
    const { bills } = checklistOf({ month: preview(paths, '2026-11'), setup: setupSchema.parse({ ...setup, commitments }), log, last: null })
    expect(bills).toEqual({ total_sen: 13000, waiting: 0 })
  })

  const statements = (blue: number) => [{ card_id: 'blue', amount_rm: blue }, { card_id: 'red', amount_rm: 50 }]

  it('says how much higher or lower than last month', () => {
    const result = checklist(
      { card_statements: statements(900), amounts: { water: 45 } },
      { card_statements: statements(700), amounts: { water: 25 } },
    )
    expect(result.change).toEqual({ out_sen: 22000, cards_sen: 20000, bank_bills_sen: 2000, bills_sen: 2000 })
  })

  it('does not compare a figure that still waits for an amount', () => {
    const result = checklist({ card_statements: statements(900) }, { card_statements: statements(700), amounts: { water: 25 } })
    expect(result.change).toEqual({ out_sen: null, cards_sen: 20000, bank_bills_sen: null, bills_sen: null })
  })
})
