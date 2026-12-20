/** Goals with a tick. A goal that follows a figure shows how far it is. */
import { useId, useState } from 'react'
import { MAX_OPEN_GOALS, addGoal, carryGoal, hasCopy, park, takeBack, yearIsFull } from '../../../../domains/life/goals.ts'
import { AREAS } from '../../../../domains/life/schemas.ts'
import type { Area, GoalView, LifeData, LifeGoal } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { amount, field, quiet, required, today } from '../../form.ts'
import { Check, TrashButton } from '../rows.tsx'
import { Choices, Form } from '../savings/forms.tsx'
import { held } from '../savings/words.ts'
import { Tag, XpBar } from '../ui.tsx'
import { GoalLines, onHover } from './GoalLines.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

export function GoalList({ goals, all, write, carryTo, parkable = false, prompt = false }: {
  goals: GoalView[]
  /** Every goal on record, to know what was carried on already and how full a year is. */
  all: LifeGoal[]
  write: Write
  /** Offered on unfinished goals of a year gone by. */
  carryTo?: number
  /** Offer Someday on open goals: this year and the years ahead. */
  parkable?: boolean
  /** Show "+ Why" and "+ First step" without hovering, where setting them is the point. */
  prompt?: boolean
}) {
  const change = (id: string, next: (goal: LifeGoal) => LifeGoal) =>
    void write((life) => ({ ...life, goals: life.goals.map((g) => (g.id === id ? next(g) : g)) })).catch(() => undefined)

  if (!goals.length) return <p className="py-1 text-sm text-zinc-500">No goals yet.</p>
  return (
    <ul className="divide-y divide-zinc-800/40">
      {goals.map((goal) => (
        <li key={goal.id} className="group flex items-start gap-3 py-2">
          <span className="mt-0.5">
            <Check
              label={`${goal.title} done`}
              checked={goal.done}
              // Reached by the figures: nothing to untick.
              onChange={demo || goal.progress?.percent === 100 ? undefined : (done) =>
                change(goal.id, (g) => {
                  const rest = { ...g }
                  delete rest.done_on
                  if (done) delete rest.let_go
                  return { ...rest, done, ...(done ? { done_on: today() } : {}) }
                })
              }
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className={goal.done || goal.let_go ? 'text-zinc-500' : 'text-zinc-200'}>{goal.title}</span>
              <Tag>{AREA[goal.area]}</Tag>
              {goal.carried_from && <span className="text-xs text-zinc-600">since {goal.carried_from}</span>}
              {goal.let_go && <span className="text-xs text-zinc-600">let go</span>}
              <GoalLines goal={goal} write={write} editable={!demo} always={prompt} />
              {parkable && !goal.done && !goal.let_go && !demo && (
                <button type="button" className={`${quiet} ${onHover}`} onClick={() => void write((life) => park(life, goal.id)).catch(() => undefined)}>
                  Put in Someday
                </button>
              )}
            </span>
            {goal.progress && (
              <span className="mt-1 block max-w-sm">
                <XpBar percent={goal.progress.percent} label={`${goal.title} progress`} />
                <span className="mt-1 block text-xs tabular-nums text-zinc-500">
                  {held(goal.progress.held, goal.progress.unit)} of {held(goal.progress.target, goal.progress.unit)}
                </span>
              </span>
            )}
            {carryTo && !goal.done && !goal.let_go && !demo && !hasCopy(all, goal) && (
              <button
                type="button"
                className={`${quiet} underline underline-offset-4`}
                onClick={() => void write((life) => carryGoal(life, goal.id, carryTo)).catch(() => undefined)}
              >
                Carry to {carryTo}
              </button>
            )}
            {goal.let_go && !demo && (
              <button
                type="button"
                disabled={yearIsFull(all, goal.year)}
                title={yearIsFull(all, goal.year) ? `${goal.year} already has ${MAX_OPEN_GOALS} open goals` : undefined}
                className={`${quiet} underline underline-offset-4`}
                onClick={() => void write((life) => takeBack(life, goal.id)).catch(() => undefined)}
              >
                Take it back
              </button>
            )}
          </span>
          {!demo && (
            <TrashButton
              label={`Remove ${goal.title}`}
              onClick={() => {
                if (window.confirm(`Remove “${goal.title}”?`)) void write((life) => ({ ...life, goals: life.goals.filter((g) => g.id !== goal.id) })).catch(() => undefined)
              }}
            />
          )}
        </li>
      ))}
    </ul>
  )
}

