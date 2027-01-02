/** Claude's view of the plan, at the foot of the page. */
import type { PlanViewData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import { pointsTab, Verdict } from '../Verdict.tsx'
import { link } from './words.ts'

export function PlanVerdict({ data, onRefreshed }: { data: PlanViewData; onRefreshed: () => void }) {
  const { view, outdated, problem } = data
  const tabs = view
    ? [
        pointsTab('questioning', 'Worth questioning', view.questioning),
        pointsTab('tries', 'Try', view.tries.map((t) => ({ title: t.title, detail: `You get: ${t.gives} It costs: ${t.costs}` }))),
        pointsTab('working', 'Working', view.working),
      ]
    : []
  return (
    <Verdict
      label="Claude’s view of the plan"
      summary={view?.summary}
      tabs={tabs}
      above={problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{problem}</p>}
      below={
        <>
          {view?.keep_going && <p className="mt-6 max-w-4xl text-sm leading-relaxed text-zinc-400"><span className="text-zinc-200">Keep going. </span>{view.keep_going}</p>}
          {view?.since_last && <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-400"><span className="text-zinc-200">Since last time. </span>{view.since_last}</p>}
          {view && view.questions.length > 0 && (
            <div className="mt-6 border-t border-zinc-800/50 pt-4">
              <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
              <Questions questions={view.questions} />
            </div>
          )}
          <p className="mt-4 text-xs text-zinc-600">
            A second opinion from your records, not financial advice. <a href="#/ask" className={link}>Ask about this plan</a>
          </p>
        </>
      }
    >
      <RefreshLine kind="plan" exists={Boolean(view)} written={view?.written_on} changed={outdated} subject="a view of the plan" onDone={onRefreshed} />
    </Verdict>
  )
}
