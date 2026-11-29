/** The statements attached to a month, whether each has been read, and what the check found. */
import { existsSync, readFileSync } from 'node:fs'
import { addMonths } from '../../core/month.ts'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { categorize } from './categorize.ts'
import { parseBelanja } from './parse.ts'
import { logSchema, merchantRulesSchema, setupSchema } from './schemas.ts'
import { checkStatement, statementLinesSchema, type StatementCheck } from './statement.ts'

export interface CardStatement {
  card_id: string
  card: string
  attached: boolean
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
    const result: CardStatement = { card_id: id, card: name, attached: existsSync(pdf), check: null, problem: null }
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
