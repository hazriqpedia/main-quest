/** Claude's view of Health: whether the goal can be done, then what to do and by when. Figures come from the scripts; this only shows what was written. */
import type { LifeData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import type { Tab } from '../Tabs.tsx'
import { Verdict, pointsTab } from '../Verdict.tsx'
import { Suggestion } from './Suggestion.tsx'
import { Cheer } from './ViewParts.tsx'
import { saidWords } from './words.ts'

type View = NonNullable<LifeData['view']>['health']

/** Named so that a view written weeks ago still reads right. */
const WHEN = [['week', 'First'], ['month', 'Within a month'], ['later', 'After that']] as const

function nextTab(next: View['next']): Tab {
  const shown = WHEN.filter(([key]) => next[key].length > 0)
  return {
    id: 'next',
    title: 'What to do next',
    count: shown.reduce((n, [key]) => n + next[key].length, 0),
    content: (
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-3">
        {shown.map(([key, title]) => (
          <div key={key} className="border-t border-zinc-700 pt-3">
            <h3 className="text-xs uppercase tracking-wider text-zinc-500">{title}</h3>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-zinc-200">{next[key].map((step) => <li key={step}>{step}</li>)}</ul>
          </div>
        ))}
      </div>
    ),
  }
}

function habitsTab(data: LifeData, view: View, onHabit: (habit: { title: string; per_week: number }) => void): Tab {
  const names = new Set(data.habits.map((h) => h.title.toLowerCase()))
  const judged = data.habits.flatMap((h) => {
    const check = view.checks.find((c) => c.ref === h.id)
    return check ? [{ ...check, title: h.title }] : []
  })
  const ideas = view.habits.filter((s) => !names.has(s.title.toLowerCase()))
  return {
    id: 'habits',
    title: 'Habits',
    count: judged.length + ideas.length,
    content: (
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {judged.length > 0 && (
          <ul className="space-y-3">
            {judged.map((c) => (
              <li key={c.ref} className="text-sm leading-relaxed">
                <span className="block font-medium text-zinc-100">{c.title} <span className="font-normal text-zinc-400">{saidWords(c)}</span></span>
                <span className="block text-zinc-400">{c.judgement}</span>
                {c.next && <span className="block text-zinc-200">Next: {c.next}</span>}
              </li>
            ))}
          </ul>
        )}
        {ideas.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">You could try</h3>
            <ul className="space-y-3">
              {ideas.map((s) => (
                <Suggestion key={s.title} title={<>{s.title} <span className="text-xs text-zinc-500">{s.per_week}× a week</span></>} why={s.why} action={`+ Add habit: ${s.title}`} onAdd={() => onHabit(s)} />
              ))}
            </ul>
          </div>
        )}
      </div>
    ),
  }
}

export function HealthView({ data, reload, onHabit }: { data: LifeData; reload: () => void; onHabit: (habit: { title: string; per_week: number }) => void }) {
  const view = data.view?.health
  const goal = view?.checks.find((c) => c.ref === 'weight_goal')
  const questions = data.view?.questions.filter((q) => q.tab === 'health').map((q) => q.text) ?? []
  return (
    <Verdict
      label="Claude’s view of your health"
      summary={view?.summary}
      above={data.problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{data.problem}</p>}
      between={
        <div className="mb-5 space-y-4">
          {view?.cheer && <Cheer>{view.cheer}</Cheer>}
          {goal && (
            <section aria-label="Can it be done?" className="max-w-4xl border-t border-zinc-700 pt-3">
              <h3 className="text-xs uppercase tracking-wider text-zinc-500">Can it be done?</h3>
              <p className="mt-1 text-xl font-medium text-zinc-100">{saidWords(goal)}</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-300">{goal.judgement}</p>
              {goal.next && <p className="mt-1 text-sm leading-relaxed text-zinc-400">Next: {goal.next}</p>}
            </section>
          )}
        </div>
      }
      tabs={view ? [nextTab(view.next), pointsTab('watch', 'Watch out for', view.watch), pointsTab('points', 'Worth knowing', [...view.moved, ...view.points]), habitsTab(data, view, onHabit)] : []}
      below={
        <>
          {questions.length > 0 && (
            <div className="mt-6 border-t border-zinc-800/50 pt-4">
              <h3 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Claude is asking</h3>
              <Questions key={questions[0]} one questions={questions} onSaved={reload} />
            </div>
          )}
          <p className="mt-5 text-xs text-zinc-500">Not medical advice. A doctor can set targets that suit you.</p>
        </>
      }
    >
      <RefreshLine kind="life" exists={Boolean(data.view)} written={data.view?.written_on} changed={data.view_outdated} subject="a view of your goals, career and health" onDone={reload} />
    </Verdict>
  )
}
