/** This month's money in and out, everyday buying, bills and savings. Totals only, never a balance. */
import type { ReactNode } from 'react'
import type { Pace } from '../../../domains/money/next.ts'
import type { Summary } from '../../shared.ts'
import { dayLabel, rm, wholeRm } from '../format.ts'
import { Card, OverTag, SAVED_TARGET } from './ui.tsx'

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

function Line({ label, value, sub, tag, children }: { label: string; value: ReactNode; sub?: boolean; tag?: ReactNode; children?: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className={`flex items-center gap-2 ${sub ? 'pl-3 text-zinc-500' : 'text-zinc-300'}`}>{label}{tag}</span>
        <span className={`tabular-nums ${sub ? 'text-zinc-300' : 'font-semibold text-zinc-100'}`}>{value}</span>
      </p>
      {children && <div className={`text-xs text-zinc-500 ${sub ? 'pl-3' : ''}`}>{children}</div>}
    </div>
  )
}

function Everyday({ pace, through }: { pace: Pace; through: string | null }) {
  const whole = Math.max(pace.spent_sen, pace.planned_sen)
  const share = (part: number) => `${Math.min((part / whole) * 100, 100)}%`
  const running = pace.day < pace.days
  return (
    <div className="border-t border-zinc-800/50 pt-3">
      <Line label="Everyday so far" value={rm(pace.spent_sen)}>
        <div className="relative my-2 h-1 rounded bg-zinc-800" aria-hidden>
          <div className="h-1 rounded bg-zinc-400" style={{ width: share(pace.spent_sen) }} />
          {running && <span className="absolute -inset-y-1 w-0.5 bg-zinc-100" style={{ left: share((pace.planned_sen * pace.day) / pace.days) }} />}
        </div>
        <p>
          {pace.over_sen > 0 ? <span className="text-zinc-200">{rm(pace.over_sen)} over the {rm(pace.planned_sen)} planned</span> : <>of {rm(pace.planned_sen)} planned</>}
        </p>
        <p>{[running && `Day ${pace.day} of ${pace.days}, the white mark`, through && `counted to ${dayLabel(through)}`].filter(Boolean).join(' · ')}</p>
      </Line>
    </div>
  )
}

export function MonthTotals({ totals, pace, through, cardsAbout_sen }: {
  totals: Summary['checklist']
  /** Everyday buying against the plan, while the month is open. */
  pace?: Pace | null
  /** The last day purchases are counted to. */
  through?: string | null
  /** What the cards without a statement usually come to. */
  cardsAbout_sen?: number
}) {
  const { out, cards, savings, change, bills, over_sen: over } = totals
  const guess = cardsAbout_sen ? `, about RM ${wholeRm(cardsAbout_sen)}` : ''
  return (
    <section aria-label="Totals">
      <Card className="space-y-3 p-5">
        <Line label="Money in" value={rm(totals.income_sen)} />

        <div className="space-y-2 border-t border-zinc-800/50 pt-3">
          <Line label="Money out" value={rm(out.total_sen)} tag={over !== null && <OverTag>Exceeds</OverTag>}>
            {over !== null && <p className="text-red-400">{rm(over)} more than money in</p>}
            <Change sen={change.out_sen} />
            {out.paid_sen > 0 && out.paid_sen < out.total_sen && <p>{rm(out.paid_sen)} paid so far</p>}
          </Line>
          <Line label="Credit cards" value={cards.total_sen === 0 && cards.waiting > 0 ? '—' : rm(cards.total_sen)} sub>
            <Change sen={change.cards_sen} />
            {cards.waiting > 0 && <p>{cards.waiting} card{cards.waiting === 1 ? '' : 's'} not entered yet{guess}</p>}
          </Line>
          <Line label="Paid from bank" value={rm(totals.bank_bills.total_sen)} sub>
            <Change sen={change.bank_bills_sen} />
          </Line>
        </div>

        {pace && <Everyday pace={pace} through={through ?? null} />}

        <div className="border-t border-zinc-800/50 pt-3">
          <Line label="Bills" value={rm(bills.total_sen)}>
            <p>Utilities only, by card or bank</p>
            <Change sen={change.bills_sen} />
            {bills.waiting > 0 && <p>{bills.waiting} not entered yet</p>}
          </Line>
        </div>

        <div className="border-t border-zinc-800/50 pt-3">
          <Line label="Savings" value={rm(savings.total_sen)}>
            {savings.pct !== null && savings.status && (
              // A target met while more went out than came in is not good news, so it is not green.
              <p>
                <span className={over === null ? SAVED_TARGET[savings.status].colour : 'text-zinc-300'}>{savings.pct}% of money in</span> · target {savings.target_pct}%
                {savings.status === 'met' && over === null ? ' ✓' : ''}
              </p>
            )}
            {savings.short_sen > 0 && over === null && <p>{rm(savings.short_sen)} more reaches {savings.target_pct}%</p>}
            {savings.paid_sen > 0 && savings.paid_sen < savings.total_sen && <p>{rm(savings.paid_sen)} moved so far</p>}
          </Line>
        </div>
      </Card>
    </section>
  )
}
