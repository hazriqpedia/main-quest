/** Twelve columns of what was bought, each saying how much of its month is known. Pick one to see what made it. */
import { useState } from 'react'
import type { MoneyYearData } from '../../../shared.ts'
import { dayLabel, monthLabel, rm, wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'

type Spending = MoneyYearData['spending']
type Month = Spending['months'][number]

const HEIGHT = 150
const FILL = { full: 'bg-zinc-200', part: 'bg-zinc-500', cards: 'border border-b-0 border-dashed border-zinc-500 bg-zinc-800/60', none: '' }
const KEY = { full: 'Whole month', part: 'Part of a month', cards: 'Cards only', none: 'Not recorded' }

function covered(m: Month, running: boolean): string {
  if (m.cover === 'none') return 'Nothing is recorded for this month.'
  const span = m.days ? `${dayLabel(m.days.from)} to ${dayLabel(m.days.to)}` : ''
  if (m.cover === 'cards') return `From card statements only, ${span}. Cash and transfers are not in it, so it is not compared.`
  if (m.cover === 'part') return `Recorded ${span}${running ? ', so far' : ''}. Not a whole month, so it is not compared.`
  return 'Belanja covers the whole month.'
}

export function Months({ spending, turns, onReview, today }: {
  spending: Spending
  /** What Claude says happened in a month. */
  turns: { month: string; text: string }[]
  onReview: string[]
  today: string
}) {
  const { months, usual_month_sen: usual } = spending
  const [chosen, setChosen] = useState<string>()
  const max = Math.max(1, ...months.map((m) => m.bought_sen ?? 0))
  const height = (sen: number) => Math.round((Math.max(sen, 0) / max) * HEIGHT)
  const month = months.find((m) => m.month === chosen)
  const missing = spending.missing?.months.find((m) => m.month === chosen)
  const used = (['full', 'part', 'cards', 'none'] as const).filter((c) => months.some((m) => m.cover === c))

  return (
    <Card className="p-5">
      <div className="relative">
        {usual !== null && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-500" style={{ bottom: height(usual) + 24 }} />
        )}
        <div className="grid grid-cols-12 items-end gap-2" role="group" aria-label={`Bought by month in ${spending.year}`}>
          {months.map((m) => {
            const name = monthLabel(m.month).split(' ')[0]!
            const on = m.month === chosen
            return (
              <button
                key={m.month}
                type="button"
                aria-pressed={on}
                aria-label={`${name}: ${m.bought_sen === null ? 'not recorded' : `${rm(m.bought_sen)}, ${KEY[m.cover].toLowerCase()}`}`}
                className="group flex cursor-pointer flex-col items-center justify-end outline-none"
                style={{ height: HEIGHT + 48 }}
                onClick={() => setChosen(on ? undefined : m.month)}
              >
                {m.bought_sen !== null && <span className={`mb-1 text-xs tabular-nums ${on ? 'text-zinc-100' : 'text-zinc-400 group-hover:text-zinc-100'}`}>{wholeRm(m.bought_sen)}</span>}
                <span
                  className={`w-full max-w-10 rounded-t group-hover:brightness-125 group-focus-visible:ring-2 group-focus-visible:ring-zinc-400 ${m.cover === 'none' ? 'border-b border-zinc-700' : FILL[m.cover]}`}
                  style={{ height: m.bought_sen === null ? 1 : Math.max(2, height(m.bought_sen)) }}
                />
                <span className={`h-6 pt-1.5 text-xs ${on ? 'text-zinc-100' : 'text-zinc-500'}`}>{name.slice(0, 3)}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-400">
        {used.map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <i aria-hidden className={c === 'none' ? 'w-2.5 border-b border-zinc-600' : `size-2.5 ${FILL[c].replace('border-b-0 ', '')}`} />
            {KEY[c]}
          </span>
        ))}
        {usual !== null && <span className="flex items-center gap-1.5"><i aria-hidden className="w-4 border-t border-dashed border-zinc-500" />Usual month, {rm(usual)}</span>}
        <span className="ml-auto text-zinc-500">In RM. Pick a month to see what made it.</span>
      </div>

      <div role="status">
        {month && (
          <div className="mt-4 border-t border-zinc-800/50 pt-3 text-sm">
            <p className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium text-zinc-100">{monthLabel(month.month)}{month.bought_sen !== null && ` · ${rm(month.bought_sen)}`}</span>
              {onReview.includes(month.month) && <a href={`#/review/${month.month}`} className="text-xs text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">Open its review</a>}
            </p>
            <p className="mt-1 text-xs text-zinc-500">{covered(month, today.startsWith(month.month))}</p>
            {month.top.length > 0 && (
              <p className="mt-2 text-zinc-300">
                Mostly {month.top.map((t) => `${t.category} (${rm(t.sen)})`).join(', ')}.
                {month.biggest && ` Biggest buy: ${month.biggest.merchant}, ${rm(month.biggest.amount_sen)} on ${dayLabel(month.biggest.date)}.`}
              </p>
            )}
            {missing && <p className="mt-1 text-zinc-400">Your cards show {rm(missing.sen)} more, in {missing.count} {missing.count === 1 ? 'charge' : 'charges'}, that Belanja does not have.</p>}
            {month.bills_sen !== null && <p className="mt-1 text-zinc-400">Bills and loans on top: {rm(month.bills_sen)}.</p>}
          </div>
        )}
      </div>

      {turns.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-zinc-800/50 pt-3 text-sm" aria-label="What stood out">
          {turns.map((t) => (
            <li key={`${t.month}${t.text}`} className="flex gap-3">
              <span className="w-9 shrink-0 text-zinc-500">{monthLabel(t.month).slice(0, 3)}</span>
              <span className="text-zinc-300">{t.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
