/** This month's money in and out, and what has been moved to savings. Totals only, never a balance. */
import type { ReactNode } from 'react'
import type { Summary } from '../../../shared.ts'
import { dayLabel, rm, wholeRm } from '../../format.ts'
import { Card, OverTag, SAVED_TARGET } from '../ui.tsx'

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

function Line({ label, value, tag, children }: { label: string; value: ReactNode; tag?: ReactNode; children?: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 text-zinc-300">{label}{tag}</span>
        <span className="font-semibold tabular-nums text-zinc-100">{value}</span>
      </p>
      {children && <div className="text-xs text-zinc-500">{children}</div>}
    </div>
  )
}

export function Money({ totals, payDue, cardsAbout_sen, closed }: {
  closed: boolean
  totals: Summary['checklist']
  /** The day pay is expected, while it has not come. */
  payDue: string | null
  /** What the cards without a statement usually come to. */
  cardsAbout_sen: number
}) {
  const { out, cards, savings, change, over_sen: over } = totals
  const waiting = cards.waiting + totals.bank_bills.waiting
  const moved = savings.paid_sen >= savings.total_sen
  // Good news needs the whole picture: moved, nothing still to be entered, and no more out than in.
  const good = moved && waiting === 0 && over === null
  return (
    <section aria-label="Totals">
      <Card className="space-y-3">
        <Line label="Money in" value={rm(totals.income_sen)}>
          {payDue && <p>Pay due {dayLabel(payDue)}</p>}
        </Line>

        <div className="border-t border-zinc-800/50 pt-3">
          <Line label="Money out" value={`${waiting > 0 ? 'at least ' : ''}${rm(out.total_sen)}`} tag={over !== null && <OverTag>Exceeds</OverTag>}>
            <Change sen={change.out_sen} />
            {out.paid_sen > 0 && out.paid_sen < out.total_sen && <p>{rm(out.paid_sen)} {closed ? 'ticked as paid' : 'paid so far'}</p>}
            {cards.waiting > 0 && <p>{cards.waiting} card{cards.waiting === 1 ? '' : 's'} not entered yet{cardsAbout_sen ? `, about RM ${wholeRm(cardsAbout_sen)}` : ''}</p>}
            {totals.bank_bills.waiting > 0 && <p>{totals.bank_bills.waiting} bill{totals.bank_bills.waiting === 1 ? '' : 's'} not entered yet</p>}
          </Line>
        </div>

        {savings.total_sen > 0 && (
          <div className="border-t border-zinc-800/50 pt-3">
            <Line label="Savings" value={moved ? rm(savings.total_sen) : savings.paid_sen === 0 ? `${rm(savings.total_sen)} to move` : `${rm(savings.paid_sen)} of ${rm(savings.total_sen)} moved`}>
              {savings.pct !== null && savings.status && (
                // Money not moved yet is not saved, and a target met while more went out than came in is not good news.
                <p>
                  <span className={good || (moved && over === null && savings.status !== 'met') ? SAVED_TARGET[savings.status].colour : 'text-zinc-300'}>{savings.pct}% of money in{moved ? '' : ' once moved'}</span> · target {savings.target_pct}%
                  {good && savings.status === 'met' ? ' ✓' : ''}
                </p>
              )}
              {savings.short_sen > 0 && over === null && <p>{rm(savings.short_sen)} more reaches {savings.target_pct}%</p>}
            </Line>
          </div>
        )}
      </Card>
    </section>
  )
}
