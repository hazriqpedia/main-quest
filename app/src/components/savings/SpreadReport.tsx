/** How spread out the money is: what it is in, and how much sits in one place. */
import type { SavingsData } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { Card } from '../ui.tsx'
import { HOLDS_LABEL } from './words.ts'

export function SpreadReport({ data }: { data: SavingsData }) {
  const { by_type, outside_retirement: outside } = data.spread
  if (!by_type.length) return null
  const unpriced = data.accounts.some((a) => a.gold?.kinds.some((k) => k.grams > 0 && k.value_sen === null))

  return (
    <section aria-label="How spread out you are">
      <Card className="space-y-3">
        <h2 className="text-xs uppercase tracking-wider text-zinc-500">How spread out you are</h2>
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
          </p>
        )}
        {unpriced && <p className="text-[10px] text-zinc-600">Gold without a price is not counted here.</p>}
        {by_type.some((t) => t.holds === 'other') && <p className="text-[10px] text-zinc-600">Tag what each account is in with “Name and goal”.</p>}
      </Card>
    </section>
  )
}
