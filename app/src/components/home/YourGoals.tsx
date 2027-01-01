/**
 * The goals of the year, each with its next step and a tick. One that slipped comes first, larger, and is the
 * only one that says how long it has been: one thing to come back to, never a list of what was missed.
 */
import { useRef, useState } from 'react'
import { WEIGHT, goalRows } from '../../../../domains/life/goal-track.ts'
import { addStep, tickStep } from '../../../../domains/life/goals.ts'
import type { GoalView, LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, today } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { AddStep } from '../life/GoalRow.tsx'
import { goalSaid } from '../life/goalSaid.ts'
import { standing, weightTitle } from '../life/goalWords.ts'
import { useLife, type Write } from '../life/useLife.ts'
import { Check } from '../rows.tsx'
import { Card, Section } from '../ui.tsx'

const link = 'underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-400'

const words = (large: boolean) => `block ${large ? 'text-lg font-medium' : 'text-base'} text-zinc-100`
const Signal = ({ children }: { children: string }) => <span className="block text-sm text-zinc-300">{children}</span>

/** Asks for the step after the last one. Claude's own next step is offered when it has one not used yet. */
function WhatNext({ goal, data, write, open, onDone }: { goal: GoalView; data: LifeData; write: Write; /** Its last step was just ticked. */ open: boolean; onDone: () => void }) {
  const [adding, setAdding] = useState(open)
  const offered = goalSaid(data, goal.year, goal.id)?.check?.next?.trim().slice(0, 200)
  const idea = offered && !goal.steps?.some((s) => s.text === offered) ? offered : undefined
  if (demo) return <span className="text-sm text-zinc-500">No next step yet</span>
  return (
    <div>
      {adding ? (
        <>
          <p className="text-sm text-zinc-300">What is next?</p>
          <AddStep goal={goal} write={write} onDone={() => { setAdding(false); onDone() }} />
        </>
      ) : (
        <button type="button" aria-label={`Next step: ${goal.title}`} className={quiet} onClick={() => setAdding(true)}>+ Next step</button>
      )}
      {idea && (
        <p className="mt-1 text-xs text-zinc-500">
          Claude suggests: {idea}{' '}
          <button type="button" aria-label={`Use this step: ${idea}`} className={`${quiet} underline underline-offset-4`} onClick={() => void write((l) => addStep(l, goal.id, idea, { from: 'claude' })).then(onDone, () => undefined)}>Use it</button>
        </p>
      )}
    </div>
  )
}

function Weight({ data, days }: { data: LifeData; days: number | null }) {
  const { next, hold } = data.small_steps
  const step = hold ? `Stay around ${hold.kg} kg` : next ? `Next: ${next.kg} kg${next.by ? ` by about ${shortDate(next.by)}` : ''}` : 'Weigh in to see where you are'
  // A weight is a result; what to do for it is the step Claude gave, while its view still holds.
  const todo = days === null && !data.view_outdated ? data.view?.health.next.week[0] : undefined
  return (
    <>
      <span className="min-w-0 flex-1">
        {days !== null && <Signal>{`No weigh-in for ${days} days`}</Signal>}
        <span className={words(days !== null)}>{days !== null ? 'Weigh in to see where you are' : step}</span>
        <a href="#/life/health" className={`text-sm text-zinc-500 ${link}`}>{weightTitle(data.body_track.weight!)}</a>
        {todo && <span className="block text-sm text-zinc-500">Claude suggests: {todo}</span>}
      </span>
      <a href="#/life/health" className={`shrink-0 text-sm text-zinc-300 ${link}`}>Weigh in</a>
    </>
  )
}

