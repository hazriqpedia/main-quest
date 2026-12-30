/** The bills split with friends, as kept in the data folder, and the facts file worked out from them. */
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, sha256, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { profileSchema } from '../../core/schemas.ts'
import { splitSchema, type Split } from './schemas.ts'
import { billDay, splitsFacts } from './split.ts'

export interface SplitFiles {
  bills: { bill: Split; version: string }[]
  /** Files left out, by name: broken, a link, or not named after the bill inside. Never written over. */
  unreadable: string[]
}

export function readSplits(paths: DataPaths): SplitFiles {
  const found: SplitFiles = { bills: [], unreadable: [] }
  if (!existsSync(paths.splits)) return found
  for (const name of readdirSync(paths.splits).filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort()) {
    const path = join(paths.splits, name)
    try {
      if (!lstatSync(path).isFile()) throw new Error('Not a plain file.')
      const bill = readJson(path, splitSchema)
      if (`${bill.id}.json` !== name) throw new Error('Named after another bill.')
      found.bills.push({ bill, version: sha256(readFileSync(path)) })
    } catch {
      found.unreadable.push(name)
    }
  }
  return found
}

/** The name the user gave in Setup, to know which person on a bill is them. */
export function ownName(paths: DataPaths): string | null {
  try {
    return readJson(paths.profile, profileSchema).about.name ?? null
  } catch {
    return null
  }
}

/** Rewritten after every change and before every review, so a deleted bill does not stay readable in it. */
export function writeSplitsFacts(paths: DataPaths, now = new Date()) {
  const { bills, unreadable } = readSplits(paths)
  // Nothing was ever split here: no empty file for Claude to wonder about.
  if (!bills.length && !unreadable.length && !existsSync(paths.splitsFacts)) return null
  const facts = splitsFacts({ bills: bills.map((b) => b.bill), name: ownName(paths), unreadable: unreadable.length, today: billDay({ date: now.toISOString() }) })
  writeJson(paths.splitsFacts, facts)
  return facts
}

/** The same, beside work that must not stop for it. Facts that could not be renewed are taken away: old ones could name a deleted bill. */
export function refreshSplitsFacts(paths: DataPaths, now = new Date()) {
  try {
    writeSplitsFacts(paths, now)
  } catch {
    rmSync(paths.splitsFacts, { force: true })
  }
}
