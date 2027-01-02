/** The statements attached to a month, whether each has been read, and what the check found. */
import { amountFor } from './assemble.ts'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { addMonths } from '../../core/month.ts'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { categorize } from './categorize.ts'
import { parseBelanja } from './parse.ts'
import { regularPayments, type ReadStatement, type RegularPayments } from './regular.ts'
import { logSchema, merchantRulesSchema, setupSchema } from './schemas.ts'
import type { PaidStatement } from './plan-facts.ts'
import type { LastStatement } from './plan.ts'
import { statementFactsSchema, type StatementFacts } from './statement-facts.ts'
import { followOf, type StatementFollow } from './statement-follow.ts'
import { chargedSen, checkStatement, checkStatements, statementLinesSchema, type StatementCheck, type StatementInput, type StatementLines } from './statement.ts'

export interface CardStatement {
  card_id: string
  card: string
  attached: boolean
  /** The day the file was added. Null when none is attached. */
  attached_on: string | null
  /** Null until the attached file has been read in a money review. */
  check: StatementCheck | null
  problem: string | null
  /** Its own dates, once read on this Mac. Null when they were not read, or not found in it. */
  dates: { statement: string; due: string } | null
  /** False when it can still be read for its dates and instalments. */
  facts_read: boolean
}

const toSen = (rm: number) => Math.round(rm * 100)

/** Purchases from the exports around a statement: it usually covers the month before. */
function purchasesAround(paths: DataPaths, month: string) {
  const rules = existsSync(paths.merchantRules) ? readJson(paths.merchantRules, merchantRulesSchema).rules : []
  return [addMonths(month, -2), addMonths(month, -1), month].flatMap((m) =>
    existsSync(paths.csv(m))
      ? parseBelanja(readFileSync(paths.csv(m), 'utf8'))
          .filter((p) => p.date.startsWith(`${m}-`))
          .map((p) => categorize(p, rules))
      : [],
  )
}

/** A broken entry for the month before is reported where that month is read, and only costs a match here. */
function amountsBefore(paths: DataPaths, month: string): Record<string, number> {
  const path = paths.log(addMonths(month, -1))
  try {
    return existsSync(path) ? readJson(path, logSchema).amounts : {}
  } catch {
    return {}
  }
}

export function statementsOf(paths: DataPaths, month: string): CardStatement[] {
  if (!existsSync(paths.setup)) return []
  const setup = readJson(paths.setup, setupSchema)
  const log = existsSync(paths.log(month)) ? readJson(paths.log(month), logSchema) : null

  // A bill whose amount changes is known by what was typed for it. The statement covers about the month before.
  const typed = [amountsBefore(paths, month), log?.amounts ?? {}]

  const ready: { result: CardStatement; input: StatementInput }[] = []
  const results = setup.cards.map(({ id, name }) => {
    const pdf = paths.statementPdf(month, id)
    const attached = existsSync(pdf)
    const result: CardStatement = {
      card_id: id,
      card: name,
      attached,
      attached_on: attached ? statSync(pdf).mtime.toLocaleDateString('en-CA') : null,
      check: null,
      problem: null,
      dates: null,
      facts_read: false,
    }
    const facts = attached ? readFacts(paths, month, id) : null
    if (facts) {
      result.facts_read = true
      if (facts.statement_date && facts.due_date) result.dates = { statement: facts.statement_date, due: facts.due_date }
    }
    const read = paths.statementLines(month, id)
    if (!result.attached || !existsSync(read)) return result
    try {
      const statement = readJson(read, statementLinesSchema)
      // A new file has not been read yet.
      if (statement.source_sha !== sha256(readFileSync(pdf))) return result
      const entered = log?.card_statements.find((s) => s.card_id === id)?.amount_rm
      const bills = setup.commitments.filter((c) => c.card_id === id && c.active).map((c) => ({
        name: c.name,
        amount_sen: toSen(amountFor(c, month)),
        variable: c.variable,
        typed_sen: typed.flatMap((amounts) => (amounts[c.id] === undefined ? [] : [toSen(amounts[c.id]!)])),
      }))
      ready.push({ result, input: { statement, bills, entered_sen: entered === undefined ? null : toSen(entered) } })
    } catch (error) {
      result.problem = (error as Error).message
    }
    return result
  })
  if (ready.length) {
    try {
      const checks = checkStatements(ready.map((r) => r.input), purchasesAround(paths, month))
      ready.forEach((r, i) => (r.result.check = checks[i]!))
    } catch (error) {
      for (const r of ready) r.result.problem = (error as Error).message
    }
  }
  return results
}

/** How far back to look for a card's last statement. */
const LOOK_BACK = 6

/** The bank's lines for a month's attached statement, if read and still the same file. */
export function readLines(paths: DataPaths, month: string, card: string) {
  const pdf = paths.statementPdf(month, card)
  const read = paths.statementLines(month, card)
  if (!existsSync(pdf) || !existsSync(read)) return null
  try {
    const statement = readJson(read, statementLinesSchema)
    return statement.source_sha === sha256(readFileSync(pdf)) ? statement : null
  } catch {
    return null
  }
}

/** What was read beside the lines, if it is still the same file. */
export function readFacts(paths: DataPaths, month: string, card: string): StatementFacts | null {
  const pdf = paths.statementPdf(month, card)
  const path = paths.statementFacts(month, card)
  if (!existsSync(pdf) || !existsSync(path)) return null
  try {
    const facts = readJson(path, statementFactsSchema)
    return facts.source_sha === sha256(readFileSync(pdf)) ? facts : null
  } catch {
    return null
  }
}

