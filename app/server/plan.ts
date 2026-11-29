/** The Planning screen's extras: what each card last charged, and Claude's view of the plan. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { planBasis } from '../../domains/money/plan-facts.ts'
import { planFor } from '../../domains/money/plan.ts'
import { planViewSchema, setupSchema } from '../../domains/money/schemas.ts'
import { lastStatements } from '../../domains/money/statement-file.ts'
import type { PlanViewData } from '../shared.ts'

export function planOf(paths: DataPaths, month: string) {
  return existsSync(paths.setup) ? planFor(readJson(paths.setup, setupSchema), month, lastStatements(paths, month)) : null
}

/** A view that cannot be read only hides itself; the plan still shows. */
export function readPlanView(paths: DataPaths, month: string): PlanViewData {
  const result: PlanViewData = { view: null, outdated: false, problem: null }
  if (!existsSync(paths.planView)) return result
  try {
    result.view = readJson(paths.planView, planViewSchema)
    if (existsSync(paths.setup)) result.outdated = result.view.based_on !== planBasis(readJson(paths.setup, setupSchema), month)
  } catch (error) {
    result.problem = (error as Error).message
  }
  return result
}
