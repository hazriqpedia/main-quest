/** An opened spending goal: each month against its limit, and what was usual before it. */
import type { SpendingTrack } from '../../../../domains/money/spending-goal.ts'
import { monthLabel, wholeRm } from '../../format.ts'
import { spendingMonth } from './goalWords.ts'

export function SpendingMonths({ track }: { track: SpendingTrack }) {
  const { before } = track
  if (!before && track.months.length === 0) return null
  return (
    <div className="space-y-1 text-xs tabular-nums text-zinc-400">
      {track.months.length > 0 && (
        <dl aria-label="Month by month" className="grid max-w-md grid-cols-[6rem_1fr] gap-y-1">
          {track.months.map((m) => (
            <div key={m.month} className="contents">
              <dt className="text-zinc-500">{monthLabel(m.month)}</dt>
              <dd className={m.state === 'over' ? 'text-zinc-100' : undefined}>{spendingMonth(m)}</dd>
            </div>
          ))}
        </dl>
      )}
      {before && <p className="text-zinc-500">Before this goal, a usual month was RM {wholeRm(before.usual_rm * 100)} ({before.months} full months, {monthLabel(before.from)} to {monthLabel(before.to)}).</p>}
    </div>
  )
}
