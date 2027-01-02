/** Reads and adds to `money/event-guesses.json`. */
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { readJson, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { idSchema } from '../../core/schemas.ts'
import { withGuesses, type Guess } from './event-guesses.ts'

const guessesSchema = z.strictObject({
  schema_version: z.literal(1),
  entries: z.array(z.strictObject({ on: z.iso.date(), id: idSchema, date: z.iso.date(), cost_rm: z.number().nonnegative(), before_log: z.boolean().optional() })),
})

export const readGuesses = (paths: DataPaths): Guess[] | undefined => (existsSync(paths.eventGuesses) ? readJson(paths.eventGuesses, guessesSchema).entries : undefined)

/** Adds what changed. `create` is false where only a file already begun is kept up. */
export function logGuesses(paths: DataPaths, before: Parameters<typeof withGuesses>[1], after: Parameters<typeof withGuesses>[2], today: string, create = true) {
  const log = readGuesses(paths)
  if (!log && !create) return
  const next = withGuesses(log, before, after, today)
  if (log?.length !== next.length) writeJson(paths.eventGuesses, { schema_version: 1, entries: next })
}
