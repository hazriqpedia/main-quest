/** Claude's view of a year's tax records, built like every 2.0 view: written and Refresh first, then tabs. */
import type { PlanViewData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import { pointsTab, Verdict } from '../Verdict.tsx'

export function TaxView({ data, year, onRefreshed }: { data: PlanViewData; year: number; onRefreshed: () => void }) {
  const { view, outdated, problem } = data
  const tabs = view
    ? [
        pointsTab('questioning', 'Worth questioning', view.questioning),
        pointsTab('tries', 'What to try', view.tries.map((t) => ({ title: t.title, detail: `You get: ${t.gives} It costs: ${t.costs}` }))),
        pointsTab('working', 'Going well', view.working),
      ]
    : []

  return (
    <Verdict
      label="Claude’s view of your tax records"
      summary={view?.summary}
      tabs={tabs}
      above={problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{problem}</p>}
      below={
        <>
          {view?.keep_going && <p className="mt-5 max-w-4xl text-sm leading-relaxed text-zinc-400"><span className="text-zinc-200">Keep going. </span>{view.keep_going}</p>}
          {view?.since_last && <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-400"><span className="text-zinc-200">Since last time. </span>{view.since_last}</p>}
          {view && view.questions.length > 0 && (
            <div className="mt-6 border-t border-zinc-800/50 pt-4">
              <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
              <Questions questions={view.questions} />
            </div>
          )}
          <p className="mt-4 text-xs"><a href="#/ask" className="text-zinc-400 underline hover:text-zinc-100">Ask about tax</a></p>
        </>
      }
    >
      <RefreshLine kind="tax" month={`${year}-01`} exists={Boolean(view)} written={view?.written_on} changed={outdated} subject="a view of the tax records" onDone={onRefreshed} />
    </Verdict>
  )
}
