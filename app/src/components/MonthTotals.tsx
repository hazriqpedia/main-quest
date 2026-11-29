/** This month's money in and out, bills and savings. Totals only, never a balance. */
import type { ReactNode } from 'react'
import type { Summary } from '../../shared.ts'
import { rm } from '../format.ts'
import { Card, SAVED_TARGET } from './ui.tsx'

/** Higher or lower than last month. Said with an arrow and a word, without colour. */
function Change({ sen }: { sen: number | null }) {
  if (sen === null) return null
  if (sen === 0) return <p>Same as last month</p>
  return (
    <p>
      <span aria-hidden>{sen > 0 ? '▲' : '▼'}</span> {rm(Math.abs(sen))} {sen > 0 ? 'more' : 'less'} than last month
    </p>
  )
}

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
  const { out, cards, savings, change, all_bills: bills } = totals
  return (
    <section aria-label="Totals">
      <Card className="space-y-3 p-5">
        <Line label="Money in" value={totals.income_sen} />

        <div className="space-y-2 border-t border-zinc-800/50 pt-3">
          <Line label="Money out" value={out.total_sen}>
            <Change sen={change.out_sen} />
            {out.paid_sen < out.total_sen && <p>{rm(out.paid_sen)} paid so far</p>}
          </Line>
          <Line label="Credit cards" value={cards.total_sen} sub>
            <Change sen={change.cards_sen} />
            {cards.waiting > 0 && <p>{cards.waiting} card{cards.waiting === 1 ? '' : 's'} not entered yet</p>}
          </Line>
          <Line label="Bills from bank" value={totals.bank_bills.total_sen} sub>
            <Change sen={change.bank_bills_sen} />
          </Line>
        </div>

        <div className="space-y-2 border-t border-zinc-800/50 pt-3">
          <Line label="All bills" value={bills.total_sen}>
            <Change sen={change.all_bills_sen} />
            {bills.waiting > 0 && <p>{bills.waiting} bill{bills.waiting === 1 ? '' : 's'} not entered yet</p>}
          </Line>
          <Line label="Utilities" value={bills.utilities_sen} sub>
            <Change sen={change.utilities_sen} />
          </Line>
          {(
            [
              ['Loans and installments', bills.installments_sen],
              ['Insurance and subscriptions', bills.cover_sen],
              ['Other bills', bills.other_sen],
            ] as const
          ).map(([label, value]) => value > 0 && <Line key={label} label={label} value={value} sub />)}
          <p className="text-xs text-zinc-500">
            {rm(bills.bank_sen)} from bank · {rm(bills.card_sen)} on cards
            {bills.auto_sen > 0 && `, of which ${rm(bills.auto_sen)} is charged automatically`}. The card part is paid with a later statement.
          </p>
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