type Follow = 'none' | 'account' | 'hajj'

export function NewGoal({ year, accounts, write, area: fixed, full = false }: {
  year: number
  accounts: LifeData['accounts']
  write: Write
  /** Set on the Health page, where the area is already chosen. */
  area?: Area
  /** The year already has five open goals, so a new one goes to Someday. */
  full?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [why, setWhy] = useState('')
  const [step, setStep] = useState('')
  const [area, setArea] = useState<Area>(fixed ?? 'career')
  const [follow, setFollow] = useState<Follow>('none')
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const list = useId()
  if (!open) return <button type="button" disabled={demo} className={quiet} onClick={() => setOpen(true)}>+ Goal</button>

  const reset = () => {
    setOpen(false)
    setTitle('')
    setWhy('')
    setStep('')
    setName('')
    setTarget('')
    setFollow('none')
  }
  return (
    <Form
      onCancel={reset}
      onSave={async () => {
        if (!title.trim()) throw new Error('Say what the goal is: enter an amount of words, at least one.')
        let link: LifeGoal['link']
        if (follow === 'hajj') link = { kind: 'hajj' }
        if (follow === 'account') {
          const account = accounts.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
          if (!account) throw new Error('Pick one of your savings by name.')
          amount(target, 'Target')
          link = { kind: 'account', account: account.id, target: required(target, 'Target') }
        }
        const goal: LifeGoal = {
          id: crypto.randomUUID(),
          year,
          title: title.trim(),
          area,
          done: false,
          ...(link ? { link } : {}),
          ...(why.trim() ? { why: why.trim() } : {}),
          ...(step.trim() ? { first_step: step.trim() } : {}),
        }
        await write((life) => addGoal(life, goal).life)
      }}
    >
      {full && <p className="text-xs text-zinc-400">{year} already has {MAX_OPEN_GOALS} open goals, so this one goes to Someday.</p>}
      <input autoFocus aria-label="Goal" placeholder="What do you want to do?" className={`${field} w-full`} value={title} onChange={(e) => setTitle(e.target.value)} />
      <input aria-label="Why it matters" placeholder="Why it matters (optional)" maxLength={200} className={`${field} w-full`} value={why} onChange={(e) => setWhy(e.target.value)} />
      <input aria-label="First step" placeholder="The first step (optional)" maxLength={200} className={`${field} w-full`} value={step} onChange={(e) => setStep(e.target.value)} />
      {!fixed && <Choices label="Area" options={AREAS.map((a) => [a, AREA[a]] as const)} value={area} onChange={setArea} />}
      {!fixed && (
        <Choices
          label="Follow a figure"
          options={[['none', 'No, I tick it'], ['account', 'One of my savings'], ['hajj', 'Hajj cost']] as const}
          value={follow}
          onChange={setFollow}
        />
      )}
      {follow === 'account' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-zinc-500">
            Which saving
            <input aria-label="Which saving" list={list} autoComplete="off" className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
            <datalist id={list}>{accounts.map((a) => <option key={a.id} value={a.name} />)}</datalist>
          </label>
          <label className="block text-xs text-zinc-500">
            Target
            <input aria-label="Target" inputMode="decimal" className={`${field} mt-1 w-full text-right`} value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
        </div>
      )}
    </Form>
  )
}
