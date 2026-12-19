/**
 * Start the next year: what could be carried over from the one ending, to tick and apply, then the
 * year itself: a theme, at most five open goals each with a why and a first step, and Someday. The
 * carry-over is worked out by the data service and written only on Apply; the year's own lines are
 * saved as they are typed, like the other editing screens.
 */
import { useCallback, useEffect, useState } from 'react'
import { MAX_OPEN_GOALS, openGoals, yearIsFull } from '../../../domains/life/goals.ts'
import type { RolloverData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { GoalList, NewGoal } from '../components/life/GoalList.tsx'
import { SomedayList, ThemeLine } from '../components/life/GoalLines.tsx'
import { useLife } from '../components/life/useLife.ts'
import { Check } from '../components/rows.tsx'
import { Choices } from '../components/savings/forms.tsx'
import { Card, Section } from '../components/ui.tsx'
import { field, primary, quiet } from '../form.ts'

type Item = RolloverData['items'][number]
type Way = 'carry' | 'someday'
type GoalChoice = { way: Way; slipped: string }

/** Carry goals while the next year has room, and put the rest in Someday. Each can be changed. */
function firstChoices(data: RolloverData): Record<string, GoalChoice> {
  let room = data.goals_next.limit - data.goals_next.open
  const choices: Record<string, GoalChoice> = {}
  for (const item of data.items.filter((i) => i.kind === 'goal')) {
    choices[item.id] = { way: room > 0 ? 'carry' : 'someday', slipped: '' }
    room -= 1
  }
  return choices
}

/** The body Apply sends for the goals: only what differs from carrying it as an open goal. */
function goalsBody(choices: Record<string, GoalChoice>, ids: string[]) {
  const body: Record<string, { someday?: true; slipped?: string }> = {}
  for (const id of ids) {
    const choice = choices[id]
    if (!choice) continue
    const slipped = choice.slipped.trim()
    if (choice.way === 'someday' || slipped) body[id] = { ...(choice.way === 'someday' ? { someday: true } : {}), ...(slipped ? { slipped } : {}) }
  }
  return body
}

/** The next year itself: its theme, its open goals and Someday. Saved as it is typed. */
function TheYear({ next, applied }: { next: number; applied: number }) {
  const { data, error, problem, write, load } = useLife()
  // After Apply the records changed under this part, so read them again.
  useEffect(() => {
    if (applied > 0) load()
  }, [applied, load])
  if (error) return <Card className="mt-8 text-sm text-zinc-300">Could not load the goals: {error}</Card>
  if (!data) return null
  const goals = data.years.find((y) => y.year === next)?.goals ?? []
  const open = openGoals(goals, next).length
  const limit = MAX_OPEN_GOALS
  return (
    <>
      <section aria-label={`Your ${next}`}>
        <Section title={`Your ${next}`} icon="goals" aside="Saved as you type">
          {problem && <p role="alert" className="mb-2 text-sm text-zinc-300">Not saved: {problem}</p>}
          <Card className="space-y-4 py-4">
            <div>
              <p className="mb-1 text-xs text-zinc-500">A word or a line to hold the year together.</p>
              <ThemeLine year={next} life={data.life} write={write} editable />
            </div>
            <div className="border-t border-zinc-800/50 pt-3">
              <p className="mb-1 text-xs text-zinc-500">
                {open} of {limit} open goals. Give each a why and a first step; the rest can wait in Someday.
              </p>
              <GoalList goals={goals} write={write} parkable prompt />
              <div className="mt-1"><NewGoal year={next} accounts={data.accounts} write={write} full={yearIsFull(data.life.goals, next)} /></div>
            </div>
          </Card>
        </Section>
      </section>
      <section aria-label="Someday">
        <Section title="Someday" icon="calendar" aside="Goals for later, in no year">
          <Card className="py-3">
            <SomedayList goals={data.someday} life={data.life} write={write} bringTo={next} />
          </Card>
        </Section>
      </section>
    </>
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
  const [ways, setWays] = useState<Record<string, GoalChoice>>({})
  const [applied, setApplied] = useState(0)

  const show = useCallback((next: RolloverData) => {
    setData(next)
    setTicked(new Set(next.items.map((i) => i.id)))
    setWays(firstChoices(next))
  }, [])
  useEffect(() => {
    api<RolloverData>('rollover').then(show).catch((reason: Error) => setError(reason.message))
  }, [show])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const chosen = data.items.filter((i) => ticked.has(i.id))
  const carried = chosen.filter((i) => i.kind === 'goal' && ways[i.id]?.way !== 'someday').length
  const { open, limit } = data.goals_next
  // More than five open goals is refused, unless the year already had more and carrying adds none.
  const over = carried > 0 && open + carried > limit ? open + carried - Math.max(open, limit) : 0
  const apply = async () => {
    setApplying(true)
    setFailed(undefined)
    try {
      const ids = chosen.map((i) => i.id)
      const goals = goalsBody(ways, ids)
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
  const choose = (id: string, change: Partial<GoalChoice>) => setWays((was) => ({ ...was, [id]: { ...(was[id] ?? { way: 'carry', slipped: '' }), ...change } }))

  return (
    <div className="max-w-3xl">
      <a href="#/" className={quiet}>← Dashboard</a>
      <h1 className="mt-4 text-2xl font-semibold tabular-nums">Start {data.next}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        First what could be carried over from {data.year}: nothing is carried until you press Apply, and a copy of each file is kept first. Then {data.next} itself: a theme and at most {limit} goals, each with a why.
      </p>

      {made !== undefined && (
        <p role="status" className="mt-4 text-sm text-zinc-200">
          {made === 0 ? 'Nothing was changed.' : `${made} ${made === 1 ? 'change' : 'changes'} made.`}
        </p>
      )}

      {data.items.length === 0 ? (
        <p className="mt-8 text-sm text-zinc-500">Nothing is left to carry over to {data.next}.</p>
      ) : (
        GROUPS.map(({ kind, title, icon }) => {
          const items = data.items.filter((i) => i.kind === kind)
          if (items.length === 0) return null
          return (
            <Section key={kind} title={title} icon={icon}>
              <Card className="py-1">
                <ul className="divide-y divide-zinc-800/40">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5">
                        <Check label={item.title} checked={ticked.has(item.id)} onChange={(on) => toggle(item.id, on)} disabled={demo} />
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block text-zinc-100">{item.title}</span>
                        <span className="block text-zinc-500">{item.detail}</span>
                        {item.kind === 'goal' && ticked.has(item.id) && !demo && (
                          <span className="mt-2 block space-y-2">
                            <Choices
                              label={`Where ${item.title} goes`}
                              options={[['carry', `Carry to ${data.next}`], ['someday', 'Someday']] as const}
                              value={ways[item.id]?.way ?? 'carry'}
                              onChange={(way) => choose(item.id, { way })}
                            />
                            <input
                              aria-label={`Why ${item.title} slipped`}
                              placeholder="Why did it slip? (optional)"
                              maxLength={200}
                              className={`${field} block w-full max-w-md py-1 text-xs`}
                              value={ways[item.id]?.slipped ?? ''}
                              onChange={(e) => choose(item.id, { slipped: e.target.value })}
                            />
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          )
        })
      )}

      {data.reached.length > 0 && <p className="mt-4 text-sm text-zinc-400">Targets you reached: {data.reached.join(', ')}. Set new ones in Savings.</p>}

      {over > 0 && (
        <p role="alert" className="mt-4 text-sm text-zinc-300">
          {data.next} can hold {limit} open goals{open > 0 ? ` and has ${open} already` : ''}. Put {over} more in Someday, or untick {over === 1 ? 'one' : 'some'}.
        </p>
      )}

      {data.items.length > 0 && (
        <div className="mt-6 flex items-center gap-4">
          <button type="button" className={primary} disabled={chosen.length === 0 || applying || demo || over > 0} onClick={() => void apply()}>
            {applying ? 'Applying…' : `Apply ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}`}
          </button>
          {demo && <span className="text-xs text-zinc-500">Invented data. Nothing can be saved.</span>}
          {failed && <span role="alert" className="text-xs text-zinc-300">{failed}</span>}
        </div>
      )}

      <TheYear next={data.next} applied={applied} />

      <Notes title={`What changes in ${data.next}`} notes={data.ahead} />
      <Notes title="Check by hand" notes={data.check} />
    </div>
  )
}
