/** Reads Belanja's purchases for one count of days. No shop, amount or row leaves this file. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { purchasesOf, reachOf } from '../money/habits-file.ts'
import { setupSchema } from '../money/schemas.ts'
import { foodDays, type FoodDays } from './food-days.ts'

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
