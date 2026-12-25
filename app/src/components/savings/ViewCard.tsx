/** Claude's view of the savings, under the accounts: the score, what matters most, then tabs to read in turn. */
import { SOURCES } from '../../../../domains/money/benchmarks.ts'
import type { SavingsData, SavingsView } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import type { Tab } from '../Tabs.tsx'
import { pointsTab, Verdict } from '../Verdict.tsx'
import { Score } from './Score.tsx'

const link = 'cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'

const optionsTab = (options: SavingsView['options']): Tab => ({
  id: 'money',
  title: 'Where new money could go',
  count: options.length,
  content: (
    <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2">
      {options.map((option) => (
        <li key={option.name} className="border-t border-zinc-700 pt-3 text-sm leading-relaxed">
          <h3 className="text-base font-medium leading-snug text-zinc-100">{option.name}</h3>
          <p className="mt-1.5 text-zinc-300">{option.why}</p>
          <p className="text-zinc-500">Good: {option.good}</p>
          <p className="text-zinc-500">
            Watch out: {option.watch_out}{' '}
            {option.source && (
              <a href={SOURCES[option.source]} target="_blank" rel="noopener noreferrer" className={link}>Source</a>
            )}
          </p>
        </li>
      ))}
    </ul>
  ),
})

export function ViewCard({ data, onSaved }: { data: SavingsData; onSaved: () => void }) {
  const { view } = data
  const tabs = view
    ? [pointsTab('todo', 'What to do', view.points), pointsTab('ignored', 'Easy to ignore', view.ignored), pointsTab('well', 'Going well', view.well), optionsTab(view.options)]
    : []

  return (
    <Verdict
      label="Claude’s view of your savings"
      summary={view?.summary}
      tabs={tabs}
      above={
        <>
          <Score health={data.health} worry={view?.worry} onSaved={onSaved} />
          {data.problem && <p className="mt-3 whitespace-pre-wrap text-xs text-zinc-400">{data.problem}</p>}
        </>
      }
      between={
        view && (
          <>
            {view.for_your_age && (
              <p className="mb-4 max-w-4xl text-sm leading-relaxed text-zinc-400">
                <span className="text-zinc-200">For your age. </span>
                {view.for_your_age}
              </p>
            )}
            {view.spotlights.length > 0 && (
              <ul className="mb-5 grid gap-4 md:grid-cols-3">
                {view.spotlights.map((s) => (
                  <li key={s.title} className="rounded-lg border border-zinc-700 p-4">
                    <p className="text-lg font-medium leading-snug text-zinc-100">{s.title}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{s.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      }
      below={
        <>
          {view && view.questions.length > 0 && (
            <div className="mt-6 border-t border-zinc-800/50 pt-4">
              <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
              <Questions questions={view.questions} onSaved={onSaved} />
            </div>
          )}
          <p className="mt-4 text-xs text-zinc-600">A second opinion from your records and public figures, not financial advice. Past returns do not promise future ones.</p>
        </>
      }
    >
      <RefreshLine kind="savings" exists={Boolean(view)} written={view?.written_on} changed={data.view_outdated} subject="a view of the savings" onDone={onSaved} />
    </Verdict>
  )
}
