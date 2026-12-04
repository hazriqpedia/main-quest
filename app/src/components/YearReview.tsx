/**
 * "Your year": what Claude makes of a year of closed months. The sums and the rest of the year are on
 * the Your year page; Review links to it near the end of the year, or at any time once it is written.
 */
import type { YearCard } from '../../shared.ts'
import { RefreshLine } from './RefreshLine.tsx'
import { Card, Section } from './ui.tsx'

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

/** On Review: a line to the Your year page. */
export function YearLink({ card, month }: { card: YearCard; month: string }) {
  if (!card.view && !timely(month)) return null
  return (
    <section className="mt-8" aria-label="Your year">
      <a href={`#/year/${card.year}`} className="flex items-baseline justify-between gap-3 rounded-xl border border-zinc-800/50 bg-zinc-900/50 px-5 py-3 text-sm hover:border-zinc-700">
        <span className="text-zinc-100">Your {card.year}</span>
        <span className="text-zinc-500">{card.months_closed} {card.months_closed === 1 ? 'month' : 'months'} closed →</span>
      </a>
    </section>
  )
}

/** On the Your year page: what Claude makes of the year, and the button to write it. */
export function YearReview({ card, onRefreshed }: { card: YearCard; onRefreshed: () => void }) {
  const { view } = card
  return (
    <Section title="Claude’s view" icon="analysis">
      <Card className="p-5">
        {view && (
          <>
            <p className="text-sm leading-relaxed text-zinc-300">{view.summary}</p>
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
        <div className={view ? 'mt-5 border-t border-zinc-800/50 pt-3' : ''}>
          <RefreshLine kind="year" month={`${card.year}-12`} exists={Boolean(view)} written={view?.written_on} changed={card.outdated} subject={`the review of ${card.year}`} onDone={onRefreshed} />
        </div>
      </Card>
    </Section>
  )
}
