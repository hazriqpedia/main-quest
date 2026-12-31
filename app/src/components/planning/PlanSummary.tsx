/** The side column of Planning: the month on one sheet, where it goes and the months ahead. */
import type { Plan } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { Card } from '../ui.tsx'

const heading = 'text-xs uppercase tracking-wider text-zinc-500'

/** Below nothing is said in words, not with a minus sign. */
export const leftText = (sen: number | null) => (sen !== null && sen < 0 ? `over by ${rm(-sen)}` : rm(sen))

function Amount({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-zinc-400">{label}</dt>
      <dd className="tabular-nums text-zinc-100">{value}</dd>
    </div>
  )
}

export function PlanSummary({ plan }: { plan: Plan | null }) {
  const short = plan?.short?.months.length ?? 0
  const inMonths = `is short in ${short} ${short === 1 ? 'month' : 'months'}`
  return (
    <>
      <section aria-label="Left in this plan">
        <Card className="space-y-3 p-5">
          <div>
            <p className={heading}>Left in this plan</p>
            <p className="text-3xl font-semibold tabular-nums">{leftText(plan?.totals.balance_sen ?? null)}</p>
            <p className="mt-1 text-xs text-zinc-500">Take-home {rm(plan?.totals.pay_sen ?? null)}, less payments, savings and everyday spending.</p>
          </div>
          {plan && plan.spread.length > 0 && (
            <div aria-label="Where it goes" className="space-y-2 border-t border-zinc-800/50 pt-3">
              <h3 className={heading}>Where it goes</h3>
              {plan.spread.map((part) => (
                <div key={part.key}>
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-zinc-400">{part.label}</span>
                    <span className="tabular-nums text-zinc-100">
                      {rm(part.sen)}
                      {part.pct !== null && <span className="ml-2 inline-block w-9 text-right text-xs text-zinc-500">{part.pct}%</span>}
                    </span>
                  </p>
                  {part.pct !== null && (
                    <div aria-hidden className="mt-0.5 h-1 rounded bg-zinc-800">
                      <div className={`h-1 rounded ${part.key === 'left' ? 'bg-zinc-100' : 'bg-zinc-500'}`} style={{ width: `${Math.min(part.pct, 100)}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-zinc-500">A usual month. What really happened is on Review.</p>
        </Card>
      </section>

      {plan && plan.sheet.length > 0 && (
        <details className="rounded-xl border border-zinc-800/50 px-5 py-3 text-sm">
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">Line by line</summary>
          <dl className="mt-3 space-y-1">
            {plan.sheet.map((row) => (
              <Amount key={row.key} label={row.label} value={rm(row.sen)} />
            ))}
          </dl>
        </details>
      )}

      {plan && plan.forecast.length > 0 && (
        <details aria-label="Month by month" className="rounded-xl border border-zinc-800/50 px-5 py-3 text-sm">
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">Next {plan.forecast.length} months{short > 0 && <span className="text-zinc-300"> · money {inMonths} up to {monthLabel(plan.short!.through)}</span>}</summary>
          <div className="mt-3 space-y-2">
            {plan.forecast.map((m) => (
              <div key={m.month}>
                <p className="flex justify-between gap-3">
                  <span className="text-zinc-400">{monthLabel(m.month)}</span>
                  <span className="tabular-nums text-zinc-100">{leftText(m.left_sen)}</span>
                </p>
                {m.due.length > 0 && <p className="text-xs text-zinc-500">Also due: {m.due.join(', ')}</p>}
                {m.finished.length > 0 && <p className="text-xs text-zinc-500">Finished: {m.finished.join(', ')} · {rm(m.freed_sen)} a month back</p>}
              </div>
            ))}
            {plan.short && plan.short.months.length > 0 && (
              <p className="border-t border-zinc-800/50 pt-2 text-xs text-zinc-300">
                Money {inMonths} up to {monthLabel(plan.short.through)}, even after using what earlier months leave: {plan.short.months.map((m) => monthLabel(m.month)).join(', ')}. {rm(plan.short.total_sen)} in all.
              </p>
            )}
            <p className="border-t border-zinc-800/50 pt-2 text-xs text-zinc-500">If nothing else changes. Yearly ones land in their own month here, not spread, so a month can differ from the figure above. All the loans are on the <a href="#/loans" className="text-zinc-300 underline">Loans</a> tab.</p>
          </div>
        </details>
      )}
    </>
  )
}
