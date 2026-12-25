/** Claude's view of a year of money, on Finance › Year. */
import type { YearCard } from '../../../shared.ts'
import { RefreshLine } from '../RefreshLine.tsx'
import { pointsTab, stepsTab, Verdict } from '../Verdict.tsx'

export function YearVerdict({ card, onRefreshed }: { card: YearCard; onRefreshed: () => void }) {
  const { view } = card
  return (
    <Verdict
      summary={view?.summary}
      tabs={view ? [pointsTab('well', 'What went well', view.went_well), pointsTab('change', 'Worth changing', view.to_change), stepsTab('next', 'What’s next', view.for_january)] : []}
      check={view ? [
        ...view.questions.map((q) => ({ key: q, text: q })),
        ...view.tax.map((t) => ({ key: t.title, text: <><a className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white" href={`#/tax/${card.year}`}>{t.title}</a> {t.detail}</> })),
      ] : []}
    >
      <RefreshLine kind="year" month={`${card.year}-12`} exists={Boolean(view)} written={view?.written_on} changed={card.outdated} subject={`the review of ${card.year}`} onDone={onRefreshed} />
    </Verdict>
  )
}
