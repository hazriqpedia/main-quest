/** Finance › Year: what was bought in a year, Claude's view of it, the user's own word on it, and what could still be filled in. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { addMonths, monthEnded, startYear } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { readBelanjaSync } from '../../domains/money/belanja-sync.ts'
import { closedMonths, yearBuying } from '../../domains/money/pipeline.ts'
import { setupSchema, yearAnswersSchema, type YearAnswers } from '../../domains/money/schemas.ts'
import { yearScoreView } from '../../domains/money/score.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import { exportedMonths, readYearAnswers, statementMonths } from '../../domains/money/year-spending-file.ts'
import { yearForReview } from '../../domains/money/year.ts'
import type { FunLine, MoneyYearData } from '../shared.ts'
import { loadMonths, yearCard } from './dashboardData.ts'
import { RequestError, invalid, save, versionOf } from './records.ts'

/** Before this there is nothing to fetch, and nobody keeps statements for longer. */
const YEARS_BACK = 1

function checkYear(year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new RequestError(400, 'Give a year, like ?year=2026.')
}

/** From last year, or the first year with anything in it, to this one. */
function yearsShown(paths: DataPaths, thisYear: number): number[] {
  const statements = join(paths.money, 'statements')
  const names = [...exportedMonths(paths), ...closedMonths(paths).map((m) => m.month), ...(existsSync(statements) ? readdirSync(statements) : [])]
  const first = Math.min(thisYear - YEARS_BACK, ...names.map((name) => Number(name.slice(0, 4))).filter((y) => y >= 2000))
  return Array.from({ length: thisYear - first + 1 }, (_, i) => first + i)
}

/** A sync that found nothing: asking again would only find nothing again. */
function foundEmpty(paths: DataPaths, month: string): boolean {
  try {
    return readBelanjaSync(paths, month)?.entries === 0
  } catch {
    return false
  }
}

export function readMoneyYear(paths: DataPaths, year: number, now = new Date()): MoneyYearData {
  checkYear(year)
  const today = now.toLocaleDateString('en-CA')
  const thisYear = Number(today.slice(0, 4))
  const { months, scores, rules_version, problems } = loadMonths(paths, now)
  const { spending, answers, basis } = yearBuying(paths, year, now, months)
  const facts = yearForReview(year, closedMonths(paths), basis)
  const card = facts.enough ? yearCard(paths, facts, problems) : null

  // Belanja, from the newest missing month back. Months after recording began come first, so a gap is found too.
  const exported = new Set(exportedMonths(paths))
  const ended = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-12`, -i)).filter((m) => monthEnded(m, now))
  const missing = ended.filter((m) => !exported.has(m))
  // Once a month before the first one held came back empty, nothing older is asked for.
  const start = spending.belanja_from?.slice(0, 7)
  const lookBack = start ? Array.from({ length: 12 }, (_, i) => addMonths(start, -1 - i)) : ended
  const nothingBefore = lookBack.find((m) => foundEmpty(paths, m))
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null

  // Statements only help before Belanja began.
  const before = spending.belanja_from
  const wanted = statementMonths(year).filter((m) => m <= today.slice(0, 7) && (before === null || m <= before.slice(0, 7)) && before !== `${year}-01-01`)

  const { about_you, ...bought } = spending
  const quipOf = (a: { id: string; text: string }) => card?.view?.fun.find((f) => f.id === a.id && f.about === a.text)?.quip
  const earlier = today >= `${year}-12-01` ? noteFrom(paths, year - 1) : null
  return {
    year,
    today,
    now: thisYear,
    years: yearsShown(paths, Math.max(thisYear, year)),
    about_you: about_you.map((lens) => ({ ...lens, traits: lens.traits.map((t) => (quipOf(t) ? { ...t, quip: quipOf(t)! } : t)) })),
    spending: {
      ...bought,
      awards: spending.awards.map((a): FunLine => (quipOf(a) ? { ...a, quip: quipOf(a)! } : a)),
    },
    on_review: months.filter((m) => m.month.startsWith(`${year}-`)).map((m) => m.month),
    card,
    score: facts.enough ? yearScoreView(year, Object.values(scores).map((v) => v.score)) : null,
    rules_version,
    version: versionOf(paths.yearAnswers(year)),
    worth: Object.fromEntries(answers.worth.map((w) => [w.key, w.worth_it])),
    note: {
      from_last_year: earlier,
      sealed_on: answers.note?.written_on ?? null,
      can_write: startYear(today) === year + 1,
    },
    fill: {
      belanja: missing.filter((m) => !nothingBefore || m > nothingBefore),
      statements: setup ? wanted.map((month) => ({ month, cards: statementsOf(paths, month) })) : [],
    },
    problems,
  }
}

function noteFrom(paths: DataPaths, year: number): MoneyYearData['note']['from_last_year'] {
  try {
    const note = readYearAnswers(paths, year).note
    return note ? { year, ...note } : null
  } catch {
    // Last year's file is reported on last year's page.
    return null
  }
}

/** One answer at a time. What was bought is taken from the records, never from the browser. */
export function saveMoneyYear(paths: DataPaths, year: number, body: Record<string, unknown>, now = new Date()): string {
  checkYear(year)
  const file = readYearAnswers(paths, year)
  const on = now.toLocaleDateString('en-CA')
  const next: YearAnswers = { ...file, worth: [...file.worth] }

  if ('worth' in body) {
    const { key, worth_it } = (body.worth ?? {}) as { key?: unknown; worth_it?: unknown }
    if (typeof key !== 'string' || (worth_it !== null && typeof worth_it !== 'boolean')) throw new RequestError(400, 'Say which purchase, and whether it was worth it.')
    next.worth = next.worth.filter((w) => w.key !== key)
    if (worth_it !== null) {
      const buy = yearBuying(paths, year, now).spending.biggest.find((b) => b.key === key)
      if (!buy) throw new RequestError(409, 'That purchase has changed. Reload to see it as it is now.')
      next.worth.push({ key, date: buy.date, merchant: buy.merchant, amount_sen: buy.amount_sen, worth_it, on })
    }
  } else if ('note' in body) {
    if (startYear(on) !== year + 1) throw new RequestError(409, `The note is written in December ${year} or the January after.`)
    if (typeof body.note !== 'string') throw new RequestError(400, 'Write the note first.')
    if (body.note.trim()) next.note = { text: body.note, written_on: on }
    else delete next.note
  } else {
    throw new RequestError(400, 'Nothing to save.')
  }
  return save(paths, paths.yearAnswers(year), invalid(() => yearAnswersSchema.parse(next)), body.version)!
}
