/** The Planning and Loans screens' extras: what each card last charged, and Claude's views of the plan and the loans. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { loansBasis } from '../../domains/money/loans-facts.ts'
import { loansOf } from '../../domains/money/loans.ts'
import { planBasis } from '../../domains/money/plan-facts.ts'
import { planFor, type Plan } from '../../domains/money/plan.ts'
import { loansViewSchema, planViewSchema, setupSchema, type Setup } from '../../domains/money/schemas.ts'
import { lastStatements } from '../../domains/money/statement-file.ts'
import type { PlanViewData } from '../shared.ts'

export function planOf(paths: DataPaths, month: string) {
  return existsSync(paths.setup) ? planFor(readJson(paths.setup, setupSchema), month, lastStatements(paths, month)) : null
}

/** Loans from the same setup and plan Planning reads, so the two can never disagree. */
export function loansFor(setup: Setup | null, month: string, plan: Plan | null) {
  return setup && plan ? loansOf(setup, month, plan) : null
}

/** A view that cannot be read only hides itself; the screen still shows. */
function readView(paths: DataPaths, file: string, schema: typeof planViewSchema, basis: (setup: Setup) => string): PlanViewData {
  const result: PlanViewData = { view: null, outdated: false, problem: null }
  if (!existsSync(file)) return result
  try {
    result.view = readJson(file, schema)
    if (existsSync(paths.setup)) result.outdated = result.view.based_on !== basis(readJson(paths.setup, setupSchema))
  } catch (error) {
    result.problem = (error as Error).message
  }
  return result
}

export const readPlanView = (paths: DataPaths, month: string) => readView(paths, paths.planView, planViewSchema, (setup) => planBasis(setup, month))
export const readLoansView = (paths: DataPaths, month: string) => readView(paths, paths.loansView, loansViewSchema, (setup) => loansBasis(setup, month))
