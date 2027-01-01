/**
 * The goals of the year, each with its next step and a tick. One that slipped comes first, larger, and is the
 * only one that says how long it has been: one thing to come back to, never a list of what was missed.
 */
import { useRef, useState } from 'react'
import { WEIGHT, goalRows } from '../../../../domains/life/goal-track.ts'
import { addStep, tickStep } from '../../../../domains/life/goals.ts'
import { endPause, looksOf } from '../../../../domains/life/looks.ts'
import type { Life } from '../../../../domains/life/schemas.ts'
import type { GoalView, LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, today } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { AfterSlip, WhatHappened, type Answered } from '../life/AfterSlip.tsx'
import { AddStep } from '../life/GoalRow.tsx'
import { goalSaid } from '../life/goalSaid.ts'
import { standing, weightTitle } from '../life/goalWords.ts'
import { useLife, type Write } from '../life/useLife.ts'
import { Check } from '../rows.tsx'
import { Card, Section } from '../ui.tsx'

const link = 'underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-400'

const words = (large: boolean) => `block ${large ? 'text-lg font-medium' : 'text-base'} text-zinc-100`
const Signal = ({ children }: { children: string }) => <span className="block text-sm text-zinc-300">{children}</span>

/** Past a month the number only weighs on the reader. */
const howLong = (days: number) => (days > 30 ? 'a while' : `${days} days`)

/** Claude's own next step for a goal, when it has one not used yet. */
const ideaFor = (goal: GoalView, data: LifeData) => {
  const offered = goalSaid(data, goal.year, goal.id)?.check?.next?.trim().slice(0, 200)
  return offered && !goal.steps?.some((s) => s.text === offered) ? offered : undefined
}

function Paused({ id, title, until, write, onEnd }: { id: string; title: string; until: string; write: Write; onEnd: () => void }) {
  return (
    <span className="block text-sm text-zinc-500">
      Paused until {shortDate(until)}{' '}
      {!demo && <button type="button" aria-label={`Start again: ${title}`} className={`${quiet} underline underline-offset-4`} onClick={() => void write((l) => endPause(l, id, today())).then(onEnd, () => undefined)}>Start again</button>}
    </span>
  )
}

/** Asks for the step after the last one. Claude's own next step is offered when it has one not used yet. */
function WhatNext({ goal, data, write, open, onDone }: { goal: GoalView; data: LifeData; write: Write; /** Its last step was just ticked. */ open: boolean; onDone: () => void }) {
  const [adding, setAdding] = useState(open)
  const idea = ideaFor(goal, data)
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
          <button type="button" aria-label={`Use this step: ${idea}`} className={`${quiet} underline underline-offset-4`} onClick={() => void write((l) => addStep(l, goal.id, idea, { on: today(), from: 'claude' })).then(onDone, () => undefined)}>Use it</button>
        </p>
      )}
    </div>
  )
}

interface Row {
  data: LifeData
  write: Write
  days: number | null
  /** It was just answered: what happened may be added. */
  telling: boolean
  onAnswer: (answer: Answered) => void
  onAnswered: () => void
  onEnd: () => void
}

function Weight({ data, write, days, telling, onAnswer, onAnswered, onEnd }: Row) {
  const { paused_until, pause_ended } = data.body_track.weight!
  const title = weightTitle(data.body_track.weight!)
  const { next, hold } = data.small_steps
  const step = hold ? `Stay around ${hold.kg} kg` : next ? `Next: ${next.kg} kg${next.by ? ` by about ${shortDate(next.by)}` : ''}` : 'Weigh in to see where you are'
  // A weight is a result; what to do for it is the step Claude gave, while its view still holds.
  const todo = days === null && !paused_until && !data.view_outdated ? data.view?.health.next.week[0] : undefined
  return (
    <>
      <span className="min-w-0 flex-1">
        {days !== null && <Signal>{pause_ended ? `Your pause ended ${shortDate(pause_ended)}` : `No weigh-in for ${howLong(days)}`}</Signal>}
        <span className={words(days !== null)}>{days !== null ? 'Weigh in to see where you are' : step}</span>
        <a href="#/life/health" data-goal={WEIGHT} className={`text-sm text-zinc-500 ${link}`}>{title}</a>
        {paused_until && <Paused id={WEIGHT} title={title} until={paused_until} write={write} onEnd={onEnd} />}
        {todo && <span className="block text-sm text-zinc-500">Claude suggests: {todo}</span>}
        {days !== null && <AfterSlip kind="steps" goal={WEIGHT} title={title} last={looksOf(data.life, WEIGHT).at(-1)} write={write} onAnswered={onAnswer} />}
        {telling && <WhatHappened goal={WEIGHT} title={title} write={write} onDone={onAnswered} />}
      </span>
      <a href="#/life/health" className={`shrink-0 text-sm text-zinc-300 ${link}`}>Weigh in</a>
    </>
  )
}

