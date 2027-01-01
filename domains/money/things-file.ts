/** The things file as kept in the data folder. Only reads. */
import { readFileSync, lstatSync } from 'node:fs'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { thingsSchema, type Things } from './things-schemas.ts'

/** `value` is null when the file is there and cannot be read: it is shown as such, and never written over. */
export interface ThingsFile { value: Things | null; version: string | null }

export function readThingsFile(paths: DataPaths): ThingsFile {
  const found = lstatSync(paths.things, { throwIfNoEntry: false })
  if (!found) return { value: { schema_version: 1, things: [] }, version: null }
  try {
    if (!found.isFile()) throw new Error('Not a plain file.')
    return { value: readJson(paths.things, thingsSchema), version: sha256(readFileSync(paths.things)) }
  } catch {
    return { value: null, version: null }
  }
}
