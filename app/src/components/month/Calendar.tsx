/** The month as a small calendar: payday and due days. A day turns white once everything due on it is ticked. */
import { useState } from 'react'
import { lastDay } from '../../../../core/month.ts'
import { dayLabel } from '../../format.ts'
import { Icon } from '../icons.tsx'
import { Card } from '../ui.tsx'
import { nameOf } from './words.ts'

export interface Due {
  date: string
  name: string
  done: boolean
}

export function Calendar({ month, today, payday, due, locked }: { month: string; today: string; payday: string | null; due: Due[]; locked: boolean }) {
  const [picked, setPicked] = useState<string>()
  // Weeks run Monday to Sunday.
  const lead = (new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).getDay() + 6) % 7
  const days = Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const said = (date: string) => {
    const items = due.filter((d) => d.date === date)
    return [...(date === payday ? ['Payday'] : []), ...items.map((d) => `${d.name}, ${d.done ? 'ticked' : 'to pay'}`)].join('; ')
  }

  return (
    <section aria-label={`Your ${nameOf(month)}`}>
      <Card>
        <h2 className="mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
          <Icon name="calendar" size={13} />
          Your {nameOf(month)}
        </h2>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] tabular-nums">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} aria-hidden className="text-zinc-500">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`lead${i}`} />)}
          {days.map((date) => {
            const items = due.filter((d) => d.date === date)
            const done = items.length > 0 && items.every((d) => d.done)
            const look = done
              ? 'bg-zinc-100 text-zinc-900'
              : items.length > 0
                ? 'border border-zinc-400 text-zinc-100'
                : date === payday
                  ? 'border border-dashed border-zinc-500 text-zinc-300'
                  : 'text-zinc-500'
            const shape = `flex aspect-square items-center justify-center rounded-md ${look} ${date === today ? 'font-bold underline underline-offset-2' : ''}`
            const text = said(date)
            return text ? (
              <button key={date} type="button" className={`${shape} cursor-pointer`} aria-label={`${dayLabel(date)}: ${text}`} title={text} onClick={() => setPicked(date)}>
                {Number(date.slice(8))}
              </button>
            ) : (
              <span key={date} className={shape}>{Number(date.slice(8))}</span>
            )
          })}
        </div>
        <p role="status" className="mt-3 min-h-4 text-xs text-zinc-400">
          {picked ? `${dayLabel(picked)}: ${said(picked)}` : !locked && due.some((d) => !d.done) && 'Outlined days have something due. They fill in as you tick.'}
        </p>
      </Card>
    </section>
  )
}