/** The day each card's statement for a month must be paid, as printed on it. */
export function printedDue(paths: DataPaths, month: string, cards: { id: string }[]): Record<string, string> {
  return Object.fromEntries(cards.flatMap(({ id }) => {
    const due = readFacts(paths, month, id)?.due_date
    return due ? [[id, due]] : []
  }))
}

/** Each of the month's read statements held against the one before it. One that does not add up says nothing. */
export function followsOf(paths: DataPaths, month: string): StatementFollow[] {
  if (!existsSync(paths.setup)) return []
  const setup = readJson(paths.setup, setupSchema)
  const adds = (lines: StatementLines | null) => (lines && checkStatement({ statement: lines, purchases: [], bills: [], entered_sen: null }).read_ok ? lines : null)
  return setup.cards.flatMap(({ id }) => {
    const statement = adds(readLines(paths, month, id))
    if (!statement) return []
    const earlier = Array.from({ length: LOOK_BACK + 1 }, (_, i) => addMonths(month, -i)).filter((m) => existsSync(paths.statementPdf(m, id)))
    return [followOf({ month, card_id: id, statement, before: adds(readLines(paths, addMonths(month, -1), id)), earlier, commitments: setup.commitments })]
  })
}

/** A year of statements is enough to see what comes monthly. */
const REGULAR_MONTHS = 12

/** The purchases of every statement that was read and adds up, and the attached ones that cannot be used yet. */
export function readStatements(paths: DataPaths, months: Iterable<string>, cards: { id: string; name: string }[]) {
  const read: ReadStatement[] = []
  const unread: { month: string; card_id: string; card: string }[] = []
  for (const month of months) {
    for (const { id, name } of cards) {
      if (!existsSync(paths.statementPdf(month, id))) continue
      const lines = readLines(paths, month, id)
      if (!lines || !checkStatement({ statement: lines, purchases: [], bills: [], entered_sen: null }).read_ok) {
        unread.push({ month, card_id: id, card: name })
        continue
      }
      read.push({
        month,
        card_id: id,
        charges: lines.lines.filter((l) => l.kind === 'purchase').map((l) => ({ date: l.date, description: l.description, amount_sen: toSen(l.amount_rm) })),
      })
    }
  }
  return { read, unread }
}

/** The statements that can hold a year's purchases: its own months, and the two that are paid after it. */
export function statementsForYear(paths: DataPaths, year: number, cards: { id: string; name: string }[]) {
  return readStatements(paths, Array.from({ length: 14 }, (_, i) => addMonths(`${year}-01`, i)), cards).read
}

/** Regular payments against the statements, for each month asked. Statements that do not add up are left out. */
export function regularFor(paths: DataPaths, months: string[]): Record<string, RegularPayments> {
  if (!months.length || !existsSync(paths.setup)) return {}
  const setup = readJson(paths.setup, setupSchema)
  const wanted = new Set(months.flatMap((m) => Array.from({ length: REGULAR_MONTHS + 1 }, (_, i) => addMonths(m, -i))))
  const { read } = readStatements(paths, wanted, setup.cards)
  return Object.fromEntries(months.flatMap((month) => {
    const found = regularPayments(month, read.filter((s) => s.month >= addMonths(month, -REGULAR_MONTHS)), setup.commitments)
    return found ? [[month, found]] : []
  }))
}

/** Card statements paid in a month, from what was typed and what the bank's file says. */
export function paidStatements(paths: DataPaths, month: string): (PaidStatement & { card_id: string })[] {
  if (!existsSync(paths.setup)) return []
  const setup = readJson(paths.setup, setupSchema)
  let log = null
  try {
    log = existsSync(paths.log(month)) ? readJson(paths.log(month), logSchema) : null
  } catch {
    // A broken entry only costs the comparison.
  }
  const checks = statementsOf(paths, month)

  return setup.cards.flatMap(({ id, name }) => {
    const typed = log?.card_statements.find((s) => s.card_id === id)?.amount_rm
    const lines = readLines(paths, month, id)
    const check = checks.find((c) => c.card_id === id)?.check ?? null
    if (typed === undefined && !lines) return []
    return [{
      card_id: id,
      month,
      card: name,
      entered_sen: typed === undefined ? null : toSen(typed),
      charged_sen: lines ? chargedSen(lines) : null,
      due_sen: check?.total_sen ?? null,
      others_sen: check?.others_sen ?? null,
      not_recorded_sen: check?.not_recorded_sen ?? null,
      fees_sen: check ? check.fees.reduce((total, f) => total + f.amount_sen, 0) : null,
    }]
  })
}

/** The most recent statement of each card: what the plan's estimate is compared with. */
export function lastStatements(paths: DataPaths, month: string): LastStatement[] {
  const found = new Map<string, LastStatement>()
  for (let back = 0; back < LOOK_BACK; back++) {
    const at = addMonths(month, -back)
    for (const s of paidStatements(paths, at)) {
      const sen = s.charged_sen ?? s.entered_sen
      if (!found.has(s.card_id) && sen !== null && sen > 0) {
        found.set(s.card_id, { card_id: s.card_id, month: at, sen, from: s.charged_sen === null ? 'typed' : 'statement' })
      }
    }
  }
  return [...found.values()]
}
