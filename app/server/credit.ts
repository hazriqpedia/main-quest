/**
 * The Credit screen: the credit reports the user has bought, as figures only. The PDF of each is kept as
 * received (it holds a name, an IC number and an address) and is opened only once, when it is read.
 * Nothing here opens it, and nothing identifying is ever stored in the records.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readJson, parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { creditBasis, creditFacts, reportProblems } from '../../domains/money/credit.ts'
import { writeCreditFacts } from '../../domains/money/pipeline.ts'
import { creditFileSchema, creditViewSchema, setupSchema, type CreditFile } from '../../domains/money/schemas.ts'
import type { CreditData, CreditViewData, CreditYear } from '../shared.ts'
import { RequestError, invalid, save, versionOf } from './records.ts'

const today = (now: Date) => now.toLocaleDateString('en-CA')
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const empty = (): CreditFile => ({ schema_version: 1, reports: [] })

export function checkDate(date: unknown): string {
  if (typeof date !== 'string' || !DATE.test(date)) throw new RequestError(400, 'Give the date of the report, like 2026-12-10.')
  return date
}

function readFile(paths: DataPaths): CreditFile {
  return existsSync(paths.credit) ? readJson(paths.credit, creditFileSchema) : empty()
}

/** A view that cannot be read only hides itself; the screen still shows. */
function readView(paths: DataPaths, file: CreditFile): CreditViewData {
  const result: CreditViewData = { view: null, outdated: false, problem: null }
  if (!existsSync(paths.creditView)) return result
  try {
    result.view = readJson(paths.creditView, creditViewSchema)
    result.outdated = result.view.based_on !== creditBasis(file.reports)
  } catch (error) {
    result.problem = (error as Error).message
  }
  return result
}

/** Dates of the reports attached as PDFs, which is all this ever lists of them: their names, never their contents. */
function attachedDates(paths: DataPaths): string[] {
  const folder = dirname(paths.creditPdf('2000-01-01'))
  if (!existsSync(folder)) return []
  return readdirSync(folder).flatMap((name) => {
    const found = /^ctos-(\d{4}-\d{2}-\d{2})\.pdf$/.exec(name)?.[1]
    return found ? [found] : []
  })
}

export function readCredit(paths: DataPaths, now = new Date()): CreditData {
  const file = readFile(paths)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const read = new Set(file.reports.map((r) => r.report_date))
  return {
    version: versionOf(paths.credit),
    reports: file.reports.map((r) => ({ ...r, problems: reportProblems(r), pdf: existsSync(paths.creditPdf(r.report_date)) })),
    // Attached and not read yet.
    waiting: attachedDates(paths).filter((d) => !read.has(d)),
    facts: creditFacts({ today: today(now), reports: file.reports, setup }),
    view: readView(paths, file),
  }
}

/** What the user confirmed or removed. A report that does not add up cannot be confirmed: read it again. */
export function saveCredit(paths: DataPaths, value: unknown, version: unknown, now = new Date()) {
  const file = invalid(() => parseWith(creditFileSchema, value, 'Credit'))
  const bad = file.reports.find((r) => r.confirmed && reportProblems(r).length > 0)
  if (bad) throw new RequestError(400, `The report of ${bad.report_date} does not add up, so it cannot be confirmed. Read it again.`)
  const next = save(paths, paths.credit, { ...file, reports: [...file.reports].sort((a, b) => a.report_date.localeCompare(b.report_date)) }, version)
  // Ask Claude and the coach read the facts file, so it is kept as current as the confirmed reports.
  writeCreditFacts(paths, now)
  return next
}

/** A report kept as it was received. Reading it happens when the user asks. */
export function saveCreditPdf(paths: DataPaths, date: unknown, pdf: unknown) {
  const day = checkDate(date)
  if (typeof pdf !== 'string' || pdf === '') throw new RequestError(400, 'The file is empty.')
  const bytes = Buffer.from(pdf, 'base64')
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new RequestError(400, 'That is not a PDF file.')
  if (bytes.includes('/Encrypt')) {
    throw new RequestError(400, 'This PDF has a password. Open it in Preview, choose File, Export, leave Encrypt unticked, and attach that copy.')
  }
  const path = paths.creditPdf(day)
  // A different report for a day that already has one is refused: the first stays as it was received.
  if (existsSync(path)) throw new RequestError(409, `A report for ${day} is already attached.`)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.tmp`, bytes)
  renameSync(`${path}.tmp`, path)
}

/** A short look at the latest report, for the Dashboard and Your year. Null when none is confirmed. */
export function creditGlance(paths: DataPaths, now = new Date()) {
  const file = readFile(paths)
  const facts = creditFacts({ today: today(now), reports: file.reports, setup: null })
  if (!facts.latest) return null
  return { latest: facts.latest, change: facts.change, age_months: facts.age_months, new_report_due: facts.new_report_due, view: readView(paths, file) }
}

/** The report bought in a calendar year (the last, if there are two), beside the one before it, for Your year. Null when none. */
export function creditOfYear(paths: DataPaths, year: number, now = new Date()): CreditYear | null {
  const file = readFile(paths)
  const { trend } = creditFacts({ today: today(now), reports: file.reports, setup: null })
  const at = trend.findLastIndex((t) => t.date.startsWith(`${year}-`))
  const line = trend[at]
  if (!line) return null
  const before = trend[at - 1] ?? null
  // Claude's summary is of the latest reports, so it is only shown beside the latest.
  const view = at === trend.length - 1 ? readView(paths, file) : null
  return {
    date: line.date,
    score: line.score,
    band: line.band,
    outstanding_sen: line.outstanding_sen,
    card_use_pct: line.card_use_pct,
    since: before ? { date: before.date, score: line.score - before.score, outstanding_sen: line.outstanding_sen - before.outstanding_sen } : null,
    summary: view?.view?.summary ?? null,
  }
}

/** Takes away a report that was attached and not read (a wrong date, say). A report already read keeps its file. */
export function removeCreditPdf(paths: DataPaths, date: unknown) {
  const day = checkDate(date)
  if (readFile(paths).reports.some((r) => r.report_date === day)) throw new RequestError(409, `The report of ${day} has been read. Remove it from the list first.`)
  rmSync(paths.creditPdf(day), { force: true })
}

/** A line that starts so is hidden from Claude but not looked for by the git guard: for a name that is public in the repo anyway. */
const CLAUDE_ONLY = /^claude only:\s*/i

/** The words the user keeps private, one a line in `private-terms.txt` in the data folder. */
export function privateTerms(paths: DataPaths): string[] {
  const file = join(paths.base, 'private-terms.txt')
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map((line) => line.replace(CLAUDE_ONLY, '')).filter(Boolean)
}

/** Whether any of these words holds a term the user keeps private. */
export function findPrivate(paths: DataPaths, words: string[]): boolean {
  const terms = privateTerms(paths).map((term) => term.toLowerCase())
  const text = words.join('\n').toLowerCase()
  return terms.some((term) => text.includes(term))
}