function Goal({ goal, data, write, days, asking, onTick, onAnswered }: {
  goal: GoalView
  data: LifeData
  write: Write
  days: number | null
  asking: boolean
  onTick: (step: { id: string | null; text: string }) => void
  onAnswered: () => void
}) {
  const track = data.tracks[goal.id]!
  const step = track.next
  const figure = goal.progress ? standing(goal, track, data.numbers[goal.id] ?? null, data.today, { fit: data.fits[goal.id], plan: data.plan_years[goal.year] }) : null
  return (
    <>
      {step && (
        <span className={days !== null ? 'mt-6.5' : 'mt-1'}>
          <Check label={`${step.text} done`} checked={false} onChange={demo ? undefined : () => void write((l) => tickStep(l, goal.id, step.id, today())).then(() => onTick(step), () => undefined)} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        {days !== null && <Signal>{goal.link ? `Quiet for ${days} days` : `No step ticked for ${days} days`}</Signal>}
        {step && <span className={words(days !== null)}>{step.text}</span>}
        <a href={`#/life/goals/${goal.year}`} data-goal={goal.id} className={`${step ? 'text-sm text-zinc-500' : words(days !== null)} ${link}`}>{goal.title}</a>
        {figure && <span className="block text-sm text-zinc-500">{figure}</span>}
        {!step && !goal.link && <WhatNext goal={goal} data={data} write={write} open={asking} onDone={onAnswered} />}
      </span>
    </>
  )
}

type Rows = ReturnType<typeof goalRows>

export function YourGoals({ onChanged }: { onChanged: () => void }) {
  const { data, error, problem, write } = useLife()
  /** The step just ticked: its row asks for the next one, and it can be taken back. */
  const [ticked, setTicked] = useState<{ goal: string; step: string | null; text: string }>()
  /** Once something is ticked the rows stay where they are, so nothing moves under the pointer. */
  const [kept, setKept] = useState<Rows>()
  const list = useRef<HTMLUListElement>(null)
  const title = { title: 'Your goals', icon: 'goals', label: 'Your goals', first: true } as const
  if (error) return <Section {...title}><Card className="text-sm text-zinc-300">Could not load: {error}</Card></Section>
  if (!data) return <Section {...title}><p className="text-sm text-zinc-500">Loading…</p></Section>
  const year = Number(data.today.slice(0, 4))
  const goals = data.years.find((y) => y.year === year)?.goals ?? []
  const now = goalRows(goals, data.tracks, data.body_track.weight, data.today)
  const rows = kept ? [...kept.filter((k) => now.some((r) => r.id === k.id)), ...now.filter((r) => !kept.some((k) => k.id === r.id)).map((r) => ({ ...r, slipped_days: null }))] : now
  if (rows.length === 0) return null

  const tick = (goal: string, step: { id: string | null; text: string }) => {
    setKept(rows.map((r) => (r.id === goal ? { ...r, slipped_days: null } : r)))
    setTicked({ goal, step: step.id, text: step.text })
    onChanged()
  }
  /** What was pressed is gone, so the keyboard goes to the goal it was about. */
  const answered = (goal: string) => {
    [...(list.current?.querySelectorAll<HTMLElement>('[data-goal]') ?? [])].find((row) => row.dataset.goal === goal)?.focus()
    onChanged()
  }
  const undo = () => {
    if (!ticked) return
    void write((l) => tickStep(l, ticked.goal, ticked.step, null)).then(() => { setTicked(undefined); answered(ticked.goal) }, () => undefined)
  }
  return (
    <Section {...title} aside={<a href={`#/life/goals/${year}`} className={link}>All of {year}</a>}>
      <Card className="py-1">
        <ul ref={list} className="divide-y divide-zinc-800/40">
          {rows.map(({ id, slipped_days: days }) => (
            <li key={id} className={`flex items-start gap-3 ${days !== null ? 'py-4' : 'py-3'}`}>
              {id === WEIGHT
                ? <Weight data={data} days={days} />
                : <Goal goal={goals.find((g) => g.id === id)!} data={data} write={write} days={days} asking={ticked?.goal === id} onTick={(step) => tick(id, step)} onAnswered={() => answered(id)} />}
            </li>
          ))}
        </ul>
        <p role="status" className={ticked ? 'pb-2 text-xs text-zinc-400' : undefined}>
          {ticked && <>Done: {ticked.text}. <button type="button" className={`${quiet} underline underline-offset-4`} onClick={undo}>Undo</button></>}
        </p>
        {problem && <p role="alert" className="pb-2 text-xs text-zinc-300">Not saved: {problem}</p>}
      </Card>
    </Section>
  )
}
