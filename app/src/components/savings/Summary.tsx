/** All the savings together: how much, which way it is going, and what to do. */
import { useState } from 'react'
import type { SavingsData } from '../../../shared.ts'
import { quiet, shortMonth, toggleOff, toggleOn } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { Figure } from '../Layout.tsx'
import { LineChart } from '../LineChart.tsx'
import { Card } from '../ui.tsx'
import { changed, PURPOSE, shortRm } from './words.ts'

/** Greys, lightest first; the key beside the bar names each part. */
export const SHADES = ['bg-zinc-100', 'bg-zinc-400', 'bg-zinc-500', 'bg-zinc-600', 'bg-zinc-700']

export function Summary({ data, onUpdateAll }: { data: SavingsData; onUpdateAll: () => void }) {
  const [year, setYear] = useState(false)
  const points = (year ? data.history.slice(-13) : data.history).map((p) => ({ month: p.month, value: p.total_sen }))
  const goals = data.accounts.filter((a) => a.goal)
  const reached = goals.filter((a) => a.goal!.remaining === 0).length
  const stale = data.accounts.filter((a) => a.stale).length
  const grams = data.accounts.some((a) => a.gold?.kinds.some((k) => k.grams > 0))

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <div>
          <p className="text-xs text-zinc-500">Everything you have put by</p>
          <p data-testid="total" className="text-3xl font-semibold tabular-nums">{rm(data.total_sen)}</p>
          {data.change_year_sen !== null && <p className="text-sm tabular-nums text-zinc-300">{changed(data.change_year_sen, data.change_from, data.today)}</p>}
          {data.total_sen > 0 && (
            <p className="mt-1 text-xs text-zinc-400" data-testid="usable">
              {rm(data.reach.with_hajj_sen)} of it could be used if needed. The rest is locked for retirement, kept for the Hajj queue, or moves with prices.
            </p>
          )}
          {data.net.installments_sen + data.net.cards_sen > 0 && (
            <p className="mt-1 text-xs text-zinc-400">
              After the {rm(data.net.installments_sen + data.net.cards_sen)} you still owe (instalments left and card bills not yet paid), you are {rm(Math.abs(data.net.net_sen))} {data.net.net_sen >= 0 ? 'ahead' : 'behind'}. {data.net.installments_sen > 0 && <a href="#/loans" className="text-zinc-300 underline">See the loans</a>}
            </p>
          )}
          {data.gold && <p className="text-xs text-zinc-500">Includes gold worth {rm(data.gold.value_sen)} at your price of {shortDate(data.gold.price_date)}.</p>}
          {!data.gold && grams && <p className="text-xs text-zinc-500">Gold is not counted until you give it a price.</p>}
        </div>
        {data.history.length > 13 && (
          <div className="flex justify-end gap-1.5">
            {[['1 year', true], ['All', false]].map(([text, value]) => (
              <button key={String(text)} type="button" aria-pressed={year === value} className={year === value ? toggleOn : toggleOff} onClick={() => setYear(Boolean(value))}>
                {text}
              </button>
            ))}
          </div>
        )}
        <LineChart label="Total over time" points={points} format={rm} short={shortRm} />
        <p className="text-[10px] text-zinc-600">Flat stretches mean nothing was recorded then.{grams && ' The line leaves gold out.'}</p>

        {data.total_sen > 0 && (
          <div className="border-t border-zinc-800/50 pt-3">
            <div className="flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
              {data.sections.map((s, i) => s.total_sen > 0 && <span key={s.purpose} className={SHADES[i]} style={{ width: `${(s.total_sen / data.total_sen) * 100}%` }} />)}
            </div>
            <dl className="mt-2 space-y-1">
              {data.sections.map((s, i) => (
                <div key={s.purpose} className="flex items-center gap-2 text-xs">
                  <i className={`size-2.5 shrink-0 ${SHADES[i]}`} aria-hidden />
                  <dt className="flex-1 text-zinc-400">{PURPOSE[s.purpose]}</dt>
                  <dd className="tabular-nums text-zinc-200">{rm(s.total_sen)}</dd>
                  <dd className="w-9 text-right tabular-nums text-zinc-500">{s.share_pct}%</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 border-t border-zinc-800/50 pt-3">
          <Figure label={`Put in during ${data.today.slice(0, 4)}`} value={rm(data.year.put_in_sen)} />
          <Figure label="Earned" value={rm(data.year.earned_sen)} />
          {goals.length > 0 && <Figure label="Goals reached" value={`${reached} of ${goals.length}`} />}
        </div>
        {data.year.unexplained > 0 && (
          <p className="text-xs text-zinc-500">
            {data.year.unexplained} balance difference{data.year.unexplained === 1 ? ' is' : 's are'} not counted yet. Open the account and say where it came from.
          </p>
        )}
        {data.history.length > 0 && <p className="text-[10px] text-zinc-600">Records from {shortMonth(data.history[0]!.month)}.</p>}
      </Card>

      <Card>
        <p className="text-sm text-zinc-300">
          {stale > 0 ? `${stale} balance${stale === 1 ? ' is' : 's are'} over a month old.` : 'Your balances are up to date.'}
        </p>
        <button type="button" className={`${quiet} mt-1 underline underline-offset-4`} onClick={onUpdateAll}>Update all balances</button>
      </Card>

    </div>
  )
}
