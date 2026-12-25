/** A year of days as squares, a column a week. Hover or use the arrow keys to read a day; click to keep it. */
import { useState, type ReactNode } from 'react'
import { monthLabel } from '../format.ts'
import { Card } from './ui.tsx'

export const LEVEL = ['bg-zinc-800/70', 'bg-zinc-700', 'bg-zinc-500', 'bg-zinc-300', 'bg-white']
const HOLLOW = 'border border-zinc-800/80'
const STEP: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }

export const fullDay = (date: string) =>
  new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8))).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** One square and what it stands for. */
export function Key({ level, children }: { level: number | null; children: ReactNode }) {
  return <span className="flex items-center gap-1.5"><i aria-hidden className={`size-2.5 rounded-[2px] ${level === null ? `${HOLLOW} border-zinc-600` : LEVEL[level]}`} />{children}</span>
}

export function DayGrid<Day extends { date: string; level: number | null }>({ days, year, label, legend, hint, children }: {
  days: Day[]
  year: number
  label: string
  legend: ReactNode
  /** Shown until a day is picked. */
  hint: string
  /** What to say about the day picked. */
  children: (day: Day) => ReactNode
}) {
  const [over, setOver] = useState<number>()
  const [kept, setKept] = useState<number>()
  // Weeks run Monday to Sunday.
  const lead = (new Date(year, 0, 1).getDay() + 6) % 7
  const weeks = Math.ceil((lead + days.length) / 7)
  const at = over ?? kept
  const day = at === undefined ? undefined : days[at]
  const labels = days.flatMap((d, i) => (d.date.endsWith('-01') ? [{ month: d.date.slice(0, 7), column: Math.floor((lead + i) / 7) }] : []))
  const move = (by: number) => setKept(Math.max(0, Math.min(days.length - 1, (kept ?? days.findLastIndex((d) => d.level !== null)) + by)))

  return (
    <Card className="p-5">
      <div aria-hidden className="relative mb-1 h-4 text-[10px] text-zinc-500">
        {labels.map((l) => <span key={l.month} className="absolute" style={{ left: `${(l.column / weeks) * 100}%` }}>{monthLabel(l.month).slice(0, 3)}</span>)}
      </div>
      <div
        role="group"
        tabIndex={0}
        aria-label={label}
        className="grid grid-flow-col grid-rows-7 gap-[3px] rounded outline-none focus-visible:ring-1 focus-visible:ring-zinc-500 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950"
        style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
        onPointerLeave={() => setOver(undefined)}
        onKeyDown={(e) => {
          const by = STEP[e.key]
          if (by === undefined) return
          e.preventDefault()
          setOver(undefined)
          move(by)
        }}
      >
        {Array.from({ length: lead }, (_, i) => <i key={`lead${i}`} />)}
        {days.map((d, i) => (
          <i
            key={d.date}
            data-date={d.date}
            className={`aspect-square cursor-pointer rounded-[2px] ${d.level === null ? HOLLOW : LEVEL[d.level]} ${i === at ? 'outline outline-2 outline-offset-1 outline-zinc-400' : ''}`}
            onPointerEnter={() => setOver(i)}
            onClick={() => setKept(i === kept ? undefined : i)}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-zinc-400">{legend}</div>
      <div role="status" className="mt-3 min-h-16 border-t border-zinc-800/50 pt-3 text-sm">
        {day ? children(day) : <p className="text-zinc-500">{hint}</p>}
      </div>
    </Card>
  )
}
