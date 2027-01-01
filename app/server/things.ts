/** The Things page: what is to be bought and what is owned. Never part of spending, and Claude does not read it. */
import { lstatSync } from 'node:fs'
import { parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { readThingsFile, type ThingsFile } from '../../domains/money/things-file.ts'
import { thingsSchema } from '../../domains/money/things-schemas.ts'
import { RequestError, invalid, save } from './records.ts'

export const readThings = (paths: DataPaths): ThingsFile => readThingsFile(paths)

export function saveThings(paths: DataPaths, body: { value?: unknown; version?: unknown }, now = new Date()) {
  const file = invalid(() => parseWith(thingsSchema, body.value, 'These things'))
  const today = now.toLocaleDateString('en-CA')
  const days = file.things.flatMap((t) => [t.added_on, t.bought_on, t.ended_on, t.priced_on])
  if (days.some((day) => day !== undefined && day > today)) throw new RequestError(400, 'A day is still to come. Choose today or earlier.')
  const found = lstatSync(paths.things, { throwIfNoEntry: false })
  if (found && !found.isFile()) throw new RequestError(400, 'That is not a plain file, so it is left alone.')
  // Taking a thing away must keep the copy before it.
  const kept = new Set(file.things.map((t) => t.id))
  const before = readThingsFile(paths).value
  const loses = before?.things.some((t) => !kept.has(t.id)) ?? false
  return { version: save(paths, paths.things, file, body.version, { always: loses }) }
}
