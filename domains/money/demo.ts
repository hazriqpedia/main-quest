/** Runs the real pipeline over the invented fixtures, in a throwaway folder. */
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { dataPaths } from '../../core/paths.ts'
import type { z } from 'zod'
import type { narrativeSchema } from '../../core/schemas.ts'
import { planBasis } from './plan-facts.ts'
import { close, draft, init } from './pipeline.ts'
import { readJson, writeJson } from '../../core/files.ts'
import { setupSchema, type ClosedMonth, type PlanView } from './schemas.ts'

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

/** Closes four months and returns the last. */
export function runDemo(target: string): ClosedMonth {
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
  const setup = readJson(paths.setup, setupSchema)
  writeJson(paths.planView, { ...PLAN_VIEW, based_on: planBasis(setup, '2026-10') })
  return closed.at(-1)!
}
