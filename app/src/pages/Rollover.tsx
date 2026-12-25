/**
 * Start the next year, in two steps. First close the one ending: say what happens to each unfinished
 * goal, and tick the targets and yearly dates to move on; written only on Apply. Then choose the new
 * year: a theme, at most five open goals each with a why and a first step (Claude can suggest some),
 * and Someday; saved as it is typed, like the other editing screens.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_OPEN_GOALS, openGoals, themeOf, yearIsFull } from '../../../domains/life/goals.ts'
import type { RolloverData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { GoalList, NewGoal } from '../components/life/GoalList.tsx'
import { SomedayList, ThemeLine } from '../components/life/GoalLines.tsx'
import { useLife } from '../components/life/useLife.ts'
import { YearDraft } from '../components/life/YearDraft.tsx'
import { Check } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { field, primary, quiet, secondary, toggleOff, toggleOn } from '../form.ts'

type Item = RolloverData['items'][number]
type Way = 'done' | 'carry' | 'someday' | 'let_go'
type Answer = { way?: Way; slipped: string }

/** Asked in this order. Nothing is chosen to begin with, so list order never picks the year's goals. */
const WAYS: [Way, string][] = [['done', 'Done'], ['carry', 'Carry'], ['someday', 'Someday'], ['let_go', 'Let go']]
/** Why it slipped is worth asking only when it is being tried again, or given up. */
const ASKS_WHY: Way[] = ['carry', 'let_go']

/** The body Apply sends for the goals: only what differs from carrying it as an open goal. */
function goalsBody(answers: Record<string, Answer>, ids: string[]) {
  const body: Record<string, { someday?: true; done?: true; let_go?: true; slipped?: string }> = {}
  for (const id of ids) {
    const answer = answers[id]
    if (!answer?.way) continue
    const slipped = ASKS_WHY.includes(answer.way) ? answer.slipped.trim() : ''
    const flag = answer.way === 'carry' ? {} : { [answer.way]: true as const }
    if (answer.way !== 'carry' || slipped) body[id] = { ...flag, ...(slipped ? { slipped } : {}) }
  }
  return body
}

function GoalAnswer({ item, answer, onChange }: { item: Item; answer: Answer; onChange: (change: Partial<Answer>) => void }) {
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-sm text-zinc-100">{item.title}</span>
        <span role="group" aria-label={`What happens to ${item.title}`} className="flex flex-wrap gap-1.5">
          {WAYS.map(([way, words]) => (
            <button
              key={way}
              type="button"
              disabled={demo}
              aria-pressed={answer.way === way}
              className={answer.way === way ? toggleOn : toggleOff}
              onClick={() => onChange({ way: answer.way === way ? undefined : way })}
            >
              {words}
            </button>
          ))}
        </span>
      </div>
      {answer.way && ASKS_WHY.includes(answer.way) && (
        <input
          aria-label={`Why ${item.title} slipped`}
          placeholder="Why did it slip? (optional)"
          maxLength={200}
          className={`${field} mt-2 block w-full py-1 text-xs`}
          value={answer.slipped}
          onChange={(e) => onChange({ slipped: e.target.value })}
        />
      )}
    </li>
  )
}

