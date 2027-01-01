/** Runs the real pipeline over the invented fixtures, in a throwaway folder. */
import { writeDemoCoffee } from '../life/coffee-demo.ts'
import { writeDemoThings } from './things-demo.ts'
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { dataPaths } from '../../core/paths.ts'
import type { z } from 'zod'
import type { narrativeSchema } from '../../core/schemas.ts'
import { writeDemoLife } from '../life/demo.ts'
import { loansBasis } from './loans-facts.ts'
import { planBasis } from './plan-facts.ts'
import { close, draft, init, savings } from './pipeline.ts'
import { readJson, writeJson } from '../../core/files.ts'
import { accountsFileSchema, setupSchema, type ClosedMonth, type PlanView, type SavingsView, type Split } from './schemas.ts'

const FIXTURES = join(import.meta.dirname, '..', '..', 'fixtures', 'data')
/** Fixed, so the demo gives the same result on any day. */
const NOW = new Date(2026, 10, 1)

type Text = Omit<z.input<typeof narrativeSchema>, 'month' | 'based_on'>

const quiet: Text = {
  summary: 'Invented example text. A steady month: commitments paid and savings made.',
  going_well: ['Savings went in as planned.'],
  improve: ['Give the remaining unmatched merchant a category.'],
  watch: [],
  coming_up: [],
}

/** Stands in for what Claude writes during a real close. */
const NARRATIVES: Record<string, Text> = {
  '2026-07': quiet,
  '2026-08': quiet,
  '2026-09': quiet,
  '2026-10': {
    summary: 'Invented example text. Savings held up, but food rose well above its recent average.',
    going_well: [
      { title: 'Savings went in as planned', detail: 'The emergency fund got its monthly amount.' },
      'Money was left over after spending and saving.',
    ],
    improve: [{ title: 'Set a weekly limit for eating out', detail: 'Food is where this month differed most.' }],
    consider: [{ title: 'Put something aside for December', detail: 'Road tax and the year-end trip fall in the same month.' }],
    watch: ['Streaming is not marked paid. Check whether it was missed or just not logged.'],
    coming_up: ['Road tax and the year-end trip both fall in December.'],
    questions: ['Is the year-end trip booked yet, and what is still to pay for it?'],
  },
}

/** Stands in for what Claude writes in a plan review. */
const PLAN_VIEW: Omit<PlanView, 'based_on'> = {
  schema_version: 1,
  written_on: '2026-10-31',
  summary: 'Invented example text. The plan fits the pay, but it leans on food costing less than it has.',
  working: [{ title: 'Savings go in first', detail: 'RM 500.00 is set aside before anything everyday.' }],
  questioning: [{ title: 'Is RM 620.00 enough for food?', detail: 'Food rose well above its usual level in October.' }],
  tries: [{ title: 'Set a weekly food amount', gives: 'An earlier warning.', costs: 'A minute each week.' }],
  keep_going: 'Every month saved brings the emergency fund closer.',
  questions: ['Is the year-end trip part of this plan?'],
}

/** Stands in for what Claude writes in a savings review. */
const SAVINGS_VIEW: Omit<SavingsView, 'based_on'> = {
  schema_version: 1,
  written_on: '2026-10-31',
  summary: 'Invented example text. The emergency money is growing, and most of everything sits in one place.',
  points: [{ title: 'Finish the emergency money first', detail: 'It is the part you would need soonest.' }],
  spotlights: [{ title: 'Saving every month', detail: 'The plan has gone in each month since July.' }],
  well: [{ title: 'Nothing taken out', detail: 'No withdrawal is recorded.' }],
  ignored: [{ title: 'The gold has no price', detail: 'So it is missing from your total. Type today’s price.' }],
  accounts: [{ id: 'demo-fund', verdict: 'look', why: 'It was last checked a while ago.' }],
  options: [],
  questions: [],
}

/** Stands in for what Claude writes in a loans review. */
const LOANS_VIEW: Omit<PlanView, 'based_on'> = {
  schema_version: 1,
  written_on: '2026-10-31',
  summary: 'Invented example text. The loans are light for your pay and the last one ends in the new year.',
  working: [{ title: 'The load is small', detail: 'Loans take a small share of pay, well inside the light range.' }],
  questioning: [{ title: 'Where will the freed money go?', detail: 'When the last plan ends, that amount is free each month and has no job yet.' }],
  tries: [{ title: 'Name a job for the freed amount', gives: 'It does not melt into everyday spending.', costs: 'One decision before the last payment.' }],
  keep_going: 'Every plan cleared is a fixed cost gone for good.',
  questions: [],
}

/** Invented loans for the demo screens. Added after the months are closed, so no closed month changes. */
const DEMO_LOANS = [
  { id: 'phone-plan', name: 'Phone plan', kind: 'installment', amount_rm: 94.5, card_id: 'demo-card', lender: 'Demo Pay', started: '2026-06', ends: '2027-05', price_rm: 1040, active: true, variable: false },
  { id: 'laptop-plan', name: 'Laptop plan', kind: 'installment', amount_rm: 187.25, lender: 'Demo Pay', started: '2026-03', ends: '2027-08', active: true, variable: false },
  { id: 'chair-plan', name: 'Chair plan', kind: 'installment', amount_rm: 83.4, ends: '2026-12', active: true, variable: false },
  { id: 'desk-plan', name: 'Desk plan', kind: 'installment', amount_rm: 61.1, ends: '2026-08', active: true, variable: false },
] as const

