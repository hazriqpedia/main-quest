/**
 * Weigh-ins over time against the goal. A solid line for what happened, dimmed where nobody weighed in
 * for two months; a dashed one from the start of the goal to its date; a ring for the next small step.
 * Spacing is by real dates. Greys only, named in the key.
 */
import { useState } from 'react'
import { toggleOff, toggleOn } from '../../form.ts'
import { shortDate } from '../../format.ts'

const HEIGHT = 220
/** Between weigh-ins further apart than this the line is a guess. */
const GAP_DAYS = 60
/** How much from before the goal is shown with it. */
const LEAD_DAYS = 120
const day = (date: string) => Date.parse(date) / 86_400_000

export function WeightChart({ weighIns: every, goal, next, today }: {
  weighIns: { date: string; kg: number }[]
  goal: { target_kg: number; by?: string; start_kg: number; start_date: string } | undefined
  next: { kg: number; by: string | null } | null
  today: string
}) {
  const [at, setAt] = useState<number>()
  const [all, setAll] = useState(false)
  // Years of weigh-ins would squash the goal into a corner, so they show only when asked for.
  const recent = every.filter((w) => (goal ? day(goal.start_date) - day(w.date) <= LEAD_DAYS : day(today) - day(w.date) <= 366))
  const older = recent.length > 0 && recent.length < every.length
  const weighIns = older && !all ? recent : every
  if (!weighIns.length) return <p className="text-xs text-zinc-500">Add a weigh-in to start the line.</p>

  const first = day(weighIns[0]!.date)
  const last = Math.max(day(today), goal?.by ? day(goal.by) : 0, day(weighIns.at(-1)!.date), first + 30)
  const values = [...weighIns.map((w) => w.kg), ...(goal ? [goal.target_kg, goal.start_kg] : [])]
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
  const guides = goal ? [{ kg: goal.target_kg, text: `Goal ${goal.target_kg}`, line: 'stroke-zinc-400' }] : []
  /** Where the dashed path crosses the next step, unless it has a date of its own. */
  const ring = goal?.by && next && next.kg !== goal.target_kg
    ? { kg: next.kg, at: next.by ? day(next.by) : day(goal.start_date) + ((goal.start_kg - next.kg) / (goal.start_kg - goal.target_kg)) * (day(goal.by) - day(goal.start_date)) }
    : null
  const segments = weighIns.slice(1).map((w, i) => ({ from: weighIns[i]!, to: w, seen: day(w.date) - day(weighIns[i]!.date) <= GAP_DAYS }))
  const gaps = segments.some((s) => !s.seen)

  return (
    <>
      {older && (
        <div className="mb-2 flex justify-end gap-1.5">
          {([[goal ? 'This goal' : '1 year', false], ['All years', true]] as const).map(([text, value]) => (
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
        <div className="relative w-8 shrink-0 text-right text-xs tabular-nums text-zinc-500" style={{ height: HEIGHT }} aria-hidden>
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
              {segments.map((s) => (
                <line key={s.to.date} x1={x(day(s.from.date))} y1={y(s.from.kg)} x2={x(day(s.to.date))} y2={y(s.to.kg)} className={s.seen ? 'stroke-zinc-100' : 'stroke-zinc-700'} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              ))}
              {at !== undefined && <line x1={x(day(point.date))} x2={x(day(point.date))} y1="0" y2={HEIGHT} className="stroke-zinc-700" vectorEffect="non-scaling-stroke" />}
            </svg>
            {weighIns.map((w, i) => (
              <span key={w.date} aria-hidden className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100 ${i === shown ? 'size-2.5 ring-2 ring-zinc-950' : 'size-1.5'}`} style={{ left: `${x(day(w.date))}%`, top: y(w.kg) }} />
            ))}
            {guides.map((g) => (
              <span key={g.text} aria-hidden className="pointer-events-none absolute left-1 -translate-y-full pb-0.5 text-xs text-zinc-400" style={{ top: y(g.kg) }}>{g.text}</span>
            ))}
            {ring && (
              <span aria-hidden data-testid="next-step" className="pointer-events-none absolute" style={{ left: `${x(ring.at)}%`, top: y(ring.kg) }}>
                <i className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-100 bg-[#09090b]" />
                <span className="absolute bottom-2 left-2 whitespace-nowrap text-xs tabular-nums text-zinc-200">{ring.kg} next</span>
              </span>
            )}
          </div>
          <div className="relative mt-1 flex justify-between text-xs text-zinc-500" aria-hidden>
            <span>{shortDate(weighIns[0]!.date)}</span>
            <span>{shortDate(new Date(last * 86_400_000).toISOString().slice(0, 10))}</span>
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-zinc-100" />You</span>
        {goal?.by && <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-zinc-500" />Pace to your goal</span>}
        {ring && <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full border-2 border-zinc-100" />Next small step</span>}
        {gaps && <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-zinc-700" />No weigh-ins for 2 months or more</span>}
      </div>
    </figure>
    </>
  )
}
