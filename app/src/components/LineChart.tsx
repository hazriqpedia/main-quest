/**
 * A balance over months: one solid line, and optionally a dashed one for comparison. Greys only,
 * so the two differ by dash and are named in the key. Move across it (or use the arrow keys) to
 * read a month; the history list beside it gives the same figures as text.
 */
import { useState } from 'react'
import { shortMonth } from '../form.ts'

export interface Point {
  month: string
  value: number
}

const HEIGHT = 132

/** A round number at or above the largest value, for the top gridline. */
function ceiling(value: number): number {
  if (value <= 0) return 1
  const step = 10 ** Math.floor(Math.log10(value))
  return [1, 2, 2.5, 5, 10].map((n) => n * step).find((n) => n >= value)!
}

export function LineChart({ points, compare = [], label, compareLabel, format, short, title }: {
  points: Point[]
  compare?: Point[]
  label: string
  compareLabel?: string
  format: (value: number) => string
  /** For the axis. */
  short: (value: number) => string
  /** Shown above, when the panel holds more than one graph. */
  title?: string
}) {
  const [at, setAt] = useState<number>()
  if (points.length < 2) return <p className="text-xs text-zinc-500">A graph appears once there are two months to compare.</p>

  const top = ceiling(Math.max(...points.map((p) => p.value), ...compare.map((p) => p.value)))
  const x = (i: number) => (i / (points.length - 1)) * 100
  const y = (value: number) => HEIGHT - (Math.max(value, 0) / top) * HEIGHT
  const index = new Map(points.map((p, i) => [p.month, i]))
  const path = (list: Point[]) =>
    list.flatMap((p) => (index.has(p.month) ? [`${x(index.get(p.month)!)},${y(p.value)}`] : [])).join(' ')
  const other = new Map(compare.map((p) => [p.month, p.value]))

  // Years along the bottom; for short stretches, the two ends.
  const januaries = points.flatMap((p, i) => (p.month.endsWith('-01') ? [{ i, text: p.month.slice(0, 4) }] : []))
  const every = Math.ceil(januaries.length / 4)
  const ticks =
    januaries.length >= 2
      ? januaries.filter((_, n) => n % every === 0)
      : [{ i: 0, text: shortMonth(points[0]!.month) }, { i: points.length - 1, text: shortMonth(points.at(-1)!.month) }]

  const shown = at === undefined ? points.length - 1 : at
  const point = points[shown]!
  const move = (clientX: number, box: DOMRect) =>
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(((clientX - box.left) / box.width) * (points.length - 1)))))

  return (
    <figure className="m-0">
      {title && <p className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">{title}</p>}
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <span className="tabular-nums text-zinc-200">
          {format(point.value)}
          {other.has(point.month) && <span className="text-zinc-500"> · {compareLabel?.toLowerCase()} {format(other.get(point.month)!)}</span>}
        </span>
        <span className="text-zinc-500">{shortMonth(point.month)}</span>
      </figcaption>
      <div className="flex gap-2">
        <div className="relative w-10 shrink-0 text-right text-[10px] tabular-nums text-zinc-600" style={{ height: HEIGHT }} aria-hidden>
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: y(value) }}>{short(value)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="img"
            tabIndex={0}
            aria-label={`${label}: from ${format(points[0]!.value)} in ${shortMonth(points[0]!.month)} to ${format(points.at(-1)!.value)} in ${shortMonth(points.at(-1)!.month)}`}
            className="relative cursor-crosshair touch-pan-y outline-none focus-visible:ring-1 focus-visible:ring-zinc-600"
            style={{ height: HEIGHT }}
            onPointerMove={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setAt(undefined)}
            onBlur={() => setAt(undefined)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              setAt(Math.max(0, Math.min(points.length - 1, shown + (e.key === 'ArrowLeft' ? -1 : 1))))
            }}
          >
            <svg width="100%" height={HEIGHT} viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" className="overflow-visible" aria-hidden>
              {[top, top / 2, 0].map((value) => (
                <line key={value} x1="0" x2="100" y1={y(value)} y2={y(value)} className="stroke-zinc-800" vectorEffect="non-scaling-stroke" />
              ))}
              {compare.length > 1 && (
                <polyline points={path(compare)} fill="none" className="stroke-zinc-500" strokeWidth="2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
              )}
              <polyline points={path(points)} fill="none" className="stroke-zinc-100" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {at !== undefined && <line x1={x(shown)} x2={x(shown)} y1="0" y2={HEIGHT} className="stroke-zinc-600" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100 ring-2 ring-zinc-950" style={{ left: `${x(shown)}%`, top: y(point.value) }} />
          </div>
          <div className="relative mt-1 h-4 text-[10px] text-zinc-600" aria-hidden>
            {ticks.map(({ i, text }) => (
              <span key={text} className="absolute whitespace-nowrap" style={{ left: `${x(i)}%`, transform: `translateX(-${x(i)}%)` }}>{text}</span>
            ))}
          </div>
        </div>
      </div>
      {compare.length > 1 && (
        <div className="mt-1 flex gap-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-zinc-100" />{label.replace(/ over time$/, '')}</span>
          <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-zinc-500" />{compareLabel}</span>
        </div>
      )}
    </figure>
  )
}
