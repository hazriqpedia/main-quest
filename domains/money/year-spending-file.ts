/**
 * Reads the records for a year of buying. Belanja is used from the first day it was kept. Card statements
 * fill the time before, and any month without an export, so no day is ever counted from both.
 */
import { existsSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { addMonths, isMonth, lastDay, monthEnded } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { readBelanjaSync } from './belanja-sync.ts'
import { cardYear, spreadBuys, takenBack, unrecorded, type CardYear, type YearStatement } from './card-year.ts'
import { categorize } from './categorize.ts'
import { halfMonth, plannedIn, purchasesOf } from './habits-file.ts'
import { COUNT } from './loan-check.ts'
import { TAP, billCharges } from './regular.ts'
import { merchantRulesSchema, setupSchema, yearAnswersSchema, type ClosedMonth, type DraftMonth, type YearAnswers } from './schemas.ts'
import { readLines, statementsOf } from './statement-file.ts'
import { checkStatement, type Line, type StatementLines } from './statement.ts'
import { portrait, type Lens } from './year-portrait.ts'
import { spendingForReview, yearSpending, type Bought, type YearSpending } from './year-spending.ts'

const lastOf = (month: string) => `${month}-${String(lastDay(month)).padStart(2, '0')}`
const toSen = (rm: number) => Math.round(rm * 100)

/** Months with a Belanja export, oldest first. */
export function exportedMonths(paths: DataPaths): string[] {
  if (!existsSync(paths.rawBelanja)) return []
  return readdirSync(paths.rawBelanja).filter((name) => name.endsWith('.csv')).map((name) => basename(name, '.csv')).filter(isMonth).sort()
}

/** The statement paid in a month holds purchases of the month before too, so a year needs one month more. */
export const statementMonths = (year: number) => Array.from({ length: 13 }, (_, i) => addMonths(`${year}-01`, i))

export function loadYearSpending(paths: DataPaths, year: number, months: (DraftMonth | ClosedMonth)[], now = new Date()): YearSpending & {
  /** Statements attached but not used: not read yet, or their lines do not add up. */
  left_out: { month: string; card: string }[]
  /** The first day Belanja covers, if it covers any. */
  belanja_from: string | null
  /** The year's card statements side by side. Null when none is read. */
  cards: CardYear | null
  /** What it all says about the person. */
  about_you: Lens[]
  /** On a card in days Belanja covers, and not in Belanja: so the year's total is too low by about this much. */
  missing: { total_sen: number; months: { month: string; sen: number; count: number }[]; list: (Line & { card: string })[] } | null
} {
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const rules = existsSync(paths.merchantRules) ? readJson(paths.merchantRules, merchantRulesSchema).rules : []

  const purchases = purchasesOf(paths, months, setup.commitments)
  const half = halfMonth(purchases)
  const exported = exportedMonths(paths).filter((m) => purchases.some((p) => p.date.startsWith(m)))
  const reached = (month: string) => {
    const rows = purchases.filter((p) => p.date.startsWith(month)).map((p) => p.date).sort()
    const through = readSync(paths, month)
    // An export dropped in by hand says nothing of how far it goes: a month that has ended is taken as whole.
    return { from: month === half ? rows[0]! : `${month}-01`, to: through ?? (monthEnded(month, now) ? lastOf(month) : rows.at(-1)!) }
  }
  const belanja = exported.map((month) => ({ month, ...reached(month) }))
  const belanja_from = belanja[0]?.from ?? null
  /** Whether a day is Belanja's to tell. */
  const covered = (date: string) => belanja.some((m) => m.month === date.slice(0, 7) && m.from <= date)

  const bought: Bought[] = purchases
    .filter((p) => !p.commitmentId)
    .map((p) => ({ date: p.date, merchant: p.merchant, category: p.category, amountSen: p.amountSen, source: 'belanja', unmatched: p.unmatched }))

  const cards: { from: string; to: string }[] = []
  const read: { month: string; card_id: string; card: string; statement: StatementLines }[] = []
  const fees: { date: string; amount_sen: number }[] = []
  const left_out: { month: string; card: string }[] = []
  for (const month of new Set([...statementMonths(year - 1), ...statementMonths(year)])) {
    for (const card of setup.cards) {
      if (!existsSync(paths.statementPdf(month, card.id))) continue
      const statement = readLines(paths, month, card.id)
      if (!statement || !checkStatement({ statement, purchases: [], bills: [], entered_sen: null }).read_ok) {
        left_out.push({ month, card: card.name })
        continue
      }
      read.push({ month, card_id: card.id, card: card.name, statement })
      const dates = statement.lines.map((l) => l.date).sort()
      if (dates.length === 0) continue
      const open = datesBetween(dates[0]!, dates.at(-1)!).filter((d) => !covered(d))
      if (open.length) cards.push(...stretches(open))

      const back = takenBack(statement.lines)
      const charges = statement.lines.filter((l) => l.kind === 'purchase' && !back.has(l)).map((l) => ({ date: l.date, description: l.description, amount_sen: toSen(l.amount_rm) }))
      const bills = billCharges(charges, plannedIn(setup.commitments, month))
      const add = (date: string, description: string, amountSen: number) => {
        const merchant = description.replace(TAP, '')
        const row = categorize({ date, merchant, rawCategory: '', amountSen }, rules)
        if (!row.commitmentId) bought.push({ date, merchant, category: row.category, amountSen, source: 'card', unmatched: row.unmatched })
      }
      for (const c of charges) if (!covered(c.date) && !bills.has(c) && !COUNT.test(c.description)) add(c.date, c.description, c.amount_sen)
      for (const l of statement.lines) {
        if (l.kind === 'refund' && !back.has(l) && !covered(l.date)) add(l.date, l.description, toSen(l.amount_rm))
        if (l.kind === 'fee') fees.push({ date: l.date, amount_sen: toSen(l.amount_rm) })
      }
    }
  }

  const entered = months.flatMap((m) =>
    m.spending ? [{ month: m.month, ended: monthEnded(m.month, now), income_sen: m.spending.income_sen, bills_sen: m.spending.bills_sen, savings_sen: m.spending.savings_sen }] : [],
  )
  const spread: Bought[] = spreadBuys(read.map((r) => r.statement)).map((l) => {
    const row = categorize({ date: l.date, merchant: l.description.replace(TAP, ''), rawCategory: '', amountSen: toSen(l.amount_rm) }, rules)
    return { date: l.date, merchant: row.merchant, category: row.category, amountSen: row.amountSen, source: 'card' as const, unmatched: row.unmatched, instalments: l.instalments }
  })
  const { missing, others } = notInBelanja(paths, read, covered, (month) => plannedIn(setup.commitments, month))
  const statements: YearStatement[] = read.map((r) => ({ ...r, plan: plannedIn(setup.commitments, r.month), others_sen: others(r.month, r.card_id) }))
  const list = missing.filter((l) => l.date.startsWith(`${year}-`))
  const perMonth = [...new Set(list.map((l) => l.date.slice(0, 7)))].sort()
  const inYear = statements.filter((s) => s.month.startsWith(`${year}-`))
  const side = cardYear(year, statements)
  return {
    about_you: portrait({ year, bought: bought.filter((b) => b.date.startsWith(`${year}-`)), cards: side, statements: inYear, payday: setup.payday ?? null }),
    ...yearSpending({ year, today: now.toLocaleDateString('en-CA'), bought, spread, belanja, cards, entered, fees }),
    left_out,
    belanja_from,
    cards: side,
    missing: list.length === 0 ? null : {
      total_sen: list.reduce((sum, l) => sum + l.amount_sen, 0),
      months: perMonth.map((month) => ({ month, sen: list.filter((l) => l.date.startsWith(month)).reduce((sum, l) => sum + l.amount_sen, 0), count: list.filter((l) => l.date.startsWith(month)).length })),
      list,
    },
  }
}

/** The check of every statement read again as one: what is on a card and in no record, and friends' parts by statement. */
function notInBelanja(paths: DataPaths, read: { month: string; card_id: string; card: string; statement: StatementLines }[], covered: (date: string) => boolean, plan: (month: string) => ReturnType<typeof plannedIn>) {
  const charges: (Line & { card: string; from: string })[] = []
  const spare: Line[] = []
  const shares = new Map<string, number>()
  const share = (key: string, sen: number) => shares.set(key, (shares.get(key) ?? 0) + sen)
  for (const month of new Set(read.map((r) => r.month))) {
    for (const { card_id, card, check } of statementsOf(paths, month)) {
      const statement = read.find((r) => r.month === month && r.card_id === card_id)?.statement
      if (!check || !statement) continue
      const key = `${month} ${card_id}`
      const same = (a: Line, b: Line) => a.date === b.date && a.description === b.description && a.amount_sen === b.amount_sen
      const back = [...takenBack(statement.lines)].map((l) => ({ date: l.date, description: l.description, amount_sen: toSen(l.amount_rm) }))
      const planned = billCharges(check.not_recorded, plan(month))
      charges.push(...check.not_recorded.filter((l) => covered(l.date) && !planned.has(l) && !COUNT.test(l.description) && !back.some((b) => same(b, l))).map((l) => ({ ...l, card, from: key })))
      spare.push(...check.not_on_statement)
      share(key, check.others_sen)
    }
  }
  const found = unrecorded(charges, spare)
  for (const { line, sen } of found.others) share((line as (typeof charges)[number]).from, sen)
  return {
    missing: (found.missing as typeof charges).map(({ date, description, amount_sen, card }) => ({ date, description: description.replace(TAP, ''), amount_sen, card })),
    others: (month: string, card_id: string) => shares.get(`${month} ${card_id}`) ?? 0,
  }
}

function readSync(paths: DataPaths, month: string): string | null {
  try {
    return readBelanjaSync(paths, month)?.through ?? null
  } catch {
    // A broken sync note only costs how far the month is said to reach.
    return null
  }
}

function datesBetween(from: string, to: string): string[] {
  const dates: string[] = []
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = addMonths(month, 1)) {
    for (let day = 1; day <= lastDay(month); day++) dates.push(`${month}-${String(day).padStart(2, '0')}`)
  }
  return dates.filter((d) => d >= from && d <= to)
}

