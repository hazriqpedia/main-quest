/** Spending money left: take-home less bills, savings and what has been bought. */
import type { Summary } from '../../shared.ts'
import { dayLabel, rm } from '../format.ts'
import { Card } from './ui.tsx'

export function SpendingCard({ spending }: { spending: Summary['spending'] }) {
  const rows = spending && ([
    ['Take-home', spending.income_sen],
    ['All bills', -spending.bills_sen],
    ['Savings', -spending.savings_sen],
    ['Spent', spending.spent_sen === null ? null : -spending.spent_sen],
  ] as const)

  return (
    <section aria-label="Spending money left">
      <Card className="p-5">
        <p className="text-xs uppercase tracking-wider text-zinc-500">Spending money left</p>
        <p className="text-3xl font-semibold tabular-nums">{rm(spending?.left_sen ?? null)}</p>
        {!spending ? (
          <p className="text-xs text-zinc-500">Enter your income to see it.</p>
        ) : (
          <>
            <p className="text-xs text-zinc-500">
              {spending.recorded_to ? `Purchases counted up to ${dayLabel(spending.recorded_to)}.` : 'Add your Belanja export to count what you buy.'}
            </p>
            <dl className="mt-3 space-y-1 border-t border-zinc-800/50 pt-3 text-sm">
              {rows!.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-zinc-400">{label}</dt>
                  <dd className="tabular-nums text-zinc-100">{value === null ? '—' : rm(value)}</dd>
                </div>
              ))}
            </dl>
            {spending.estimated_bills > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                {spending.estimated_bills} bill{spending.estimated_bills === 1 ? '' : 's'} not entered yet, counted at the usual amount.
              </p>
            )}
          </>
        )}
      </Card>
    </section>
  )
}
