/** Whether a month that has not begun fits its pay, by Planning's own forecast. */
import type { Fit } from '../../../domains/money/next.ts'
import { rm } from '../format.ts'
import { Card, OverTag } from './ui.tsx'

export function PlannedMonth({ fit }: { fit: Fit }) {
  const over = fit.over_sen
  return (
    <section aria-label="As planned">
      <Card className="space-y-2 p-5 text-sm">
        <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">As planned</h2>
        <p className="flex justify-between gap-3 text-zinc-300">Money in <span className="tabular-nums">{rm(fit.pay_sen)}</span></p>
        <p className="flex items-center justify-between gap-3 text-zinc-300">
          <span className="flex items-center gap-2">Money out {over !== null && <OverTag>Exceeds</OverTag>}</span>
          <span className="tabular-nums">{rm(fit.out_sen)}</span>
        </p>
        <p className={`text-xs ${over === null ? 'text-zinc-400' : 'text-red-400'}`}>
          {over === null ? `${rm(fit.pay_sen - fit.out_sen)} to spare.` : `${rm(over)} more than money in.`}
        </p>
        <a href="#/planning" className="inline-block text-xs text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">Open Planning</a>
      </Card>
    </section>
  )
}
