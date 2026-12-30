/** The Split page: bills shared with friends, one file each. */
import { existsSync, lstatSync, rmSync } from 'node:fs'
import { parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { splitIdSchema, splitSchema } from '../../domains/money/schemas.ts'
import { ownName, readSplits, refreshSplitsFacts } from '../../domains/money/split-file.ts'
import type { SplitsData } from '../shared.ts'
import { RequestError, backUp, checkVersion, invalid, save } from './records.ts'

/** Also what keeps an id from being used as a path. */
function pathOf(paths: DataPaths, id: unknown): string {
  const checked = splitIdSchema.safeParse(id)
  if (!checked.success) throw new RequestError(400, 'That is not a bill of this app.')
  const path = paths.split(checked.data)
  if (existsSync(path) && !lstatSync(path).isFile()) throw new RequestError(400, 'That bill is not a plain file, so it is left alone.')
  return path
}

export const readSplitPage = (paths: DataPaths): SplitsData => ({ ...readSplits(paths), name: ownName(paths) })

/** `replace`: a copy brought in over a bill that is already here, so what it replaces is always kept in history/. */
export function saveSplit(paths: DataPaths, body: { value?: unknown; version?: unknown; replace?: unknown }, now = new Date()) {
  const bill = invalid(() => parseWith(splitSchema, body.value, 'This bill'))
  const version = save(paths, pathOf(paths, bill.id), bill, body.version, { always: body.replace === true })
  refreshSplitsFacts(paths, now)
  return { version }
}

/** Takes a bill away; the copy as it was last stays in the history folder. */
export function removeSplit(paths: DataPaths, body: { id?: unknown; version?: unknown }, now = new Date()): SplitsData {
  const path = pathOf(paths, body.id)
  checkVersion(path, body.version)
  backUp(paths, path, { always: true })
  rmSync(path, { force: true })
  refreshSplitsFacts(paths, now)
  return readSplitPage(paths)
}
