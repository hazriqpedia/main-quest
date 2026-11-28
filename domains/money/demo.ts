/** Runs the real pipeline over the invented fixtures, in a throwaway folder. */
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { writeJson } from '../../core/files.ts'
import { dataPaths } from '../../core/paths.ts'
import type { Narrative } from '../../core/schemas.ts'
import { close, draft, init } from './pipeline.ts'
import type { ClosedMonth } from './schemas.ts'

const FIXTURES = join(import.meta.dirname, '..', '..', 'fixtures', 'data')
/** Fixed, so the demo gives the same result on any day. */
const NOW = new Date(2026, 10, 1)

type Text = Omit<Narrative, 'month' | 'based_on'>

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
    going_well: ['Savings went in as planned.', 'Money was left over after spending and saving.'],
    improve: ['Set a weekly limit for eating out.'],
    watch: ['Streaming is not marked paid. Check whether it was missed or just not logged.'],
    coming_up: ['Road tax and the year-end trip both fall in December.'],
  },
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
  return closed.at(-1)!
}
