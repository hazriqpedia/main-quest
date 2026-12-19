/**
 * Claude's view of the plan or of the loans, with what is worth a look first. Only the summary shows;
 * what to question and the rest are folded.
 */
import type { ReactNode } from 'react'
import type { PlanViewData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine, type RefreshKind } from '../RefreshLine.tsx'
import { Card } from '../ui.tsx'

/** An instant check, and where on the screen it points. */
export interface Look {
  code: string
  message: string
  /** A section of this page to open and scroll to. */
  section?: string
  /** Another screen to go to. */
  href?: string
}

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

const WORDS = {
  plan: { subject: 'a view of the plan', ask: 'Ask about this plan' },
  loans: { subject: 'a view of the loans', ask: 'Ask about these loans' },
  tax: { subject: 'a view of the tax records', ask: 'Ask about tax' },
  credit: { subject: 'a view of the credit reports', ask: 'Ask about credit' },
} as const

export function PlanViewCard({ data, onRefreshed, kind = 'plan', month, looks = [], onLook }: {
  data: PlanViewData
  onRefreshed: () => void
  kind?: Extract<RefreshKind, 'plan' | 'loans' | 'tax' | 'credit'>
  /** Tax only: any month of the year the view is about. */
  month?: string
  /** The instant checks, shown first. */
  looks?: Look[]
  onLook?: (section: string) => void
}) {
  const { view, outdated, problem } = data

  return (
    <section aria-label="Claude’s view" className="mb-6">
      <Card className="space-y-4 p-5">
        {looks.length > 0 && (
          <div aria-label="Worth a look">
            <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Worth a look</h2>
            <ul className="space-y-1.5 text-sm text-zinc-300">
              {looks.map((look) => (
                <li key={look.code}>
                  {look.section || look.href ? (
                    <a
                      href={look.href ?? `#${look.section}`}
                      className="underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100"
                      onClick={(event) => {
                        if (look.section) {
                          event.preventDefault()
                          onLook?.(look.section)
                        }
                      }}
                    >
                      {look.message}
                    </a>
                  ) : (
                    look.message
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className={`flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500 ${looks.length ? 'border-t border-zinc-800/50 pt-4' : ''}`}>
          Claude’s view
          <a href="#/ask" className="ml-auto normal-case tracking-normal text-zinc-400 underline hover:text-zinc-100">{WORDS[kind].ask}</a>
        </p>
        {problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{problem}</p>}
        <RefreshLine kind={kind} month={month} exists={Boolean(view)} written={view?.written_on} changed={outdated} subject={WORDS[kind].subject} onDone={onRefreshed} />
        {view && (
          <>
            <p className="text-sm leading-relaxed text-zinc-200">{view.summary}</p>
            {view.questioning.length > 0 && (
              <details className="border-t border-zinc-800/50 pt-3">
                <summary className="cursor-pointer text-sm font-medium text-zinc-100">Worth questioning · {view.questioning.length}</summary>
                <div className="mt-2 space-y-1 border-l border-zinc-800 pl-4">
                  {view.questioning.map((point) => (
                    <details key={point.title} className="text-sm leading-relaxed">
                      <summary className="cursor-pointer text-zinc-200 hover:text-zinc-100">{point.title}</summary>
                      <p className="pb-2 text-zinc-400">{point.detail}</p>
                    </details>
                  ))}
                </div>
              </details>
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
