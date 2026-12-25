/**
 * Weigh-ins over time against the goal. One solid line for what happened; a dashed one from the
 * start of the goal to its date; flat guides for the goal and the Hajj screening weight. Spacing
 * is by real dates. Greys only, named in the key.
 */
import { useState } from 'react'
import { toggleOff, toggleOn } from '../../form.ts'
import { shortDate } from '../../format.ts'

const HEIGHT = 180
const day = (date: string) => Date.parse(date) / 86_400_000

export function WeightChart({ weighIns: every, goal, screening, today }: {
  weighIns: { date: string; kg: number }[]
  goal: { target_kg: number; by?: string; start_kg: number; start_date: string } | undefined
  screening: number | null
  today: string
}) {
  const [at, setAt] = useState<number>()
  const [all, setAll] = useState(false)
  // Years of weigh-ins would squash the goal into a corner, so one year shows unless asked.
  const recent = every.filter((w) => day(today) - day(w.date) <= 366)
  const older = recent.length > 0 && recent.length < every.length
  const weighIns = older && !all ? recent : every
  if (!weighIns.length) return <p className="text-xs text-zinc-500">Add a weigh-in to start the line.</p>

  const first = day(weighIns[0]!.date)
  const last = Math.max(day(today), goal?.by ? day(goal.by) : 0, day(weighIns.at(-1)!.date), first + 30)
  // The screening guide is a target only while you are above it, and near enough not to flatten the line.
  const now = weighIns.at(-1)!.kg
  const guide = screening !== null && now > screening && now - screening < 40 ? screening : null
  const values = [...weighIns.map((w) => w.kg), ...(goal ? [goal.target_kg, goal.start_kg] : []), ...(guide === null ? [] : [guide])]
  const base = Math.floor((Math.min(...values) - 3) / 5) * 5
  const top = Math.ceil((Math.max(...values) + 3) / 5) * 5
  const x = (days: number) => ((days - first) / (last - first)) * 100
  const y = (kg: number) => HEIGHT - ((kg - base) / (top - base)) * HEIGHT

  const shown = at === undefined ? weighIns.length - 1 : Math.min(at, weighIns.length - 1)
  const point = weighIns[shown]!
  const nearest = (clientX: number, box: DOMRect) => {
    const days = first + ((clientX - box.left) / box.width) * (last - first)
    setAt(weighIns.reduce((best, w, i) => (Math.abs(day(w.date) - days) < Math.abs(day(weighIns[best]!.date) - days) ? i : best), 0))
  }
  const label = `Weight over time: ${weighIns[0]!.kg} kg on ${shortDate(weighIns[0]!.date)} to ${weighIns.at(-1)!.kg} kg on ${shortDate(weighIns.at(-1)!.date)}${goal ? `, goal ${goal.target_kg} kg${goal.by ? ` by ${shortDate(goal.by)}` : ''}` : ''}`
  // Two guides close together would print over each other, so the lower one's words go under its line.
  const crowded = goal && guide !== null && Math.abs(y(goal.target_kg) - y(guide)) < 14
  const guides = [
    ...(goal ? [{ kg: goal.target_kg, text: `Goal ${goal.target_kg}`, line: 'stroke-zinc-400' }] : []),
    ...(guide === null ? [] : [{ kg: guide, text: `Hajj check ${guide}`, line: 'stroke-zinc-700' }]),
  ]

  return (
    <>
      {older && (
        <div className="mb-2 flex justify-end gap-1.5">
          {([['1 year', false], ['All', true]] as const).map(([text, value]) => (
            <button key={text} type="button" aria-pressed={all === value} className={all === value ? toggleOn : toggleOff} onClick={() => { setAll(value); setAt(undefined) }}>
              {text}
            </button>
          ))}
        </div>
      )}
    <figure className="m-0">
      <figcaption className="mb-2 flex justify-between text-xs">
        <span className="tabular-nums text-zinc-200">{point.kg} kg</span>
        <span className="text-zinc-500">{shortDate(point.date)}</span>
      </figcaption>
      <div className="flex gap-2">
        <div className="relative w-8 shrink-0 text-right text-[10px] tabular-nums text-zinc-600" style={{ height: HEIGHT }} aria-hidden>
          {[top, (top + base) / 2, base].map((kg) => <span key={kg} className="absolute right-0 -translate-y-1/2" style={{ top: y(kg) }}>{kg}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="img"
            aria-label={label}
            tabIndex={0}
            className="relative cursor-crosshair touch-pan-y outline-none focus-visible:ring-1 focus-visible:ring-zinc-600"
            style={{ height: HEIGHT }}
            onPointerMove={(e) => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setAt(undefined)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              setAt(Math.max(0, Math.min(weighIns.length - 1, shown + (e.key === 'ArrowLeft' ? -1 : 1))))
            }}
          >
            <svg width="100%" height={HEIGHT} viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" className="overflow-visible" aria-hidden>
              {[top, (top + base) / 2, base].map((kg) => (
                <line key={kg} x1="0" x2="100" y1={y(kg)} y2={y(kg)} className="stroke-zinc-800" vectorEffect="non-scaling-stroke" />
              ))}
              {guides.map((g) => (
                <line key={g.text} x1="0" x2="100" y1={y(g.kg)} y2={y(g.kg)} className={g.line} strokeDasharray="1 3" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              ))}
              {goal?.by && (
                <line data-testid="goal-path" x1={x(Math.max(day(goal.start_date), first))} y1={y(goal.start_kg)} x2={x(day(goal.by))} y2={y(goal.target_kg)} className="stroke-zinc-500" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
              )}
              <polyline points={weighIns.map((w) => `${x(day(w.date))},${y(w.kg)}`).join(' ')} fill="none" className="stroke-zinc-100" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {at !== undefined && <line x1={x(day(point.date))} x2={x(day(point.date))} y1="0" y2={HEIGHT} className="stroke-zinc-700" vectorEffect="non-scaling-stroke" />}
            </svg>
            {weighIns.map((w, i) => (
              <span key={w.date} aria-hidden className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100 ${i === shown ? 'size-2.5 ring-2 ring-zinc-950' : 'size-1.5'}`} style={{ left: `${x(day(w.date))}%`, top: y(w.kg) }} />
            ))}
            {guides.map((g) => (
              <span key={g.text} aria-hidden className={`pointer-events-none absolute left-1 text-[10px] text-zinc-500 ${crowded && g.kg === Math.min(...guides.map((o) => o.kg)) ? 'pt-0.5' : '-translate-y-full pb-0.5'}`} style={{ top: y(g.kg) }}>{g.text}</span>
            ))}
          </div>
          <div className="relative mt-1 flex justify-between text-[10px] text-zinc-600" aria-hidden>
            <span>{shortDate(weighIns[0]!.date)}</span>
            <span>{shortDate(new Date(last * 86_400_000).toISOString().slice(0, 10))}</span>
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-zinc-100" />You</span>
        {goal?.by && <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-zinc-500" />Pace to your goal</span>}
        {guides.length > 0 && <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dotted border-zinc-500" />Targets</span>}
      </div>
    </figure>
    </>
  )
}
