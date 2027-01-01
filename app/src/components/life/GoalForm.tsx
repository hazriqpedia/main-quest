/** Adding a goal, and changing one. Only the title is needed. */
import { useId, useState } from 'react'
import { MAX_OPEN_GOALS, addGoal, editGoal, retitle } from '../../../../domains/life/goals.ts'
import { AREAS } from '../../../../domains/life/schemas.ts'
import type { Area, LifeData, LifeGoal } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, required, show, today } from '../../form.ts'
import { wholeRm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { MonthInput } from '../MonthInput.tsx'
import { Choices, Form } from '../savings/forms.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

type Follow = 'none' | 'account' | 'hajj'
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

export function NewGoal({ year, accounts, write, area: fixed, full = false }: {
  year: number
  accounts: LifeData['accounts']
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
  const [follow, setFollow] = useState<Follow>('none')
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const list = useId()
  if (!open) return <button type="button" disabled={demo} className={quiet} onClick={() => setOpen(true)}>+ Goal</button>

  const reset = () => {
    setOpen(false)
    setTitle('')
    setStep('')
    setBy('')
    setName('')
    setTarget('')
    setFollow('none')
  }
  return (
    <Form
      onCancel={reset}
      onSave={async () => {
        const words = titled(title)
        let link: LifeGoal['link']
        if (follow === 'hajj') link = { kind: 'hajj' }
        if (follow === 'account') {
          const account = accounts.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
          if (!account) throw new Error('Pick one of your savings by name.')
          link = { kind: 'account', account: account.id, target: required(target, 'Target') }
        }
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
      {follow === 'none' && <ByMonth year={year} value={by} onChange={setBy} />}
    </Form>
  )
}

const focusTarget = (box: HTMLDivElement | null) => box?.querySelector('input')?.focus()

export function EditGoal({ goal, write, onClose, unit, toTarget }: {
  goal: LifeGoal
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
  const [target, setTarget] = useState(show(suggested ?? link?.target))
  const typed = Number(target.replaceAll(',', ''))
  const title = own ?? (link && typed > 0 ? retitle(goal.title, link.target, typed) : goal.title)
  const [by, setBy] = useState(goal.by ?? '')
  return (
    <Form
      onCancel={onClose}
      onSave={() => {
        const words = titled(title)
        const month = goal.link ? undefined : within(by, goal.year)
        const amount = link ? required(target, 'Target') : undefined
        if (amount === 0) throw new Error('Target: enter more than zero.')
        return write((life) => editGoal(life, goal.id, { title: words, area, ...(amount !== undefined ? { target: amount } : {}), ...(month ? { by: month } : {}) }, today()))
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
      {!goal.link && <ByMonth year={goal.year} value={by} onChange={setBy} />}
    </Form>
  )
}
