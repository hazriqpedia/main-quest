import type { MonthView } from '../../shared.ts'
import { monthLabel, rm } from '../format.ts'
import { Card } from './ui.tsx'

const HEIGHT = 140

/** Stacked columns: bank payments at the base, card statements on top, 2px gap between. */
export function SpendChart({ months, selected }: { months: MonthView[]; selected: string }) {
  const max = Math.max(...months.map((m) => m.totals.spend_sen), 1)
  const size = (sen: number) => Math.round((Math.max(sen, 0) / max) * HEIGHT)

  return (
    <Card>
      <div className="mb-4 flex gap-4 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5"><i className="size-2.5 bg-zinc-100" />Cards</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 bg-zinc-500" />From bank</span>
      </div>
      <div className="flex items-end justify-around gap-3">
        {months.map(({ month, totals }) => (
          <div key={month} tabIndex={0} className="group relative flex flex-1 flex-col items-center outline-none">
            <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 group-hover:block group-focus:block">
              <div>Cards {rm(totals.card_sen)}</div>
              <div>From bank {rm(totals.bank_sen)}</div>
            </div>
            <span className="mb-1.5 text-xs tabular-nums text-zinc-300">{rm(totals.spend_sen)}</span>
            <div className="flex w-6 flex-col gap-0.5 opacity-90 group-hover:opacity-100">
              <div className="rounded-t bg-zinc-100" style={{ height: size(totals.card_sen) }} />
              <div className="bg-zinc-500" style={{ height: size(totals.bank_sen) }} />
            </div>
            <span className={`mt-2 text-xs ${month === selected ? 'text-zinc-100' : 'text-zinc-500'}`}>
              {monthLabel(month, 'short')}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
