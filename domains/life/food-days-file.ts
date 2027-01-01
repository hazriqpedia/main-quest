/** Reads Belanja's purchases for one count of days. No shop, amount or row leaves this file. */
import { existsSync } from 'node:fs'
import { lastDay } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { readBelanjaSync } from '../money/belanja-sync.ts'
import { isComplete } from '../money/complete.ts'
import { purchasesOf } from '../money/habits-file.ts'
import { setupSchema } from '../money/schemas.ts'
import { foodDays, type FoodDays } from './food-days.ts'

const dayBefore = (date: string) => new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10)

/** How far a month's purchases go. A sync made during its last day counts that day only once it is over. */
function reachOf(paths: DataPaths, month: string, last: string): string {
  let sync: ReturnType<typeof readBelanjaSync> = null
  try {
    sync = readBelanjaSync(paths, month)
  } catch {
    // A broken note is no note: the purchases themselves still say how far they go.
  }
  if (sync) return new Date(sync.synced_on).toLocaleDateString('en-CA') > sync.through ? sync.through : dayBefore(sync.through)
  return isComplete({ month, status: 'draft', spending: { recorded_to: last } }) ? `${month}-${lastDay(month)}` : last
}

/** Null when there is nothing to count from, never zero. */
export function readFoodDays(paths: DataPaths): FoodDays | null {
  const commitments = existsSync(paths.setup) ? readJson(paths.setup, setupSchema).commitments : []
  const purchases = purchasesOf(paths, [], commitments).filter((p) => !p.commitmentId && p.amountSen > 0)
  const lasts = new Map<string, string>()
  for (const { date } of purchases) if (date > (lasts.get(date.slice(0, 7)) ?? '')) lasts.set(date.slice(0, 7), date)
  return foodDays({
    purchases: purchases.map((p) => ({ date: p.date, food: p.category === 'food' })),
    reached: Object.fromEntries([...lasts].map(([month, last]) => [month, reachOf(paths, month, last)])),
  })
}
