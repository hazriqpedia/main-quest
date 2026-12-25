/** The month's pay, statement and due days on one strip, then the next few. Greys: it does not know what is paid. */
import { lastDay } from '../../../core/month.ts'
import type { MonthDates, MonthMark } from '../../../domains/home/month-dates.ts'
import { dayLabel, monthLabel } from '../format.ts'
import { CardLabel } from './CardLabel.tsx'
import { Card } from './ui.tsx'

const LANES = [
  ['payday', 'Pay', 'size-2 rounded-full bg-zinc-100'],
  ['statement', 'Statement', 'size-2 rounded-full border border-zinc-300'],
  ['due', 'Card due', 'h-3 w-[3px] bg-zinc-300'],
  ['bill', 'Bills', 'size-[7px] bg-zinc-400'],
] as const

const said = (mark: MonthMark) => (mark.kind === 'payday' ? 'Payday' : mark.kind === 'bill' ? mark.name : `${mark.name} ${mark.kind}`)
const when = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)

export function YourMonth({ month, marks, coming, today, askPayday }: MonthDates & { today: string; /** Where nothing else asks for it: say that payday is missing. */ askPayday?: boolean }) {
  const noPayday = askPayday && !marks.some((m) => m.kind === 'payday')
  if (marks.length === 0 && !noPayday) return null
  const last = lastDay(month)
  const at = (date: string) => `${((Number(date.slice(8)) - 1) / (last - 1)) * 100}%`
  const lanes = LANES.filter(([kind]) => marks.some((m) => m.kind === kind))
  return (
    <section aria-label="Your month">
      <Card>
        <CardLabel icon="calendar">{`Your ${monthLabel(month).split(' ')[0]}`}</CardLabel>
        <div aria-hidden>
          {lanes.map(([kind, label, shape]) => (
            <div key={kind} className="flex items-center gap-2">
              <span className="w-16 text-xs text-zinc-500">{label}</span>
              <span className="relative mr-1 h-5 flex-1">
                <i className="absolute inset-x-0 top-1/2 h-px bg-zinc-800" />
                <i className="absolute inset-y-0 w-px bg-zinc-600" style={{ left: at(today) }} />
                {marks.filter((m) => m.kind === kind).map((m) => (
                  <i key={`${m.name}-${m.date}`} title={`${said(m)}, ${dayLabel(m.date)}`} className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${shape}`} style={{ left: at(m.date) }} />
                ))}
              </span>
            </div>
          ))}
          <div className="ml-[4.5rem] mr-1 flex justify-between text-[10px] tabular-nums text-zinc-500">
            <span>1</span>
            <span>{last}</span>
          </div>
        </div>
        <ul className="mt-3 divide-y divide-zinc-800 text-sm">
          {coming.map((m) => (
            <li key={`${m.kind}-${m.name}-${m.date}`} className="flex justify-between gap-3 py-1.5">
              <span className="min-w-0 truncate text-zinc-300">{said(m)} <span className="text-xs text-zinc-500">{dayLabel(m.date)}</span></span>
              <span className="shrink-0 text-xs text-zinc-400">{when(m.days)}</span>
            </li>
          ))}
        </ul>
        {noPayday && (
          <p className="mt-2 text-xs text-zinc-500">
            <a href="#/setup" className="text-zinc-300 underline">Set your payday in Setup</a> to see it here.
          </p>
        )}
      </Card>
    </section>
  )
}
