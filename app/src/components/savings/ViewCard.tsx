/** The words about your savings, in the main column: the score, then Claude's view of it. */
import type { ReactNode } from 'react'
import { SOURCES } from '../../../../domains/money/benchmarks.ts'
import type { SavingsData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { Questions } from '../about/Questions.tsx'
import { Card, Tag } from '../ui.tsx'
import { Score } from './Score.tsx'
import { VERDICT } from './words.ts'

const command = <code className="text-zinc-300">/savings-review</code>
const heading = 'mb-2 text-sm font-medium text-zinc-100'
const link = 'cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-zinc-800/50 pt-4">
      <h3 className={heading}>{title}</h3>
      {children}
    </div>
  )
}

export function ViewCard({ data, onOpen, onSaved }: { data: SavingsData; onOpen: (id: string) => void; onSaved: () => void }) {
  const { view } = data
  const name = new Map(data.accounts.map((a) => [a.id, a.name]))
  const flagged = (['add', 'look'] as const).flatMap((verdict) => {
    const ids = view?.accounts.filter((a) => a.verdict === verdict && name.has(a.id)).map((a) => a.id) ?? []
    return ids.length ? [{ verdict, ids }] : []
  })

  return (
    <section aria-label="Claude’s view" className="mb-8">
      <Card className="space-y-4 p-5">
        <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
          Claude’s view {view && data.view_outdated && <Tag>older</Tag>}
        </p>
        <Score health={data.health} worry={view?.worry} onSaved={onSaved} />
        {data.problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{data.problem}</p>}

        {!view ? (
          <p className="text-sm text-zinc-500">No written view yet. Run {command} in Claude Code.</p>
        ) : (
          <>
            {data.view_outdated && (
              <p className="text-xs text-zinc-500">Your records have changed since this was written on {shortDate(view.written_on)}. Run {command} again.</p>
            )}
            <div className="border-t border-zinc-800/50 pt-4">
              <p className="text-sm leading-relaxed text-zinc-200">{view.summary}</p>
              {view.for_your_age && (
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  <span className="text-zinc-200">For your age. </span>
                  {view.for_your_age}
                </p>
              )}
            </div>
            {view.points.length > 0 && (
              <Part title="What to do">
                <ul className="space-y-3 border-l border-zinc-800 pl-4">
                  {view.points.map((point) => (
                    <li key={point.title} className="text-sm leading-relaxed">
                      <span className="block font-medium text-zinc-100">{point.title}</span>
                      <span className="text-zinc-400">{point.detail}</span>
                    </li>
                  ))}
                </ul>
              </Part>
            )}
            {flagged.map(({ verdict, ids }) => (
              <p key={verdict} className="text-sm leading-relaxed text-zinc-500">
                {VERDICT[verdict]}:{' '}
                {ids.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ' · '}
                    <button type="button" className={link} onClick={() => onOpen(id)}>{name.get(id)}</button>
                  </span>
                ))}
              </p>
            ))}
            {view.options.length > 0 && (
              <Part title="Where new money could go">
                <ul className="divide-y divide-zinc-800/40">
                  {view.options.map((option) => (
                    <li key={option.name}>
                      <details className="py-2 text-sm leading-relaxed">
                        <summary className="cursor-pointer text-zinc-200 hover:text-zinc-100">{option.name}</summary>
                        <p className="mt-1 text-zinc-300">{option.why}</p>
                        <p className="text-zinc-500">Good: {option.good}</p>
                        <p className="text-zinc-500">
                          Watch out: {option.watch_out}{' '}
                          {option.source && (
                            <a href={SOURCES[option.source]} target="_blank" rel="noopener noreferrer" className={link}>Source</a>
                          )}
                        </p>
                      </details>
                    </li>
                  ))}
                </ul>
              </Part>
            )}
            {view.questions.length > 0 && (
              <Part title="Claude is asking">
                <Questions questions={view.questions} onSaved={onSaved} />
              </Part>
            )}
          </>
        )}
        <p className="text-xs text-zinc-600">A second opinion from your records and public figures, not financial advice. Past returns do not promise future ones.</p>
      </Card>
    </section>
  )
}
