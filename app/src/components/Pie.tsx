/**
 * A ring of parts of a whole, and the rows of its key. Pointing at a slice lights its row and the other
 * way round, and the middle says which it is. A circle of radius 15.9 is 100 round, so each part's
 * length is its percentage.
 */
import type { ReactNode } from 'react'
import { rm } from '../format.ts'
import { partAt } from '../pie.ts'

/** Only to tell parts apart: never good or bad, and only on a pie and its key. Distinct for red-green colour blindness too. */
export const SLICES = ['text-[#3b82f6]', 'text-[#db2777]', 'text-[#0891b2]', 'text-[#9333ea]', 'text-[#0d9488]']
/** Past the last colour. */
export const MORE = 'text-zinc-500'
/** What no part has taken. */
export const REST = 'text-zinc-700'

export interface Part {
  key: string
  name: string
  size: number
  /** Share of the whole, worked out by the script. */
  pct: number
  /** A text colour: the ring takes the current one. */
  colour: string
}

const said = (part: Part) => (part.pct < 1 ? '<1%' : `${part.pct}%`)

export function Pie({ label, parts, at, onAt, children }: {
  label: string
  parts: Part[]
  /** The part pointed at, on the ring or in the key. */
  at: string | undefined
  onAt: (key: string | undefined) => void
  /** What the middle says when nothing is pointed at. */
  children?: ReactNode
}) {
  const drawn = parts.filter((p) => p.size > 0)
  const whole = drawn.reduce((total, p) => total + p.size, 0)
  /** Where each part starts: the ones before it. */
  const startOf = (index: number) => (drawn.slice(0, index).reduce((total, p) => total + p.size, 0) / whole) * 100
  const active = drawn.find((p) => p.key === at)
  const step = (by: number) => {
    const now = drawn.findIndex((p) => p.key === at)
    onAt(drawn[now < 0 ? (by > 0 ? 0 : drawn.length - 1) : (now + by + drawn.length) % drawn.length]?.key)
  }
  return (
    <div
      className="relative mx-auto my-3 size-40"
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        onAt(partAt(drawn, ((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1))
      }}
      onPointerLeave={() => onAt(undefined)}
    >
      <svg
        role="img"
        aria-label={label}
        tabIndex={0}
        viewBox="0 0 42 42"
        className="size-full -rotate-90 rounded-full outline-none focus-visible:ring-1 focus-visible:ring-zinc-500"
        onKeyDown={(e) => {
          if (e.key === 'Escape') return onAt(undefined)
          const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
          if (!by) return
          e.preventDefault()
          step(by)
        }}
        onBlur={() => onAt(undefined)}
      >
        {drawn.map((p, i) => {
          const length = Math.max((p.size / whole) * 100 - 0.6, 0.4)
          const dim = active && active !== p && p.colour !== REST
          const colour = active === p && p.colour === REST ? 'text-zinc-500' : p.colour
          return <circle key={p.key} data-part={p.key} cx="21" cy="21" r="15.915" fill="none" stroke="currentColor" strokeWidth={active === p ? 7.5 : 6} strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-startOf(i)} className={`transition-all duration-150 motion-reduce:transition-none ${colour} ${dim ? 'opacity-30' : ''}`} />
        })}
      </svg>
      <div aria-hidden={active ? true : undefined} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-xs text-zinc-500">
        {active ? (
          <>
            <span className="max-w-20 truncate text-zinc-400">{active.name}</span>
            <span className="text-2xl font-semibold tabular-nums text-zinc-100">{said(active)}</span>
            <span className="tabular-nums text-zinc-400">{rm(active.size)}</span>
          </>
        ) : children}
      </div>
    </div>
  )
}

/** One line of the sum under a pie. With a `part` it is also the key to that slice. */
export function KeyRow({ name, value, part, at, onAt, className = '' }: {
  name: string
  value: string
  part?: Part | undefined
  at?: string | undefined
  onAt?: ((key: string | undefined) => void) | undefined
  className?: string
}) {
  const on = part !== undefined && part.key === at
  return (
    <div
      className={`-mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-[3px] transition-colors duration-150 motion-reduce:transition-none ${on ? 'bg-zinc-800/50 !text-zinc-100' : ''} ${className}`}
      onPointerEnter={() => onAt?.(part?.key)}
    >
      <dt className="flex min-w-0 items-center gap-1.5">
        {part && <i aria-hidden className={`inline-block size-2.5 shrink-0 rounded-sm bg-current ${part.colour}`} />}
        <span className="truncate">{name}</span>
      </dt>
      <dd className="tabular-nums">{value}{part && <span className="sr-only">, {said(part)} of pay</span>}</dd>
    </div>
  )
}
