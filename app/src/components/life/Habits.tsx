/** A few things done each week, ticked day by day, with the weeks met in a row. */
import { useRef, useState } from 'react'
import { changeTimes } from '../../../../domains/life/weight.ts'
import type { LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, today, toggleOff, toggleOn } from '../../form.ts'
import { dayLabel } from '../../format.ts'
import { TrashButton } from '../rows.tsx'
import { Form } from '../savings/forms.tsx'
import { CheckLine } from './Checks.tsx'
import type { Write } from './useLife.ts'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const IDEAS = ['Walk 30 minutes', 'Strength training', 'Sleep before midnight']

function Times({ label, value, onPick, focus }: { label: string; value: number; onPick: (n: number) => void; focus?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
      Times a week
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <button key={n} type="button" autoFocus={focus && n === value} aria-pressed={value === n} className={value === n ? toggleOn : toggleOff} onClick={() => onPick(n)}>{n}</button>
      ))}
    </div>
  )
}

export function Habits({ data, write }: { data: LifeData; write: Write }) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [times, setTimes] = useState(3)
  /** The habit whose times a week are being changed, and the one just saved. */
  const [changing, setChanging] = useState<string>()
  const [saved, setSaved] = useState<string>()
  /** The Change button that was opened: the numbers go away once one is picked, so the keyboard goes back to it. */
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => { setChanging(undefined); opener.current?.focus() }
  const names = new Set(data.habits.map((h) => h.title.toLowerCase()))

  const toggle = (id: string, date: string, done: boolean) =>
    void write((life) => ({
      ...life,
      health: {
        ...life.health,
        habits: life.health.habits.map((h) => (h.id === id ? { ...h, done: done ? [...h.done, date] : h.done.filter((d) => d !== date) } : h)),
      },
    })).catch(() => undefined)
  const change = (id: string, per_week: number) =>
    void write((life) => ({ ...life, health: { ...life.health, habits: life.health.habits.map((h) => (h.id === id ? changeTimes(h, per_week, today()) : h)) } })).then(
      () => { close(); setSaved(id) },
      () => undefined,
    )
  const add = (name: string, per_week: number) =>
    write((life) => ({ ...life, health: { ...life.health, habits: [...life.health.habits, { id: crypto.randomUUID(), title: name, per_week, done: [] }] } }))

  return (
    <>
      {data.habits.length === 0 && <p className="mb-2 text-sm text-zinc-500">Small things, a few times a week, move the line more than willpower does. Start with one.</p>}
      <ul className="divide-y divide-zinc-800/40">
        {data.habits.map((habit) => (
          <li key={habit.id} className="group flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <span className="min-w-40 flex-1">
              <span className="block text-sm text-zinc-200">{habit.title}</span>
              <span className="block text-xs tabular-nums text-zinc-500">
                {habit.week.count} of {habit.per_week} this week{habit.week.met && ' ✓'}
                {habit.week.streak > 1 && ` · ${habit.week.streak} weeks in a row`}
                {!demo && (
                  <button
                    type="button"
                    aria-expanded={changing === habit.id}
                    aria-label={`Change times a week: ${habit.title}`}
                    className={`${quiet} ml-2 underline underline-offset-4`}
                    onClick={(e) => { opener.current = e.currentTarget; setSaved(undefined); setChanging(changing === habit.id ? undefined : habit.id) }}
                  >
                    Change
                  </button>
                )}
                <span role="status" className="ml-2 text-zinc-400">{saved === habit.id && 'Saved'}</span>
              </span>
              <CheckLine checks={data.view?.health.checks} about={habit.id} />
              {habit.follows && (
                <span className="block text-[10px] text-zinc-600">
                  {habit.follows === 'walk' ? 'Ticks itself from your walks, added up for the day' : 'Ticks itself from your strength workouts'}
                </span>
              )}
            </span>
            <span className="flex gap-1">
              {habit.week.days.map((day, i) => (
                <button
                  key={day.date}
                  type="button"
                  aria-label={`${habit.title}, ${NAMES[i]} ${dayLabel(day.date)}`}
                  aria-pressed={day.done}
                  title={day.recorded ? 'From Apple Health' : undefined}
                  disabled={demo || day.recorded || day.date > data.today}
                  className={`size-8 cursor-pointer rounded-md border text-xs disabled:cursor-default ${day.recorded ? '' : 'disabled:opacity-30'} ${day.done ? 'border-zinc-100 bg-zinc-100 text-zinc-900' : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'}`}
                  onClick={() => toggle(habit.id, day.date, !day.done)}
                >
                  {WEEKDAYS[i]}
                </button>
              ))}
            </span>
            {changing === habit.id && (
              <div className="order-last w-full space-y-1" onKeyDown={(e) => { if (e.key === 'Escape') close() }}>
                <Times focus label={`Times a week: ${habit.title}`} value={habit.per_week} onPick={(n) => (n === habit.per_week ? close() : change(habit.id, n))} />
                <p className="text-xs text-zinc-500">
                  From this week. Earlier weeks stay as they were.{' '}
                  {(() => {
                    const other = data.body_track.habits.find((h) => h.id === habit.id)?.suggested
                    return other && (other.direction === 'lower' ? `Your last weeks point to ${other.per_week}.` : `You met it nearly every week lately, so ${other.per_week} may fit.`)
                  })()}
                </p>
              </div>
            )}
            {!demo && (
              <TrashButton
                label={`Remove habit ${habit.title}`}
                onClick={() => {
                  if (window.confirm(`Remove “${habit.title}” and its ticks?`)) {
                    void write((life) => ({ ...life, health: { ...life.health, habits: life.health.habits.filter((h) => h.id !== habit.id) } })).catch(() => undefined)
                  }
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <Form
          onCancel={() => { setAdding(false); setTitle('') }}
          onSave={async () => {
            if (!title.trim()) throw new Error('Name the habit.')
            await add(title.trim(), times)
          }}
        >
          <input autoFocus aria-label="Habit" placeholder="What will you do?" className={`${field} w-full`} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Times label="Times a week" value={times} onPick={setTimes} />
        </Form>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" disabled={demo} className={quiet} onClick={() => setAdding(true)}>+ Habit</button>
          {IDEAS.filter((idea) => !names.has(idea.toLowerCase())).map((idea) => (
            <button key={idea} type="button" disabled={demo} className={quiet} onClick={() => void add(idea, 3).catch(() => undefined)}>
              + {idea}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
