/** Reads every record the loan scan looks at. It writes nothing. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import { addMonths } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { readChecked } from './checks-file.ts'
import { purchasesOf } from './habits-file.ts'
import { checkLoans, latestOf, plansOn, type BankPlan, type LoanCheck } from './loan-check.ts'
import { scanLoans, type LoanScan } from './loan-scan.ts'
import { creditFileSchema, receiptsFileSchema, setupSchema, type Setup } from './schemas.ts'
import { priceOf } from './statement-facts.ts'
import { readFacts, readStatements } from './statement-file.ts'

/** Longer than most card plans run, so one that started long ago is still seen. */
export const LOOK_BACK = 60

export interface LoanScanResult extends LoanScan {
  /** What was looked at, so an empty result can be trusted for what it is. */
  looked: { statements: number; purchases: number; report_date: string | null }
  /** Attached statements that are not read yet, so nothing on them was seen. */
  /** Corrections the user looked at and said are fine. */
  fine: string[]
  unread: { month: string; card_id: string; card: string }[]
}

const monthsBack = (month: string) => Array.from({ length: LOOK_BACK + 1 }, (_, i) => addMonths(month, -i))

/** Each loan against the card statements, as the Loans screen shows it, for Claude's facts. */
export function loanChecks(paths: DataPaths, setup: Setup, month: string): LoanCheck[] {
  const { read } = readStatements(paths, monthsBack(month), setup.cards)
  return checkLoans({ month, commitments: setup.commitments, plans: plansOn(read), latest: latestOf(read) }).checks
}

export function loanScan(paths: DataPaths, month: string): LoanScanResult {
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const { read, unread } = readStatements(paths, monthsBack(month), setup?.cards ?? [])
  const purchases = purchasesOf(paths, [])
  const reports = existsSync(paths.credit) ? readJson(paths.credit, creditFileSchema).reports.filter((r) => r.confirmed) : []
  const report = [...reports].sort((a, b) => a.report_date.localeCompare(b.report_date)).at(-1) ?? null
  const receipts = existsSync(paths.receipts) ? readJson(paths.receipts, receiptsFileSchema).receipts : []
  const priced = (plan: BankPlan) => {
    const facts = readFacts(paths, plan.month, plan.card_id)
    return facts ? priceOf(plan, facts) : null
  }
  return {
    ...scanLoans({ month, commitments: setup?.commitments ?? [], statements: read, purchases, report, receipts, priced }),
    looked: { statements: read.length, purchases: purchases.length, report_date: report?.report_date ?? null },
    fine: readChecked(paths).checked.map((c) => c.key),
    unread,
  }
}
