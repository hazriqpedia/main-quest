/** The statements attached to a month, whether each has been read, and what the check found. */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { addMonths } from '../../core/month.ts'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { categorize } from './categorize.ts'
import { parseBelanja } from './parse.ts'
import { logSchema, merchantRulesSchema, setupSchema } from './schemas.ts'
import type { PaidStatement } from './plan-facts.ts'
import type { LastStatement } from './plan.ts'
import { chargedSen, checkStatement, statementLinesSchema, type StatementCheck } from './statement.ts'

export interface CardStatement {
  card_id: string
  card: string
  attached: boolean
  /** The day the file was added. Null when none is attached. */
  attached_on: string | null
  /** Null until the attached file has been read in a money review. */
  check: StatementCheck | null
  problem: string | null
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

export function statementsOf(paths: DataPaths, month: string): CardStatement[] {
  if (!existsSync(paths.setup)) return []
  const setup = readJson(paths.setup, setupSchema)
  const log = existsSync(paths.log(month)) ? readJson(paths.log(month), logSchema) : null

  return setup.cards.map(({ id, name }) => {
    const pdf = paths.statementPdf(month, id)
    const attached = existsSync(pdf)
    const result: CardStatement = {
      card_id: id,
      card: name,
      attached,
      attached_on: attached ? statSync(pdf).mtime.toLocaleDateString('en-CA') : null,
      check: null,
      problem: null,
    }
    const read = paths.statementLines(month, id)
    if (!result.attached || !existsSync(read)) return result
    try {
      const statement = readJson(read, statementLinesSchema)
      // A new file has not been read yet.
      if (statement.source_sha !== sha256(readFileSync(pdf))) return result
      const entered = log?.card_statements.find((s) => s.card_id === id)?.amount_rm
      result.check = checkStatement({
        statement,
        purchases: purchasesAround(paths, month),
        bills: setup.commitments.filter((c) => c.card_id === id && c.active).map((c) => ({ name: c.name, amount_sen: toSen(c.amount_rm) })),
        entered_sen: entered === undefined ? null : toSen(entered),
      })
    } catch (error) {
      result.problem = (error as Error).message
    }
    return result
  })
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
