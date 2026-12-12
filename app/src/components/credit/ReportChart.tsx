/**
 * One figure across the yearly credit reports: a single line, a mark on every report, spaced by the
 * real time between reports (a gap of two years looks like two years). Optional guide lines, such as the
 * edge of a score band or the comfortable card use, are named at the right. Greys only. Move across it, or
 * use the arrow keys, to read a report; the table beside it holds the same figures as text. The only
 * arithmetic here is scaling to the picture.
 */
import { useState } from 'react'
import { shortDate } from '../../format.ts'

export interface ReportPoint {
  date: string
  value: number
}
export interface Guide {
  value: number
  label: string
}

const HEIGHT = 120
const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000

export function ReportChart({ title, points, guides = [], format, zero = false }: {
  title: string
  points: ReportPoint[]
  guides?: Guide[]
  format: (value: number) => string
  /** Start the scale at zero (money, shares) rather than just under the lowest value. */
  zero?: boolean
}) {
  const [at, setAt] = useState<number>()
  if (points.length < 2) return <p className="text-xs text-zinc-500">{title}: a graph appears once there are two reports.</p>

  const values = points.map((p) => p.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = Math.max((high - low) * 0.25, high * 0.02, 1)
  const bottom = zero ? 0 : low - pad
  const top = high + pad
  const inside = guides.filter((g) => g.value > bottom && g.value < top)
  const first = day(points[0]!.date)
  const span = Math.max(day(points.at(-1)!.date) - first, 1)
  const x = (p: ReportPoint) => ((day(p.date) - first) / span) * 100
  const y = (value: number) => HEIGHT - ((value - bottom) / (top - bottom)) * HEIGHT

  const shown = at ?? points.length - 1
  const point = points[shown]!
  const move = (clientX: number, box: DOMRect) => {
    const target = ((clientX - box.left) / box.width) * 100
    let nearest = 0
    points.forEach((p, i) => {
      if (Math.abs(x(p) - target) < Math.abs(x(points[nearest]!) - target)) nearest = i
    })
    setAt(nearest)
  }

  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[10px] uppercase tracking-wider text-zinc-500">{title}</span>
        <span className="text-xs tabular-nums text-zinc-200">
          {format(point.value)} <span className="text-zinc-500">· {shortDate(point.date)}</span>
        </span>
      </figcaption>
      <div
        role="img"
        tabIndex={0}
        aria-label={`${title}: ${points.map((p) => `${format(p.value)} on ${shortDate(p.date)}`).join(', then ')}`}
        className="relative mr-14 cursor-crosshair touch-pan-y outline-none focus-visible:ring-1 focus-visible:ring-zinc-600"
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
          <line x1="0" x2="100" y1={HEIGHT} y2={HEIGHT} className="stroke-zinc-800" vectorEffect="non-scaling-stroke" />
          {inside.map((g) => (
            <line key={g.label} x1="0" x2="100" y1={y(g.value)} y2={y(g.value)} className="stroke-zinc-700" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          ))}
          <polyline points={points.map((p) => `${x(p)},${y(p.value)}`).join(' ')} fill="none" className="stroke-zinc-100" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {at !== undefined && <line x1={x(point)} x2={x(point)} y1="0" y2={HEIGHT} className="stroke-zinc-600" vectorEffect="non-scaling-stroke" />}
        </svg>
        {points.map((p, i) => (
          <span key={p.date} aria-hidden className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-zinc-950 ${i === shown ? 'size-2.5 bg-zinc-100' : 'size-2 bg-zinc-400'}`} style={{ left: `${x(p)}%`, top: y(p.value) }} />
        ))}
        {inside.map((g) => (
          <span key={g.label} aria-hidden className="pointer-events-none absolute left-full ml-2 -translate-y-1/2 whitespace-nowrap text-[10px] text-zinc-500" style={{ top: y(g.value) }}>{g.label}</span>
        ))}
      </div>
      <div className="relative mr-14 mt-1.5 h-4 text-[10px] text-zinc-600" aria-hidden>
        {points.map((p) => (
          <span key={p.date} className="absolute whitespace-nowrap" style={{ left: `${x(p)}%`, transform: `translateX(-${x(p)}%)` }}>{p.date.slice(0, 4)}</span>
        ))}
      </div>
    </figure>
  )
}
