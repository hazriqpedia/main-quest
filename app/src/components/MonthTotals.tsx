/** This month's money in and out, and savings against the target. Totals only, never a balance. */
import type { ReactNode } from 'react'
import type { Summary } from '../../shared.ts'
import { rm } from '../format.ts'
import { Card, SAVED_TARGET } from './ui.tsx'

function Line({ label, value, sub, children }: { label: string; value: number | null; sub?: boolean; children?: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="flex justify-between gap-3 text-sm">
        <span className={sub ? 'pl-3 text-zinc-500' : 'text-zinc-300'}>{label}</span>
        <span className={`tabular-nums ${sub ? 'text-zinc-300' : 'font-semibold text-zinc-100'}`}>{rm(value)}</span>
      </p>
      {children && <div className={`text-xs text-zinc-500 ${sub ? 'pl-3' : ''}`}>{children}</div>}
    </div>
  )
}

export function MonthTotals({ totals }: { totals: Summary['checklist'] }) {
  const { out, cards, savings } = totals
  return (
    <section aria-label="Totals">
      <Card className="space-y-3 p-5">
        <Line label="Money in" value={totals.income_sen} />

        <div className="space-y-2 border-t border-zinc-800/50 pt-3">
          <Line label="Money out" value={out.total_sen}>
            {out.paid_sen < out.total_sen && <p>{rm(out.paid_sen)} paid so far</p>}
          </Line>
          <Line label="Credit cards" value={cards.total_sen} sub>
            {cards.last_month_sen !== null && <p>Last month {rm(cards.last_month_sen)}</p>}
            {cards.waiting > 0 && <p>{cards.waiting} card{cards.waiting === 1 ? '' : 's'} not entered yet</p>}
          </Line>
          <Line label="Bills from bank" value={totals.bank_bills.total_sen} sub>
            {totals.on_card_sen > 0 && <p>{rm(totals.on_card_sen)} more is on cards, for next month</p>}
          </Line>
        </div>

        <div className="border-t border-zinc-800/50 pt-3">
          <Line label="Savings" value={savings.total_sen}>
            {savings.pct !== null && savings.status && (
              <p>
                <span className={SAVED_TARGET[savings.status].colour}>{savings.pct}% of money in</span> · target {savings.target_pct}%
                {savings.status === 'met' ? ' ✓' : ''}
              </p>
            )}
            {savings.paid_sen < savings.total_sen && <p>{rm(savings.paid_sen)} moved so far</p>}
          </Line>
        </div>
      </Card>
    </section>
  )
}
