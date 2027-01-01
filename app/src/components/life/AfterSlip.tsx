/**
 * A way back for the one goal that slipped: a smaller step, still on it, or a pause. Then, only if the user
 * wants, what got in the way and what to do next time. Nothing counts what was missed.
 */
import { useState, type FormEvent } from 'react'
import { QUIET_DAYS, SLIPPED_DAYS, WEIGHT, type GoalTrack } from '../../../../domains/life/goal-track.ts'
import { explainLook, firstPauseDay, lastPauseDay, makeSmaller, pauseGoal, stillOnIt, undoLook, type Look } from '../../../../domains/life/looks.ts'
import type { Life } from '../../../../domains/life/schemas.ts'
import { demo } from '../../api.ts'
import { field, quiet, secondary, today } from '../../form.ts'
import { shortDate } from '../../format.ts'
import type { Write } from './useLife.ts'

export interface Answered {
  /** What was saved, in words. */
  said: string
  undo: (life: Life) => Life
}

export function AfterSlip({ goal, title, kind, idea, last, write, onAnswered }: {
  /** The goal's id, or `weight_goal`, which has no steps to make smaller. */
  goal: string
  title: string
  /** How it is followed, which sets when it may be asked about again. */
  kind: GoalTrack['kind']
  /** Claude's own next step, if it has one not used yet. */
  idea?: string
  /** The answer before this one. */
  last?: Look
  write: Write
  onAnswered: (answer: Answered) => void
}) {
  const [open, setOpen] = useState<'smaller' | 'pause'>()
  /** The form just closed: the keyboard goes back to its button. */
  const [back, setBack] = useState<'smaller' | 'pause'>()
  const [text, setText] = useState('')
  const [until, setUntil] = useState('')
  const [error, setError] = useState<string>()
  const save = (change: (life: Life) => Life, said: string, step?: string) => {
    const on = today()
    // A save that fails is said by the page, as for everything else here.
    void write(change).then(() => onAnswered({ said, undo: (l) => undoLook(l, goal, on, step) }), () => undefined)
  }
  const smaller = (words: string, from?: 'claude') => {
    const id = crypto.randomUUID()
    save((l) => makeSmaller(l, goal, words, today(), { newId: () => id, ...(from ? { from } : {}) }), 'A smaller step is first now', id)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (open === 'smaller') return text.trim() ? smaller(text) : setError('Write one small step first.')
    if (until < firstPauseDay(today()) || until > lastPauseDay(today())) return setError('Pick a day within the next three months.')
    save((l) => pauseGoal(l, goal, until, today()), `Paused until ${until && shortDate(until)}`)
  }
  const close = () => { setBack(open); setOpen(undefined); setError(undefined) }
  return (
    <div className="mt-3" role="group" aria-label={`A way back: ${title}`}>
      {last?.plan && <p className="mb-2 text-sm text-zinc-400">Last time you said: “If that happens again, I will {last.plan}”</p>}
      {open ? (
        <form onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') close() }}>
          <span className="flex flex-wrap items-center gap-2">
            {open === 'smaller' ? (
              <input autoFocus aria-label={`A smaller step: ${title}`} placeholder="Something that takes ten minutes" maxLength={200} className={`${field} flex-1`} value={text} onChange={(e) => setText(e.target.value)} />
            ) : (
              <label className="flex items-center gap-2 text-sm text-zinc-400">
                Until
                <input autoFocus type="date" aria-label={`Pause until: ${title}`} min={firstPauseDay(today())} max={lastPauseDay(today())} className={field} value={until} onChange={(e) => setUntil(e.target.value)} />
              </label>
            )}
            <button type="submit" className={secondary}>{open === 'smaller' ? 'Add' : 'Pause'}</button>
            <button type="button" className={quiet} onClick={close}>Cancel</button>
          </span>
          {open === 'smaller' && idea && (
            <p className="mt-2 text-xs text-zinc-500">
              Claude suggests: {idea}{' '}
              <button type="button" aria-label={`Use this step: ${idea}`} className={`${quiet} underline underline-offset-4`} onClick={() => smaller(idea, 'claude')}>Use it</button>
            </p>
          )}
        </form>
      ) : (
        <span className="flex flex-wrap gap-2">
          {goal !== WEIGHT && <button type="button" autoFocus={back === 'smaller'} disabled={demo} className={secondary} onClick={() => setOpen('smaller')}>{kind === 'spending' ? 'Add one small step' : 'Make it smaller'}</button>}
          <button type="button" disabled={demo} className={secondary} onClick={() => save((l) => stillOnIt(l, goal, today()), `Still on it. ${kind === 'spending' ? 'This month is not asked about again' : `You are asked again only if nothing moves for ${kind === 'balance' ? QUIET_DAYS : SLIPPED_DAYS} days`}`)}>Still on it</button>
          <button type="button" autoFocus={back === 'pause'} disabled={demo} className={secondary} onClick={() => setOpen('pause')}>Pause</button>
        </span>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-zinc-300">{error}</p>}
    </div>
  )
}

/** Offered once after an answer, closed: an answer is enough by itself. */
export function WhatHappened({ goal, title, write, onDone }: { goal: string; title: string; write: Write; onDone: () => void }) {
  const [got_in_way, setWay] = useState('')
  const [plan, setPlan] = useState('')
  const [open, setOpen] = useState(false)
  if (!open) return <button type="button" autoFocus aria-label={`Add what got in the way: ${title}`} className={`${quiet} mt-2 block underline underline-offset-4`} onClick={() => setOpen(true)}>Add what got in the way</button>
  return (
    <form
      className="mt-3 max-w-md space-y-2"
      aria-label={`What happened: ${title}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (!got_in_way.trim() && !plan.trim()) return onDone()
        write((l) => explainLook(l, goal, { got_in_way, plan })).then(onDone, () => undefined)
      }}
    >
      <label className="block text-xs text-zinc-500">
        What got in the way? (optional)
        <input autoFocus maxLength={200} className={`${field} mt-1 w-full`} value={got_in_way} onChange={(e) => setWay(e.target.value)} />
      </label>
      <label className="block text-xs text-zinc-500">
        If that happens again, I will…
        <input maxLength={200} className={`${field} mt-1 w-full`} value={plan} onChange={(e) => setPlan(e.target.value)} />
      </label>
      <span className="flex items-center gap-3">
        <button type="submit" className={secondary}>Save</button>
        <button type="button" className={quiet} onClick={onDone}>Skip</button>
      </span>
    </form>
  )
}
