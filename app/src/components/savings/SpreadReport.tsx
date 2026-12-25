/** How spread out the money is: what it is in, and how much sits in one place. */
import type { SavingsData } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { HOLDS_LABEL } from './words.ts'

export function SpreadReport({ data }: { data: SavingsData }) {
  const { by_type, outside_retirement: outside } = data.spread
  if (!by_type.length) return null
  const unpriced = data.accounts.some((a) => a.gold?.kinds.some((k) => k.grams > 0 && k.value_sen === null))

  return (
    <div className="max-w-xl space-y-3">
        <ul className="space-y-1.5">
          {by_type.map((t) => (
            <li key={t.holds} className="text-xs">
              <div className="flex gap-2">
                <span className="flex-1 text-zinc-300">{HOLDS_LABEL[t.holds]}</span>
                <span className="tabular-nums text-zinc-200">{rm(t.total_sen)}</span>
                <span className="w-9 text-right tabular-nums text-zinc-500">{t.share_pct}%</span>
              </div>
              <div className="mt-0.5 h-1 rounded bg-zinc-800" aria-hidden>
                <div className="h-1 rounded bg-zinc-400" style={{ width: `${t.share_pct}%` }} />
              </div>
            </li>
          ))}
        </ul>
        {outside && (
          <p className="text-sm text-zinc-300">
            Outside retirement, {outside.largest_pct}% of {rm(outside.total_sen)} is in {outside.largest_name}.
            {data.spread.largest_place && data.spread.largest_place.accounts > 1 && ` By where it is held, ${data.spread.largest_place.name} has ${data.spread.largest_place.pct}%.`}
          </p>
        )}
        {unpriced && <p className="text-[10px] text-zinc-600">Gold without a price is not counted here.</p>}
        {by_type.some((t) => t.holds === 'other') && <p className="text-[10px] text-zinc-600">Tag what each account is in with “Name and goal”.</p>}
    </div>
  )
}