/** Days in order, joined where one follows the other. */
function stretches(dates: string[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = []
  const next = (date: string) => (date === lastOf(date.slice(0, 7)) ? `${addMonths(date.slice(0, 7), 1)}-01` : `${date.slice(0, 8)}${String(Number(date.slice(8)) + 1).padStart(2, '0')}`)
  for (const date of dates) {
    const last = out.at(-1)
    if (last && next(last.to) === date) last.to = date
    else out.push({ from: date, to: date })
  }
  return out
}

export function readYearAnswers(paths: DataPaths, year: number): YearAnswers {
  const path = paths.yearAnswers(year)
  if (!existsSync(path)) return { schema_version: 1, year, worth: [] }
  const file = readJson(path, yearAnswersSchema)
  if (file.year !== year) throw new Error(`${path} says it is for ${file.year}.`)
  return file
}

/** What the review also rests on. A running month is left out, or every sync would call the review old. */
export function reviewBasis(spending: YearSpending, answers: YearAnswers) {
  const whole = spending.months.filter((m) => m.cover === 'full').map((m) => [m.month, m.bought_sen])
  const worth = answers.worth.map((w) => [w.key, w.worth_it])
  return whole.length || worth.length ? { whole, worth } : null
}

/** The year of buying as Claude reads it, with what the user said about the big buys. Never the note. */
export const spendingFacts = ({ missing, cards, about_you, ...spending }: ReturnType<typeof loadYearSpending>, answers: YearAnswers) => ({
  ...spendingForReview(spending),
  cards,
  about_you,
  /** On a card and not in Belanja, so the figures are too low by about this much. */
  missing_from_belanja: missing && { total_sen: missing.total_sen, months: missing.months },
  worth_it: answers.worth.map(({ date, merchant, amount_sen, worth_it }) => ({ date, merchant, amount_sen, worth_it })),
})