/** The next year itself. Saved as it is typed. */
function TheYear({ next, applied, focus }: { next: number; applied: number; focus: boolean }) {
  const { data, error, problem, write, load } = useLife()
  // After Apply the records changed under this part, so read them again.
  useEffect(() => {
    if (applied > 0) load()
  }, [applied, load])
  // Arriving here from the first step moves the keyboard and the view along with it.
  const start = useRef<HTMLDivElement>(null)
  const ready = data !== undefined
  useEffect(() => {
    if (focus && ready) start.current?.focus()
  }, [focus, ready])
  if (error) return <Card className="mt-8 text-sm text-zinc-300">Could not load the goals: {error}</Card>
  if (!data) return null
  const goals = data.years.find((y) => y.year === next)?.goals ?? []
  const open = openGoals(goals, next).length
  const theme = themeOf(data.life, next)
  return (
    <div ref={start} tabIndex={-1} className="outline-none">
      <section aria-label={`Your ${next}`}>
        <Section title={`2 · Choose ${next}`} icon="goals" aside="Saved as you type">
          {problem && <p role="alert" className="mb-2 text-sm text-zinc-300">Not saved: {problem}</p>}
          <YearDraft year={next} data={data} write={write} onDone={load} />
          <Card className="space-y-4 py-4">
            <div>
              <p className="mb-1 text-xs text-zinc-500">A word or a line to hold the year together.</p>
              <ThemeLine year={next} life={data.life} write={write} editable />
            </div>
            <div className="border-t border-zinc-800/50 pt-3">
              <p className="mb-1 text-xs text-zinc-500">
                {open} of {MAX_OPEN_GOALS} open goals. Give each a why and a first step; the rest can wait in Someday.
              </p>
              <GoalList goals={goals} all={data.life.goals} write={write} parkable prompt />
              <div className="mt-1"><NewGoal year={next} accounts={data.accounts} write={write} full={yearIsFull(data.life.goals, next)} /></div>
            </div>
          </Card>
        </Section>
      </section>
      {data.someday.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-200">Someday · {data.someday.length}</summary>
          <Card className="mt-2 py-3">
            <SomedayList goals={data.someday} life={data.life} write={write} bringTo={next} />
          </Card>
        </details>
      )}
      {goals.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a href={`#/life/goals/${next}`} className={secondary}>See your {next} goals</a>
          <span className="text-xs text-zinc-500">
            {next} has {open} open {open === 1 ? 'goal' : 'goals'}{theme ? ` and a theme` : ''}. You can change them any time.
          </span>
        </div>
      )}
    </div>
  )
}

const GROUPS: { kind: Item['kind']; title: string; icon: 'goals' | 'savings' | 'calendar' }[] = [
  { kind: 'goal', title: 'Goals not finished', icon: 'goals' },
  { kind: 'target', title: 'Savings targets that ran out', icon: 'savings' },
  { kind: 'event', title: 'Yearly dates that have passed', icon: 'calendar' },
]

