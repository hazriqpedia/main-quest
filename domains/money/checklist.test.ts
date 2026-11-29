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
  return checklistOf({ month: preview(paths, '2026-11'), setup, log, last: last && entry('2026-10', last) })
}

describe('this month’s totals', () => {
  it('counts what has an amount, ticked or not, and says how much is paid', () => {
    const result = checklist({ card_statements: [{ card_id: 'blue', amount_rm: 800 }], settled: ['rent'] })
    expect(result.income_sen).toBe(500000)
    expect(result.bank_bills).toEqual({ total_sen: 150000, paid_sen: 150000 })
    expect(result.cards).toEqual({ total_sen: 80000, paid_sen: 0, waiting: 1, last_month_sen: null })
    expect(result.out).toEqual({ total_sen: 230000, paid_sen: 150000 })
    expect(result.on_card_sen).toBe(10000)
    // Rent is done; the card bill, one card, the saving and water remain, and so does the other card.
    expect(result.to_do).toMatchObject({ done: 1, no_amount: 2 })
    expect(result.to_do.total).toBe(6)
  })

  it('judges the saved share against the target, and compares the cards with last month', () => {
    const result = checklist({}, { card_statements: [{ card_id: 'blue', amount_rm: 700 }, { card_id: 'red', amount_rm: 50 }] })
    expect(result.savings).toEqual({ total_sen: 100000, paid_sen: 0, pct: 20, target_pct: 20, status: 'met' })
    expect(result.cards.last_month_sen).toBe(75000)
  })
})
