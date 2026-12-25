/** Claude's view of a year: the summary always in view, tabs of equal weight, what to check, and the button that writes it. */
import type { ReactNode } from 'react'
import { Tabs, type Tab } from './Tabs.tsx'
import { Card, Section } from './ui.tsx'

function Points({ points }: { points: { title: string; detail: string }[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-5 md:grid-cols-3">
      {points.map((p) => (
        <li key={p.title} className="border-t border-zinc-700 pt-3">
          <h3 className="text-base font-medium leading-snug text-zinc-100">{p.title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{p.detail}</p>
        </li>
      ))}
    </ul>
  )
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="grid gap-x-8 gap-y-5 md:grid-cols-3">
      {steps.map((step, i) => (
        <li key={step} className="border-t border-zinc-700 pt-3">
          <span aria-hidden className="text-2xl font-semibold tabular-nums text-zinc-600">{i + 1}</span>
          <p className="mt-1 text-sm leading-relaxed text-zinc-200">{step}</p>
        </li>
      ))}
    </ol>
  )
}

/** A tab of points or of numbered steps; empty ones are left out by `Verdict`. */
export const pointsTab = (id: string, title: string, points: { title: string; detail: string }[]): Tab => ({ id, title, count: points.length, content: <Points points={points} /> })
export const stepsTab = (id: string, title: string, steps: string[]): Tab => ({ id, title, count: steps.length, content: <Steps steps={steps} /> })

export function Verdict({ summary, tabs, check = [], label = 'Claude’s view of the year', above, between, below, children }: {
  /** Absent until it is written. */
  summary: string | undefined
  tabs: Tab[]
  /** What only the user can settle. */
  check?: { key: string; text: ReactNode }[]
  /** What the tabs are of. */
  label?: string
  /** Shown whether or not it is written; `between` sits after the summary, `below` after the tabs. */
  above?: ReactNode
  between?: ReactNode
  below?: ReactNode
  /** The line that says when it was written, with its button. It leads, so an old view is known before it is read. */
  children: ReactNode
}) {
  const shown = tabs.filter((t) => t.count !== 0)
  return (
    <Section title="Claude’s view" icon="ai" label="Claude’s view">
      <Card className="p-5">
        <div className="mb-5 border-b border-zinc-800/50 pb-3">{children}</div>
        {above && <div className="mb-5">{above}</div>}
        {summary && (
          <>
            <p className="mb-3 max-w-4xl text-sm leading-relaxed text-zinc-300">{summary}</p>
            {between}
            <Tabs label={label} tabs={shown} />
            {check.length > 0 && (
              <div className="mt-6 border-t border-zinc-800/50 pt-4 text-sm">
                <h3 className="text-xs uppercase tracking-wider text-zinc-500">To check</h3>
                <ul className="mt-2 grid gap-x-8 gap-y-2 text-zinc-400 md:grid-cols-2">
                  {check.map((c) => <li key={c.key}>{c.text}</li>)}
                </ul>
              </div>
            )}
          </>
        )}
        {below}
      </Card>
    </Section>
  )
}
