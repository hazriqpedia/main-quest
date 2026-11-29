/** Pieces shared by Claude's view on the Life tabs and on the Dashboard. */
import type { ReactNode } from 'react'
import type { LifeView } from '../../../shared.ts'

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-zinc-800/50 pt-4">
      <h3 className="mb-2 text-sm font-medium text-zinc-100">{title}</h3>
      {children}
    </div>
  )
}

export function Points({ points }: { points: { title: string; detail: string }[] }) {
  return (
    <ul className="space-y-3 border-l border-zinc-800 pl-4">
      {points.map((p) => (
        <li key={p.title} className="text-sm leading-relaxed">
          <span className="block font-medium text-zinc-100">{p.title}</span>
          <span className="text-zinc-400">{p.detail}</span>
        </li>
      ))}
    </ul>
  )
}

const WHEN = [
  ['week', 'This week'],
  ['month', 'This month'],
  ['later', 'After that'],
] as const

export const hasNext = (next: LifeView['goals']['next']) => WHEN.some(([key]) => next[key].length > 0)

export function Next({ next }: { next: LifeView['goals']['next'] }) {
  return (
    <div className="space-y-3">
      {WHEN.map(
        ([key, title]) =>
          next[key].length > 0 && (
            <div key={key}>
              <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">{title}</p>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-300">
                {next[key].map((step) => <li key={step}>{step}</li>)}
              </ul>
            </div>
          ),
      )}
    </div>
  )
}

export function Cheer({ children }: { children: ReactNode }) {
  return <p className="border-l-2 border-zinc-300 pl-3 text-sm leading-relaxed text-zinc-200">{children}</p>
}
