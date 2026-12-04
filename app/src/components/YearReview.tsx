/**
 * "Your year": the sums for a year of closed months, and what Claude makes of them. Shown on Review
 * near the end of the year, or at any time once it has been written.
 */
import type { YearCard } from '../../shared.ts'
import { rm } from '../format.ts'
import { RefreshLine } from './RefreshLine.tsx'
import { Card } from './ui.tsx'

function Points({ title, points }: { title: string; points: { title: string; detail: string }[] }) {
  if (points.length === 0) return null
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-sm font-medium text-zinc-100">{title}</h3>
      <ul className="space-y-3 border-l border-zinc-800 pl-4">
        {points.map((point) => (
          <li key={point.title} className="text-sm leading-relaxed">
            <span className="block font-medium text-zinc-100">{point.title}</span>
            <span className="block text-zinc-400">{point.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Late in the year, or once a review exists. Earlier in the year it would only be in the way. */
const timely = (month: string) => Number(month.slice(5, 7)) >= 11 || Number(month.slice(5, 7)) <= 1

export function YearReview({ card, month, onRefreshed }: { card: YearCard; month: string; onRefreshed: () => void }) {
  if (!card.view && !timely(month)) return null
  const { view } = card
  return (
    <section className="mt-8" aria-labelledby="year">
      <h2 id="year" className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Your {card.year}</h2>
      <Card className="p-5">
        <p className="text-sm leading-relaxed text-zinc-200">
          {card.months_closed} months closed: {rm(card.income_sen)} came in and {rm(card.saved_sen)} was kept
          {card.saved_pct !== null && `, about ${card.saved_pct}% of it`}.
        </p>
        {view && (
          <>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{view.summary}</p>
            <Points title="Went well" points={view.went_well} />
            <Points title="Worth changing" points={view.to_change} />
            {view.for_january.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">First, in January</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
                  {view.for_january.map((step) => <li key={step}>{step}</li>)}
                </ul>
              </div>
            )}
            <Points title="Tax to check" points={view.tax} />
            {view.questions.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude would like to know</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
                  {view.questions.map((q) => <li key={q}>{q}</li>)}
                </ul>
              </div>
            )}
          </>
        )}
        <div className="mt-5 border-t border-zinc-800/50 pt-3">
          <RefreshLine kind="year" month={`${card.year}-12`} exists={Boolean(view)} written={view?.written_on} changed={card.outdated} subject={`the review of ${card.year}`} onDone={onRefreshed} />
        </div>
      </Card>
    </section>
  )
}
