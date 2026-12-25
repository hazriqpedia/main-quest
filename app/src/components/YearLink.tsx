/** The way from Review to the whole year, on Life. */
import type { YearCard } from '../../shared.ts'

/** Late in the year, or once a review exists. Earlier in the year it would only be in the way. */
const timely = (month: string) => Number(month.slice(5, 7)) >= 11 || Number(month.slice(5, 7)) <= 1

/** Near the end of the year, or at any time once the year is written about. */
export function YearLink({ card, month }: { card: YearCard; month: string }) {
  if (!card.view && !timely(month)) return null
  return (
    <section className="mt-8" aria-label="Your year">
      <a href={`#/life/${card.year}`} className="flex items-baseline justify-between gap-3 rounded-xl border border-zinc-800/50 bg-zinc-900/50 px-5 py-3 text-sm hover:border-zinc-700">
        <span className="text-zinc-100">Your {card.year}</span>
        <span className="text-zinc-500">{card.months_closed} {card.months_closed === 1 ? 'month' : 'months'} closed →</span>
      </a>
    </section>
  )
}
