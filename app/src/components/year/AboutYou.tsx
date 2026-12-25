/** What the records say about the person, one column a subject. Every title stands on the figures under it. */
import { Card } from '../ui.tsx'

interface Lens {
  id: 'cards' | 'spending' | 'paying' | 'body' | 'work' | 'goals'
  traits: { id: string; title: string; text: string; share_pct?: number; quip?: string }[]
}
const SAYS: Record<Lens['id'], string> = {
  cards: 'Your cards say', spending: 'Your spending says', paying: 'Your payments say',
  body: 'Your body says', work: 'Your work says', goals: 'Your goals say',
}

export function AboutYou({ lenses }: { lenses: Lens[] }) {
  return (
    <div className="grid gap-4 lg:auto-cols-fr lg:grid-flow-col">
      {lenses.map((lens) => (
        <Card key={lens.id} className="p-5">
          <h3 className="text-xs uppercase tracking-wider text-zinc-500">{SAYS[lens.id]}</h3>
          <ul className="mt-3 space-y-5">
            {lens.traits.map((t, i) => (
              <li key={t.id}>
                <p className={`font-medium leading-snug text-zinc-100 ${i === 0 ? 'text-xl' : 'text-sm'}`}>{t.title}</p>
                {Boolean(t.share_pct) && (
                  <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800">
                    <div className="h-full rounded-full bg-zinc-300" style={{ width: `${Math.min(100, t.share_pct!)}%` }} />
                  </div>
                )}
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{t.text}</p>
                {t.quip && <p className="mt-1 text-sm leading-relaxed text-zinc-300">{t.quip}</p>}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}