const who = (...names: string[]) => names.map((name, i) => ({ id: `p${i + 1}`, name }))
/** One amount for each person, in order. 0 is not on the item. */
const dish = (id: string, name: string, ...amounts: number[]) => ({ id, name, splits: Object.fromEntries(amounts.flatMap((rm, i) => (rm ? [[`p${i + 1}`, rm]] : []))) })

/** Invented shared bills: one that adds up, one that does not yet, and one with eight people. */
const DEMO_SPLITS: Split[] = [
  {
    id: 'demo-lunch', name: 'Birthday lunch', date: '2026-09-19T04:00:00.000Z', friends: who('Sam', 'Mei', 'Ben'), tags: ['birthday'],
    receipts: [{ id: 'r1', name: 'Lunch', expectedTotal: 93.5, taxPercentage: 10, items: [dish('i1', 'Set lunch', 22, 22, 22), dish('i2', 'Cake', 7, 6, 6)] }],
  },
  {
    id: 'demo-dinner', name: 'Ipoh dinner', date: '2026-10-17T04:00:00.000Z', friends: who('Sam', 'Aina', 'Ben'), tags: ['ipoh'],
    receipts: [
      { id: 'r1', name: 'Dinner', expectedTotal: 108.9, taxPercentage: 10, items: [dish('i1', 'Grilled fish', 25, 25, 25), dish('i2', 'Murtabak', 10, 20, 0), dish('i3', 'Discount', -2, -2, -2)] },
      { id: 'r2', name: 'Dessert', expectedTotal: 28.5, taxPercentage: 0, items: [dish('i1', 'Cendol', 8, 8, 8)] },
    ],
  },
  {
    id: 'demo-beach', name: 'Beach weekend', date: '2026-10-04T04:00:00.000Z', friends: who('Sam', 'Aina', 'Ben', 'Mei', 'Raj', 'Lina', 'Omar', 'Tess'), tags: ['trip'],
    receipts: [
      { id: 'r1', name: 'Chalet', expectedTotal: 1296, taxPercentage: 0, items: [dish('i1', 'Two nights', 162, 162, 162, 162, 162, 162, 162, 162)] },
      { id: 'r2', name: 'Seafood', expectedTotal: 0, taxPercentage: 16, items: [dish('i1', 'Crab', 45, 45, 0, 45, 0, 45, 0, 0), dish('i2', 'Rice and greens', 9, 9, 9, 9, 9, 9, 9, 9), dish('i3', 'Coconuts', 0, 8, 8, 0, 8, 0, 8, 8)] },
    ],
  },
]

/** Closes four months and returns the last. With `loans`, the demo also owes a few invented ones. */
export function runDemo(target: string, options: { loans?: boolean; life?: boolean; splits?: boolean; coffee?: boolean; things?: boolean } = {}): ClosedMonth {
  // Never reads MAIN_QUEST_DATA: the folder removed here is only ever the demo's own.
  const paths = dataPaths(target)
  rmSync(paths.base, { recursive: true, force: true })
  cpSync(FIXTURES, paths.base, { recursive: true })
  init(paths)

  const closed = Object.entries(NARRATIVES).map(([month, text]) => {
    const { fingerprint } = draft(paths, month, NOW)
    writeJson(paths.narrative(month), { month, based_on: fingerprint, ...text })
    return close(paths, month, { now: NOW })
  })
  if (options.loans) {
    const plain = readJson(paths.setup, setupSchema)
    writeJson(paths.setup, { ...plain, commitments: [...plain.commitments, ...DEMO_LOANS] })
  }
  if (options.life) writeDemoLife(paths)
  if (options.splits) for (const bill of DEMO_SPLITS) writeJson(paths.split(bill.id), bill)
  if (options.coffee) writeDemoCoffee(paths)
  if (options.things) writeDemoThings(paths)
  const setup = readJson(paths.setup, setupSchema)
  writeJson(paths.planView, { ...PLAN_VIEW, based_on: planBasis(setup, '2026-10') })
  writeJson(paths.loansView, { ...LOANS_VIEW, based_on: loansBasis(setup, '2026-10') })
  // Two accounts in one place, so Savings has something to add up.
  const file = readJson(paths.accounts, accountsFileSchema)
  const spare = accountsFileSchema.shape.accounts.element.parse({
    id: 'demo-spare', name: 'Spare change', unit: 'RM', purpose: 'growing', provider: 'Demo bank',
    entries: [{ id: 'spare-1', date: '2026-06-18', type: 'check', amount: 320 }, { id: 'spare-2', date: '2026-10-19', type: 'check', amount: 365, added: 0 }],
  })
  writeJson(paths.accounts, { ...file, accounts: [...file.accounts.map((a) => (a.unit === 'RM' ? { ...a, provider: 'Demo bank' } : a)), ...(options.life ? [spare] : [])] })
  writeJson(paths.savingsView, { ...SAVINGS_VIEW, based_on: savings(paths, NOW).based_on })
  return closed.at(-1)!
}
