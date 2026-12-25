/**
 * What Claude thinks, kept short: two sentences, one question, and the rest folded. Goals, Career and
 * Health share it. What it says about one goal is in that goal's row, never here as well.
 */
import type { ReactNode } from 'react'
import { Questions } from '../about/Questions.tsx'
import { Fold, Section } from '../ui.tsx'
import { Cheer } from './ViewParts.tsx'

export interface NoteFold {
  title: string
  /** How many things are inside; an empty one is left out. */
  count: number
  content: ReactNode
}

export function ClaudeNote({ title = 'Claude’s view', summary, cheer, questions = [], folds = [], problem, children, foot, onSaved }: {
  title?: string
  summary?: string
  cheer?: string
  questions?: string[]
  folds?: NoteFold[]
  /** Why the written view could not be read. */
  problem?: string | null
  /** When it was written, and the button that writes it. */
  children: ReactNode
  foot: string
  onSaved: () => void
}) {
  const kept = folds.filter((f) => f.count > 0)
  return (
    <Section title={title} icon="analysis" label={title}>
      {problem && <p className="mb-3 whitespace-pre-wrap text-xs text-zinc-400">{problem}</p>}
      <div className={summary && questions.length > 0 ? 'grid gap-x-10 gap-y-5 lg:grid-cols-2' : ''}>
        {summary && (
          <div className="space-y-3">
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-200">{summary}</p>
            {cheer && <Cheer>{cheer}</Cheer>}
          </div>
        )}
        {questions.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs text-zinc-500">Claude is asking</h3>
            <Questions key={questions[0]} one questions={questions} onSaved={onSaved} />
          </div>
        )}
      </div>
      {kept.length > 0 && (
        <div className="mt-4 border-t border-zinc-800/50">
          {kept.map((f) => <Fold key={f.title} title={f.title} found={String(f.count)}>{f.content}</Fold>)}
        </div>
      )}
      <div className="mt-4">
        {children}
        <p className="mt-1.5 text-[10px] text-zinc-600">{foot}</p>
      </div>
    </Section>
  )
}