function Goal({ goal, data, write, days, telling, asking, onTick, onAnswer, onAnswered, onEnd }: Row & {
  goal: GoalView
  asking: boolean
  onTick: (step: { id: string | null; text: string }) => void
}) {
  const track = data.tracks[goal.id]!
  const step = track.next
  const figure = goal.progress || track.spending ? standing(goal, track, data.numbers[goal.id] ?? null, data.today, { fit: data.fits[goal.id], plan: data.plan_years[goal.year] }) : null
  return (
    <>
      {step && (
        <span className={days !== null ? 'mt-6.5' : 'mt-1'}>
          <Check label={`${step.text} done`} checked={false} onChange={demo ? undefined : () => void write((l) => tickStep(l, goal.id, step.id, today())).then(() => onTick(step), () => undefined)} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        {days !== null && <Signal>{track.pause_ended ? `Your pause ended ${shortDate(track.pause_ended)}` : track.spending ? 'This month went past the limit' : goal.link ? `Quiet for ${howLong(days)}` : `No step ticked for ${howLong(days)}`}</Signal>}
        {step && <span className={words(days !== null)}>{step.text}</span>}
        <a href={`#/life/goals/${goal.year}`} data-goal={goal.id} className={`${step ? 'text-sm text-zinc-500' : words(days !== null)} ${link}`}>{goal.title}</a>
        {figure && <span className="block text-sm text-zinc-500">{figure}</span>}
        {track.paused_until && <Paused id={goal.id} title={goal.title} until={track.paused_until} write={write} onEnd={onEnd} />}
        {days !== null && <AfterSlip kind={track.kind} goal={goal.id} title={goal.title} idea={ideaFor(goal, data)} last={looksOf(data.life, goal.id).at(-1)} write={write} onAnswered={onAnswer} />}
        {telling && <WhatHappened goal={goal.id} title={goal.title} write={write} onDone={onAnswered} />}
        {!step && !goal.link && !track.paused_until && days === null && !telling && <WhatNext goal={goal} data={data} write={write} open={asking} onDone={onAnswered} />}
      </span>
    </>
  )
}

type Rows = ReturnType<typeof goalRows>

export function YourGoals({ onChanged }: { onChanged: () => void }) {
  const { data, error, problem, write } = useLife()
  /** What was just done: after a tick its row asks for the next step, after an answer what happened. Either can be taken back. */
  const [did, setDid] = useState<{ goal: string; kind: 'tick' | 'answer' | 'told'; said: string; undo: (life: Life) => Life }>()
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

  const note = (goal: string, kind: 'tick' | 'answer', said: string, undo: (life: Life) => Life) => {
    setKept(rows.map((r) => (r.id === goal ? { ...r, slipped_days: null } : r)))
    setDid({ goal, kind, said, undo })
    onChanged()
  }
  /** What was pressed is gone, so the keyboard goes to the goal it was about. */
  const answered = (goal: string) => {
    [...(list.current?.querySelectorAll<HTMLElement>('[data-goal]') ?? [])].find((row) => row.dataset.goal === goal)?.focus()
    onChanged()
  }
  const undo = () => {
    if (!did) return
    void write(did.undo).then(() => {
      // An answer taken back is asked for again.
      if (did.kind !== 'tick') setKept(undefined)
      setDid(undefined)
      answered(did.goal)
    }, () => undefined)
  }
  const row = (id: string, days: number | null): Row => ({
    data,
    write,
    days,
    telling: did?.goal === id && did.kind === 'answer',
    onAnswer: ({ said, undo: back }) => note(id, 'answer', said, back),
    onAnswered: () => { setDid((d) => (d?.kind === 'answer' ? { ...d, kind: 'told' } : d)); answered(id) },
    // What was said about the pause is no longer true.
    onEnd: () => { setDid(undefined); answered(id) },
  })
  return (
    <Section {...title} aside={<a href={`#/life/goals/${year}`} className={link}>All of {year}</a>}>
      <Card className="py-1">
        <ul ref={list} className="divide-y divide-zinc-800/40">
          {rows.map(({ id, slipped_days: days }) => (
            <li key={id} className={`flex items-start gap-3 ${days !== null ? 'py-4' : 'py-3'}`}>
              {id === WEIGHT
                ? <Weight {...row(id, days)} />
                : <Goal {...row(id, days)} goal={goals.find((g) => g.id === id)!} asking={did?.goal === id && did.kind === 'tick'} onTick={(step) => note(id, 'tick', `Done: ${step.text}`, (l) => tickStep(l, id, step.id, null))} />}
            </li>
          ))}
        </ul>
        <p role="status" className={did ? 'pb-2 text-xs text-zinc-400' : undefined}>
          {did && <>{did.said}. <button type="button" className={`${quiet} underline underline-offset-4`} onClick={undo}>Undo</button></>}
        </p>
        {problem && <p role="alert" className="pb-2 text-xs text-zinc-300">Not saved: {problem}</p>}
      </Card>
    </Section>
  )
}
