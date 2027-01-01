/** Reads Belanja's purchases for the goals about one kind of spending. No shop leaves this file. */
import type { DataPaths } from '../../core/paths.ts'
import { readBelanjaSync } from './belanja-sync.ts'
import { fullMonths, halfMonth, purchasesOf, reachOf } from './habits-file.ts'
import type { ClosedMonth, Commitment, DraftMonth } from './schemas.ts'
import type { SpendRecord } from './spending-goal.ts'

function synced(paths: DataPaths, month: string): boolean {
  try {
    return readBelanjaSync(paths, month) !== null
  } catch {
    return false
  }
}

export function readSpendRecord(paths: DataPaths, months: (DraftMonth | ClosedMonth)[], planned: Commitment[], today: string): SpendRecord {
  const all = purchasesOf(paths, months, planned).filter((p) => p.date <= today)
  const lasts = new Map<string, string>()
  for (const { date } of all) if (date > (lasts.get(date.slice(0, 7)) ?? '')) lasts.set(date.slice(0, 7), date)
  return {
    purchases: all.filter((p) => !p.commitmentId).map((p) => ({ date: p.date, category: p.category, amount_sen: p.amountSen })),
    // Without a sync that still holds, only the last purchase says how far a month goes.
    reached: Object.fromEntries([...lasts].map(([month, last]) => {
      const to = synced(paths, month) ? reachOf(paths, month, last) : last
      return [month, to < today ? to : today]
    })),
    full: fullMonths(paths, all),
    half: halfMonth(all),
  }
}
