/** One piece of public advice at a time, chosen by script to fit the records, with where it comes from. Not Claude's words. */
import { useState } from 'react'
import type { LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet } from '../../form.ts'
import { CardLabel } from '../CardLabel.tsx'
import { Card } from '../ui.tsx'

type Tip = LifeData['tips'][number]

export function TipCard({ tips, onHabit }: { tips: Tip[]; onHabit: (habit: NonNullable<Tip['habit']>) => void }) {
  const [at, setAt] = useState(0)
  const tip = tips[at % (tips.length || 1)]
  if (!tip) return null
  const { habit } = tip
  return (
    <section aria-label="Worth a try">
      <Card>
        <CardLabel icon="idea">Worth a try</CardLabel>
        <div aria-live="polite">
          <h3 className="text-base font-medium leading-snug text-zinc-100">{tip.title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{tip.text}</p>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">Why you: {tip.because}</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
          <a href={tip.source.url} target="_blank" rel="noopener noreferrer" className="underline decoration-zinc-700 underline-offset-4 hover:text-zinc-200">{tip.source.name}</a>
          {habit && <button type="button" disabled={demo} className={quiet} aria-label={`Add as a habit: ${habit.title}`} onClick={() => onHabit(habit)}>+ Add as a habit</button>}
          {tips.length > 1 && <button type="button" aria-label="Another tip" className={`${quiet} ml-auto`} onClick={() => setAt((at + 1) % tips.length)}>Another</button>}
        </div>
      </Card>
    </section>
  )
}
