/** The Tax screen: a year's records, what is in them, what the rest of the records could add, and Claude's view. */
import { existsSync, readdirSync } from 'node:fs'
import { readJson, parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { statementsForYear } from '../../domains/money/statement-file.ts'
import { monthLogs } from '../../domains/money/pipeline.ts'
import { accountsFileSchema, setupSchema, taxFileSchema, taxViewSchema, type TaxFile } from '../../domains/money/schemas.ts'
import { foundIn, summarise } from '../../domains/money/tax.ts'
import { taxBasis } from '../../domains/money/tax-facts.ts'
import { TAX_SOURCES, catalogFor, filingFor } from '../../domains/money/tax-catalog.ts'
import type { PlanViewData, TaxData } from '../shared.ts'
import { RequestError, invalid, save, versionOf } from './records.ts'

const today = (now: Date) => now.toLocaleDateString('en-CA')

function checkYear(year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new RequestError(400, 'Give a year, like ?year=2026.')
}

const empty = (year: number): TaxFile => ({ schema_version: 1, year, entries: [] })

function readFile(paths: DataPaths, year: number): TaxFile {
  if (!existsSync(paths.tax(year))) return empty(year)
  const file = readJson(paths.tax(year), taxFileSchema)
  if (file.year !== year) throw new Error(`${paths.tax(year)} says it is for ${file.year}.`)
  return file
}

/** A view that cannot be read only hides itself; the screen still shows. */
function readView(paths: DataPaths, year: number, file: TaxFile): PlanViewData {
  const result: PlanViewData = { view: null, outdated: false, problem: null }
  if (!existsSync(paths.taxView(year))) return result
  try {
    const view = readJson(paths.taxView(year), taxViewSchema)
    if (view.year !== year) throw new Error(`${paths.taxView(year)} says it is for ${view.year}.`)
    result.view = view
    result.outdated = view.based_on !== taxBasis(year, file.entries, file.figures)
  } catch (error) {
    result.problem = (error as Error).message
  }
  return result
}

/** Every year worth showing: from a few years back, or the first year with records, to this one. */
function yearsShown(paths: DataPaths, thisYear: number): number[] {
  const withFiles = existsSync(paths.money)
    ? readdirSync(paths.money).flatMap((name) => (/^tax-(\d{4})\.json$/.exec(name) ? [Number(name.slice(4, 8))] : []))
    : []
  const first = Math.min(thisYear - 3, ...withFiles)
  return Array.from({ length: thisYear - first + 1 }, (_, i) => first + i)
}

export function readTax(paths: DataPaths, year: number, now = new Date()): TaxData {
  checkYear(year)
  const date = today(now)
  const file = readFile(paths, year)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
  const thisYear = Number(date.slice(0, 4))
  const before = readFile(paths, year - 1)
  return {
    year,
    version: versionOf(paths.tax(year)),
    entries: file.entries,
    figures: file.figures ?? [],
    dismissed: file.dismissed ?? [],
    last_year_entries: before.entries.length,
    last_year_filed: before.filed_on !== undefined,
    filed_on: file.filed_on ?? null,
    filing: filingFor(year),
    summary: summarise(year, file.entries, date, file.figures),
    found: foundIn({ year, dismissed: file.dismissed, entries: file.entries, setup, accounts, logs: monthLogs(paths), today: date, statements: statementsForYear(paths, year, setup.cards) }),
    view: readView(paths, year, file),
    years: yearsShown(paths, Math.max(thisYear, year)),
    now: thisYear,
    source: { ...TAX_SOURCES, list: catalogFor(year).source },
  }
}

export function saveTax(paths: DataPaths, year: number, value: unknown, version: unknown) {
  checkYear(year)
  const file = invalid(() => parseWith(taxFileSchema, value, 'Tax'))
  if (file.year !== year) throw new RequestError(400, `These records are for ${file.year}, not ${year}.`)
  return save(paths, paths.tax(year), file, version)
}

/** A short look at one year's tax records, for the Dashboard and Your year. Null when nothing is recorded or written. */
export function taxGlance(paths: DataPaths, year: number, now = new Date()) {
  const file = readFile(paths, year)
  const view = readView(paths, year, file)
  if (file.entries.length === 0 && !file.figures?.length && !view.view && !file.filed_on) return null
  const summary = summarise(year, file.entries, today(now), file.figures)
  return { year, summary, view, filed_on: file.filed_on ?? null }
}
