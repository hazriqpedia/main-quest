/** The receipts inbox on This month: bills found in email, waiting for the user to file or dismiss them. */
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { parseWith, readJson } from '../../core/files.ts'
import { isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { idSchema, monthSchema } from '../../core/schemas.ts'
import { decide, readReceipts, waitingIn } from '../../domains/money/receipts.ts'
import { setupSchema } from '../../domains/money/schemas.ts'
import type { ReceiptsData } from '../shared.ts'
import { RequestError, invalid, save, versionOf } from './records.ts'

/** A broken inbox only hides itself: the rest of This month still opens. */
export function readReceiptsFor(paths: DataPaths, month: string): ReceiptsData {
  if (!isMonth(month)) throw new RequestError(400, 'Month must look like 2026-11.')
  try {
    return { waiting: waitingIn(readReceipts(paths), month), version: versionOf(paths.receipts), problem: null }
  } catch (error) {
    return { waiting: [], version: versionOf(paths.receipts), problem: (error as Error).message }
  }
}

const decisionSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('filed'), month: monthSchema, commitment_id: idSchema }),
  z.strictObject({ status: z.literal('dismissed') }),
  z.strictObject({ status: z.literal('new') }),
])

/** The user's choice for one receipt. The amount itself goes into the month through This month's own save. */
export function decideReceipt(paths: DataPaths, body: Record<string, unknown>, now = new Date()) {
  const decision = invalid(() => parseWith(decisionSchema, body.decision, 'Receipt'))
  if (decision.status === 'filed') {
    const bills = existsSync(paths.setup) ? readJson(paths.setup, setupSchema).commitments : []
    if (!bills.some((c) => c.id === decision.commitment_id)) throw new RequestError(400, 'That bill is not in Planning.')
  }
  const next = invalid(() => decide(readReceipts(paths), String(body.id), decision, now))
  return { version: save(paths, paths.receipts, next, body.version) }
}
