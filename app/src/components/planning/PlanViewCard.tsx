/** Claude's view of the plan. What to question is open; the rest is folded. */
import type { ReactNode } from 'react'
import type { PlanViewData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { Questions } from '../about/Questions.tsx'
import { Card, Tag } from '../ui.tsx'

const command = <code className="text-zinc-300">/plan-review</code>

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-zinc-800/50 pt-3">
      <h3 className="mb-2 text-sm font-medium text-zinc-100">{title}</h3>
      {children}
    </div>
  )
}

function Points({ points }: { points: { title: string; detail: string }[] }) {
  return (
    <ul className="space-y-3 border-l border-zinc-800 pl-4">
      {points.map((point) => (
        <li key={point.title} className="text-sm leading-relaxed">
          <p className="text-zinc-200">{point.title}</p>
          <p className="text-zinc-400">{point.detail}</p>
        </li>
      ))}
    </ul>
  )
}

export function PlanViewCard({ data }: { data: PlanViewData }) {
  const { view, outdated, problem } = data

  return (
    <section aria-label="Claude’s view" className="mb-6">
      <Card className="space-y-4 p-5">
        <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
          Claude’s view {view && outdated && <Tag>older</Tag>}
          <a href="#/ask" className="ml-auto normal-case tracking-normal text-zinc-400 underline hover:text-zinc-100">Ask about this plan</a>
        </p>
        {problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{problem}</p>}
        {!view ? (
          <p className="text-sm text-zinc-500">No written view yet. Run {command} in Claude Code, and it will question this plan against your records.</p>
        ) : (
          <>
            {outdated && <p className="text-xs text-zinc-500">The plan has changed since this was written on {shortDate(view.written_on)}. Run {command} again.</p>}
            <p className="text-sm leading-relaxed text-zinc-200">{view.summary}</p>
            {view.questioning.length > 0 && (
              <Part title="Worth questioning">
                <div className="space-y-1 border-l border-zinc-800 pl-4">
                  {view.questioning.map((point) => (
                    <details key={point.title} className="text-sm leading-relaxed">
                      <summary className="cursor-pointer text-zinc-200 hover:text-zinc-100">{point.title}</summary>
                      <p className="pb-2 text-zinc-400">{point.detail}</p>
                    </details>
                  ))}
                </div>
              </Part>
            )}
            <details className="border-t border-zinc-800/50 pt-3">
              <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">
                What is working, what to try{view.questions.length > 0 && `, and ${view.questions.length} question${view.questions.length === 1 ? '' : 's'} for you`}
              </summary>
              <div className="mt-3 space-y-4">
                {view.working.length > 0 && (
                  <Part title="Working">
                    <Points points={view.working} />
                  </Part>
                )}
                {view.tries.length > 0 && (
                  <Part title="Try">
                    <Points points={view.tries.map((t) => ({ title: t.title, detail: `You get: ${t.gives} It costs: ${t.costs}` }))} />
                  </Part>
                )}
                {view.keep_going && (
                  <Part title="Keep going">
                    <p className="text-sm leading-relaxed text-zinc-400">{view.keep_going}</p>
                  </Part>
                )}
                {view.since_last && (
                  <Part title="Since last time">
                    <p className="text-sm leading-relaxed text-zinc-400">{view.since_last}</p>
                  </Part>
                )}
                {view.questions.length > 0 && (
                  <Part title="Questions for you">
                    <Questions questions={view.questions} />
                  </Part>
                )}
              </div>
            </details>
          </>
        )}
      </Card>
    </section>
  )
}