function Notes({ title, notes }: { title: string; notes: { title: string; detail: string }[] }) {
  if (notes.length === 0) return null
  return (
    <section className="mt-8" aria-label={title}>
      <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
      <Card className="p-5">
        <ul className="space-y-3">
          {notes.map((note) => (
            <li key={note.title + note.detail} className="text-sm leading-relaxed">
              <span className="block font-medium text-zinc-100">{note.title}</span>
              <span className="block text-zinc-400">{note.detail}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

export function Rollover() {
  const [data, setData] = useState<RolloverData>()
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const [made, setMade] = useState<number>()
  const [applying, setApplying] = useState(false)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [applied, setApplied] = useState(0)
  const [skipped, setSkipped] = useState(false)

  const show = useCallback((next: RolloverData) => {
    setData(next)
    // Targets and dates start ticked; goals wait for an answer.
    setTicked(new Set(next.items.filter((i) => i.kind !== 'goal').map((i) => i.id)))
    setAnswers({})
  }, [])
  useEffect(() => {
    api<RolloverData>('rollover').then(show).catch((reason: Error) => setError(reason.message))
  }, [show])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const goalItems = data.items.filter((i) => i.kind === 'goal')
  const chosen = data.items.filter((i) => (i.kind === 'goal' ? answers[i.id]?.way : ticked.has(i.id)))
  const carried = goalItems.filter((i) => answers[i.id]?.way === 'carry').length
  const { open, limit } = data.goals_next
  // More than five open goals is refused, unless the year already had more and carrying adds none.
  const over = carried > 0 && open + carried > limit ? open + carried - Math.max(open, limit) : 0
  // The new year is shown once no goal is waiting for an answer, or on request.
  const choosing = goalItems.length === 0 || skipped
  const apply = async () => {
    setApplying(true)
    setFailed(undefined)
    try {
      const ids = chosen.map((i) => i.id)
      const goals = goalsBody(answers, ids)
      const result = await api<RolloverData & { applied: string[] }>('rollover', {
        method: 'POST',
        body: { year: data.year, ids, ...(Object.keys(goals).length ? { goals } : {}) },
      })
      setMade(result.applied.length)
      setApplied((n) => n + 1)
      show(result)
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setApplying(false)
  }
  const toggle = (id: string, on: boolean) => setTicked((was) => { const next = new Set(was); if (on) next.add(id); else next.delete(id); return next })
  const answer = (id: string, change: Partial<Answer>) => setAnswers((was) => ({ ...was, [id]: { ...(was[id] ?? { slipped: '' }), ...change } }))

  return (
    <div className="max-w-3xl">
      <a href="#/" className={quiet}>← Dashboard</a>
      <h1 className="mt-4 text-2xl font-semibold tabular-nums">Start {data.next}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Close {data.year}, then choose {data.next}. Nothing from {data.year} changes until you press Apply, and a copy of each file is kept first.
      </p>

      <section aria-label={`Close ${data.year}`}>
        <h2 className="mt-8 border-b border-zinc-800/50 pb-2 text-base font-medium text-zinc-200">1 · Close {data.year}</h2>
        {made !== undefined && (
          <p role="status" className="mt-3 text-sm text-zinc-200">
            {made === 0 ? 'Nothing was changed.' : `${made} ${made === 1 ? 'change' : 'changes'} made.`}
          </p>
        )}
        {data.items.length === 0 && <p className="mt-3 text-sm text-zinc-500">Nothing is left to close in {data.year}.</p>}
        {goalItems.length > 0 && (
          <p className="mt-3 text-xs text-zinc-500">
            Say what happens to each goal. One you leave blank stays in {data.year} and is asked again.
          </p>
        )}
        {GROUPS.map(({ kind, title, icon }) => {
          const items = data.items.filter((i) => i.kind === kind)
          if (items.length === 0) return null
          return (
            <Section key={kind} title={title} icon={icon}>
              <Card className="py-1">
                <ul className="divide-y divide-zinc-800/40">
                  {items.map((item) =>
                    item.kind === 'goal' ? (
                      <GoalAnswer key={item.id} item={item} answer={answers[item.id] ?? { slipped: '' }} onChange={(change) => answer(item.id, change)} />
                    ) : (
                      <li key={item.id} className="flex items-start gap-3 py-2.5">
                        <span className="mt-0.5">
                          <Check label={item.title} checked={ticked.has(item.id)} onChange={(on) => toggle(item.id, on)} disabled={demo} />
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block text-zinc-100">{item.title}</span>
                          <span className="block text-zinc-500">{item.detail}</span>
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              </Card>
            </Section>
          )
        })}

        {data.reached.length > 0 && <p className="mt-4 text-sm text-zinc-400">Targets you reached: {data.reached.join(', ')}. Set new ones in Savings.</p>}

        {carried > 0 && over === 0 && (
          <p className="mt-4 text-xs text-zinc-500">{data.next} will have {open + carried} of {limit} open goals.</p>
        )}
        {over > 0 && (
          <p role="alert" className="mt-4 text-sm text-zinc-300">
            {data.next} can hold {limit} open goals{open > 0 ? ` and has ${open} already` : ''}. Put {over} more in Someday.
          </p>
        )}

        {data.items.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button type="button" className={primary} disabled={chosen.length === 0 || applying || demo || over > 0} onClick={() => void apply()}>
              {applying ? 'Applying…' : chosen.length === 0 ? 'Apply' : `Apply ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}`}
            </button>
            {!choosing && (
              <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => setSkipped(true)}>
                Choose {data.next} first
              </button>
            )}
            {demo && <span className="text-xs text-zinc-500">Invented data. Nothing can be saved.</span>}
            {failed && <span role="alert" className="text-xs text-zinc-300">{failed}</span>}
          </div>
        )}
      </section>

      {choosing ? (
        <TheYear next={data.next} applied={applied} focus={applied > 0 || skipped} />
      ) : (
        <p className="mt-10 border-b border-zinc-800/50 pb-2 text-base text-zinc-600">2 · Choose {data.next}, after closing {data.year}</p>
      )}

      <Notes title={`What changes in ${data.next}`} notes={data.ahead} />
      <Notes title="Check by hand" notes={data.check} />
    </div>
  )
}
