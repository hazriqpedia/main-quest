/** Whether a month's purchases are all in, so that spending little can be told from not being finished. Pure. */
import { lastDay } from '../../core/month.ts'
import { THRESHOLDS } from './compute.ts'

interface Reach {
  month: string
  status: 'draft' | 'closed'
  belanja_sync?: { through: string; month_ended: boolean } | null | undefined
  spending?: { recorded_to: string | null } | null | undefined
}

export function isComplete({ month, status, belanja_sync: sync, spending }: Reach): boolean {
  if (status === 'closed') return true
  if (sync && !sync.month_ended) return false
  const end = lastDay(month)
  if (sync?.through === `${month}-${end}`) return true
  // No sync to go by: a hand-made export counts when its last purchase is near the end.
  const last = spending?.recorded_to
  return last != null && end - Number(last.slice(8)) < THRESHOLDS.exportGapDays
}
