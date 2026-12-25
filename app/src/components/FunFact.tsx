/** A few light insights about the month: beside the story on Review, and a line on the Dashboard. */
import { useState } from 'react'
import type { FunLine } from '../../shared.ts'
import { CardLabel } from './CardLabel.tsx'
import { Card } from './ui.tsx'

const PER_PAGE = 2

/** Two at a time, with the rest a tap away. Every page keeps its place, so the card never changes height. */
export function FunFacts({ facts, title = 'Insights' }: { facts: FunLine[]; title?: string }) {
  const [at, setAt] = useState(0)
  if (facts.length === 0) return null
  const pages = Array.from({ length: Math.ceil(facts.length / PER_PAGE) }, (_, i) => facts.slice(i * PER_PAGE, (i + 1) * PER_PAGE))
  const page = Math.min(at, pages.length - 1)
  const arrow = 'cursor-pointer rounded px-2 py-0.5 text-base leading-none text-zinc-500 hover:text-zinc-100'
  const turn = (by: number) => setAt((page + by + pages.length) % pages.length)
  return (
    <section aria-labelledby="fun">
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="fun" className="text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
          {pages.length > 1 && (
            <div className="flex items-center gap-1">
              <button type="button" className={arrow} aria-label="Previous insights" onClick={() => turn(-1)}>‹</button>
              <span role="status" className="text-xs tabular-nums text-zinc-500">{page + 1} of {pages.length}</span>
              <button type="button" className={arrow} aria-label="More insights" onClick={() => turn(1)}>›</button>
            </div>
          )}
        </div>
        <div className="grid">
          {pages.map((lines, i) => (
            <ul key={i} inert={i !== page} aria-hidden={i !== page} className={`col-start-1 row-start-1 space-y-3 transition-opacity duration-200 motion-reduce:transition-none ${i === page ? '' : 'pointer-events-none opacity-0'}`}>
              {lines.map((fact) => (
                <li key={fact.id} className="text-sm leading-relaxed">
                  <span className="block text-zinc-200">{fact.text}</span>
                  {fact.quip && <span className="block text-zinc-400">{fact.quip}</span>}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </Card>
    </section>
  )
}

/** One line, for the front page. */
export function FunLineCard({ fact }: { fact: FunLine }) {
  return (
    <section aria-label="Insights">
      <Card className="space-y-1">
        <CardLabel icon="idea">Insights</CardLabel>
        <p className="text-sm leading-relaxed text-zinc-200">{fact.text}</p>
        {fact.quip && <p className="text-xs text-zinc-500">{fact.quip}</p>}
      </Card>
    </section>
  )
}
