/**
 * What Claude reads when it answers from the records: never the data folder itself, but a copy of the saved
 * records with the private parts hidden, made for one run and deleted after it.
 *
 * Only the app's own records (JSON and notes) are copied. A PDF, an export or any other kind of file is left
 * out wherever it lies, so a new kind of document is out until someone decides otherwise here.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { DataPaths } from '../../core/paths.ts'
import { hideInRecord, leaksInRecord } from '../../domains/money/redact.ts'
import { privateTerms } from './credit.ts'

const PREFIX = 'main-quest-masked-'
const RECORDS = /\.(json|md)$/i
/** Originals, what was read off a statement beside its lines, earlier copies of everything, the coffee and things records, and the shared bills as typed. What a review needs of the bills is in `money/splits.facts.json`, names included. */
const LEFT_OUT = /^(money\/raw|money\/statement-facts|history|money-splitter|coffee|things)(\/|$)/
/** The user's note to next year is sealed, from Claude too. */
const SEALED = /^money\/year-\d{4}\.json$/
/** Longer than any run may take. A copy this old was left by an app that was closed in the middle. */
const STALE_MS = 60 * 60_000

function clearStale() {
  for (const name of readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX))) {
    const folder = join(tmpdir(), name)
    try {
      if (Date.now() - statSync(folder).mtimeMs > STALE_MS) rmSync(folder, { recursive: true, force: true })
    } catch {
      // Already gone.
    }
  }
}

function copyMasked(from: string, to: string, terms: string[], inside = '') {
  for (const entry of readdirSync(join(from, inside), { withFileTypes: true })) {
    const path = inside ? `${inside}/${entry.name}` : entry.name
    if (entry.name.startsWith('.') || LEFT_OUT.test(path) || SEALED.test(path)) continue
    if (entry.isDirectory()) copyMasked(from, to, terms, path)
    // A link is neither, so nothing outside the folder is followed.
    else if (entry.isFile() && RECORDS.test(entry.name)) {
      const text = hideInRecord(readFileSync(join(from, path), 'utf8'), terms)
      if (leaksInRecord(text, terms).length) continue
      mkdirSync(dirname(join(to, path)), { recursive: true, mode: 0o700 })
      writeFileSync(join(to, path), text, { mode: 0o600 })
    }
  }
}

/** Runs `job` with the folder Claude may read and a way to hide the same things in what is said to it. */
export async function withMaskedCopy<T>(paths: DataPaths, job: (folder: string, mask: (text: string) => string) => Promise<T>): Promise<T> {
  clearStale()
  const terms = privateTerms(paths)
  // The real path: on a Mac the temp folder is a link, and Claude is held to the folder it starts in.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), PREFIX)))
  try {
    copyMasked(paths.base, folder, terms)
    return await job(folder, (text) => hideInRecord(text, terms))
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
