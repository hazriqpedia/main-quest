/** A few light facts about the month: the last thing on Review, and a line on the Dashboard. */
import type { FunLine } from '../../shared.ts'
import { Card } from './ui.tsx'

export function FunFacts({ facts }: { facts: FunLine[] }) {
  if (facts.length === 0) return null
  return (
    <section className="mt-8" aria-labelledby="fun">
      <h2 id="fun" className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{facts.length === 1 ? 'Fun fact' : 'Fun facts'}</h2>
      <Card className="p-5">
        <ul className="space-y-3">
          {facts.map((fact) => (
            <li key={fact.id} className="text-sm leading-relaxed">
              <span className="block text-zinc-200">{fact.text}</span>
              {fact.quip && <span className="block text-zinc-400">{fact.quip}</span>}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

/** One line, for the front page. */
export function FunLineCard({ fact }: { fact: FunLine }) {
  return (
    <section aria-label="Fun fact">
      <Card className="space-y-1">
        <h2 className="text-xs uppercase tracking-wider text-zinc-500">Fun fact</h2>
        <p className="text-sm leading-relaxed text-zinc-200">{fact.text}</p>
        {fact.quip && <p className="text-xs text-zinc-500">{fact.quip}</p>}
      </Card>
    </section>
  )
}
