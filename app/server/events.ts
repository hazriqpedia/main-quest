/** Dated costs typed on Planning. Only the events of `goals.json` are written; its goals are left as they are. */
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { eventSchema, goalsFileSchema } from '../../core/schemas.ts'
import { readGuesses } from '../../domains/money/event-guesses-file.ts'
import { withGuesses } from '../../domains/money/event-guesses.ts'
import { HIDDEN_CHARACTERS } from '../../domains/money/schemas.ts'
import { invalid, save, versionOf } from './records.ts'

const NAME_MOST = 80
const NOTES_MOST = 500
const MOST = 200
const seen = (text: string) => !new RegExp(HIDDEN_CHARACTERS, 'u').test(text)

const typed = z
  .array(
    eventSchema.extend({
      name: z
        .string()
        .trim()
        .min(1, 'it needs a name')
        .max(NAME_MOST, `at most ${NAME_MOST} letters`)
        .refine(seen, 'it holds characters nobody can see'),
      notes: z.string().max(NOTES_MOST).refine(seen, 'it holds characters nobody can see').optional(),
    }),
  )
  .max(MOST, `at most ${MOST} dates`)
  .refine((events) => new Set(events.map((e) => e.id)).size === events.length, 'two dates share an id')

export function saveEvents(paths: DataPaths, value: unknown, version: unknown, now = new Date()) {
  const events = invalid(() => {
    const found = typed.safeParse(value)
    if (!found.success) throw new Error(`Dates and trips: ${found.error.issues[0]!.message}.`)
    return found.data
  })
  const before = existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema) : { schema_version: 1 as const, goals: [], events: [] }
  // Read first: a file that cannot be read stops the save rather than being started afresh.
  const log = readGuesses(paths)
  const removed = before.events.some((old) => !events.some((e) => e.id === old.id))
  const saved = save(paths, paths.goals, { ...before, events }, version, { always: removed })
  const guesses = withGuesses(log, before.events, events, now.toLocaleDateString('en-CA'))
  if (guesses.length !== log?.length) save(paths, paths.eventGuesses, { schema_version: 1, entries: guesses }, versionOf(paths.eventGuesses))
  return { version: saved, events }
}
