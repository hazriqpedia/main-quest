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

export function Verdict({ summary, tabs, check = [], children }: {
  /** Absent until it is written. */
  summary: string | undefined
  tabs: Tab[]
  /** What only the user can settle. */
  check?: { key: string; text: ReactNode }[]
  /** The line that says when it was written, with its button. */
  children: ReactNode
}) {
  const shown = tabs.filter((t) => t.count !== 0)
  return (
    <Section title="Claude’s view" icon="analysis" label="Claude’s view">
      <Card className="p-5">
        {summary && (
          <>
            <p className="mb-3 max-w-4xl text-sm leading-relaxed text-zinc-300">{summary}</p>
            <Tabs label="Claude’s view of the year" tabs={shown} />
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
        <div className={summary ? 'mt-5 border-t border-zinc-800/50 pt-3' : ''}>{children}</div>
      </Card>
    </Section>
  )
}
