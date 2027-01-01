/** Adding a goal, and changing one. Only the title is needed. */
import { useState } from 'react'
import { MAX_OPEN_GOALS, addGoal, editGoal, retitle } from '../../../../domains/life/goals.ts'
import { AREAS } from '../../../../domains/life/schemas.ts'
import type { Area, LifeGoal } from '../../../shared.ts'
import { SET_BY_DAY } from '../../../../domains/money/spending-goal.ts'
import { demo } from '../../api.ts'
import { field, quiet, required, show, today } from '../../form.ts'
import { wholeRm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { MonthInput } from '../MonthInput.tsx'
import { Choices, Form } from '../savings/forms.tsx'
import type { Write } from './useLife.ts'
import { FollowFields, useFollow, type FollowData } from './Follow.tsx'
import { AREA } from './words.ts'

const AREA_CHOICES = AREAS.map((a) => [a, AREA[a]] as const)

const titled = (title: string) => {
  if (!title.trim()) throw new Error('Say what the goal is.')
  return title.trim().slice(0, 200)
}
/** A month for the goal must be one of its own year. */
const within = (month: string, year: number) => {
  if (month && !month.startsWith(`${year}-`)) throw new Error(`Pick a month in ${year}.`)
  return month || undefined
}

function ByMonth({ year, value, onChange }: { year: number; value: string; onChange: (month: string) => void }) {
  return (
    <label className="block text-xs text-zinc-500">
      Done by (optional)
      <MonthInput label="Done by" value={value} onChange={onChange} placeholder={`Jun ${year}`} className={`${field} mt-1 block w-40`} />
    </label>
  )
}

export function NewGoal({ year, data, write, area: fixed, full = false }: {
  year: number
  data: FollowData
  write: Write
  /** Set on Career and Health, where the area is already chosen. */
  area?: Area
  /** The year already has five open goals, so a new one goes to Someday. */
  full?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [step, setStep] = useState('')
  const [by, setBy] = useState('')
  const [area, setArea] = useState<Area>(fixed ?? 'career')
  const follow = useFollow(data, year)
  if (!open) return <button type="button" disabled={demo} className={quiet} onClick={() => setOpen(true)}>+ Goal</button>

  const reset = () => {
    setOpen(false)
    setTitle('')
    setStep('')
    setBy('')
    follow.reset()
  }
  return (
    <Form
      onCancel={reset}
      onSave={async () => {
        const words = titled(title)
        const link = follow.link()
        const month = link ? undefined : within(by, year)
        const goal: LifeGoal = {
          id: crypto.randomUUID(),
          year,
          title: words,
          area,
          done: false,
          set_on: today(),
          ...(link ? { link } : {}),
          ...(month ? { by: month } : {}),
          ...(step.trim() ? { steps: [{ id: crypto.randomUUID(), text: step.trim() }] } : {}),
        }
        await write((life) => addGoal(life, goal, full).life)
      }}
    >
      {full && <p className="text-xs text-zinc-400">{year} already has {MAX_OPEN_GOALS} open goals, so this one goes to Someday.</p>}
      <input autoFocus aria-label="Goal" placeholder="What will be finished? Such as: build one small tool and show it to someone" maxLength={200} className={`${field} w-full`} value={title} onChange={(e) => setTitle(e.target.value)} />
      <input aria-label="First step" placeholder="The first step, small enough for a week (optional)" maxLength={200} className={`${field} w-full`} value={step} onChange={(e) => setStep(e.target.value)} />
      {!fixed && <Choices label="Part of life" options={AREA_CHOICES} value={area} onChange={setArea} />}
      {!fixed && <FollowFields follow={follow} data={data} />}
      {follow.kind === 'none' && <ByMonth year={year} value={by} onChange={setBy} />}
    </Form>
  )
}

const focusTarget = (box: HTMLDivElement | null) => box?.querySelector('input')?.focus()

export function EditGoal({ goal, data, write, onClose, unit, toTarget }: {
  goal: LifeGoal
  data: FollowData
  write: Write
  onClose: () => void
  /** What the target is counted in. */
  unit: 'RM' | 'g'
  /** Opened to change the target, with the app's own figure filled in when it has one. Nothing is saved until Save. */
  toTarget?: { suggested_sen?: number }
}) {
  const link = goal.link?.kind === 'account' ? goal.link : undefined
  const suggested = link && toTarget?.suggested_sen !== undefined ? toTarget.suggested_sen / 100 : undefined
  // The name follows the target until the user writes one of their own.
  const [own, setOwn] = useState<string>()
  const [area, setArea] = useState<Area>(goal.area)
  /** The amount it has now: to reach, or not to pass in a month. */
  const spending = goal.link?.kind === 'spending' ? goal.link : undefined
  const amount = link?.target ?? spending?.limit_rm
  const follow = useFollow(data, goal.year)
  /** A goal that follows nothing can start to, while its year is still open. */
  const canFollow = !goal.link && !goal.done && !goal.let_go && goal.year >= Number(today().slice(0, 4))
  const [target, setTarget] = useState(show(suggested ?? amount))
  const typed = Number(target.replaceAll(',', ''))
  const title = own ?? (amount !== undefined && typed > 0 ? retitle(goal.title, amount, typed) : goal.title)
  const [by, setBy] = useState(goal.by ?? '')
  return (
    <Form
      onCancel={onClose}
      onSave={() => {
        const words = titled(title)
        const now = canFollow ? follow.link() : undefined
        const month = goal.link || now ? undefined : within(by, goal.year)
        const label = spending ? 'At most a month' : 'Target'
        const next = amount !== undefined ? required(target, label) : undefined
        if (next === 0) throw new Error(`${label}: enter more than zero.`)
        return write((life) => editGoal(life, goal.id, { title: words, area, ...(next !== undefined ? { target: next } : {}), ...(now ? { link: now } : {}), ...(month ? { by: month } : {}) }, today()))
      }}
    >
      <input autoFocus={!toTarget} aria-label="Goal" maxLength={200} className={`${field} w-full`} value={title} onChange={(e) => setOwn(e.target.value)} />
      <Choices label="Part of life" options={AREA_CHOICES} value={area} onChange={setArea} />
      {link && (
        <div ref={toTarget && focusTarget} className="text-xs text-zinc-500">
          Target
          {unit === 'RM'
            ? <MoneyInput label="Target" className="mt-1 !block w-40" value={target} onChange={setTarget} />
            : <input aria-label="Target" inputMode="decimal" className={`${field} mt-1 block w-40 text-right`} value={target} onChange={(e) => setTarget(e.target.value)} />}
          {suggested !== undefined && (
            <p className="mt-1 text-zinc-400">
              Now RM {wholeRm(link.target * 100)}. Your plan reaches RM {wholeRm(suggested * 100)} even if one transfer is missed.
            </p>
          )}
        </div>
      )}
      {spending && (
        <div className="text-xs text-zinc-500">
          At most a month
          <MoneyInput label="At most a month" className="mt-1 !block w-40" value={target} onChange={setTarget} />
          <p className="mt-1">A change after day {SET_BY_DAY} of a month counts from the next.</p>
        </div>
      )}
      {canFollow && <FollowFields follow={follow} data={data} />}
      {!goal.link && follow.kind === 'none' && <ByMonth year={goal.year} value={by} onChange={setBy} />}
    </Form>
  )
}
