/**
 * The short lines a goal and a year can carry: why the goal matters, its first step, why it slipped
 * last year, and the year's theme. Each reads as text and becomes a field on a tap; Enter or leaving
 * the field saves it, Escape keeps what was there, and an empty line removes it.
 */
import { useEffect, useRef, useState } from 'react'
import { MAX_OPEN_GOALS, bringBack, themeOf, withGoalLine, withTheme, yearIsFull } from '../../../../domains/life/goals.ts'
import type { GoalView, Life, LifeGoal } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet } from '../../form.ts'
import { TrashButton } from '../rows.tsx'
import { Tag } from '../ui.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

/** Shown on hover or focus, and always on touch, like the trash icon. */
export const onHover = 'opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100'

function Line({ label, add, value, onSave, editable, always }: {
  /** What the line is, read before its text: "Why". */
  label: string
  /** The link that adds it: "+ Why". */
  add: string
  value: string | undefined
  onSave: (text: string) => void
  editable: boolean
  /** Show the add link without hovering, where filling it in is the point of the page. */
  always?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(value ?? '')
  // After Enter or Escape the field goes away; put the keyboard back where it was opened from.
  const trigger = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false
      trigger.current?.focus()
    }
  }, [editing])
  if (editing) {
    const done = (save: boolean, keyboard = false) => {
      refocus.current = keyboard
      setEditing(false)
      if (save && text.trim() !== (value ?? '')) onSave(text)
    }
    return (
      <input
        autoFocus
        aria-label={label}
        maxLength={200}
        className={`${field} order-last mt-1 block w-full max-w-md basis-full py-1 text-xs`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => done(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') done(true, true)
          if (e.key === 'Escape') {
            setText(value ?? '')
            done(false, true)
          }
        }}
      />
    )
  }
  if (value) {
    const words = <><span className="text-zinc-600">{label}:</span> {value}</>
    return editable ? (
      <button ref={trigger} type="button" className="order-last block basis-full cursor-pointer text-left text-xs text-zinc-400 hover:text-zinc-200" onClick={() => { setText(value); setEditing(true) }}>
        {words}
      </button>
    ) : (
      <span className="order-last block basis-full text-xs text-zinc-400">{words}</span>
    )
  }
  if (!editable) return null
  return (
    <button ref={trigger} type="button" className={`${quiet} ${always ? '' : onHover}`} onClick={() => { setText(''); setEditing(true) }}>
      {add}
    </button>
  )
}

/**
 * Why, first step and (on a carried goal) why it slipped. Place it in the goal's title row, which
 * wraps: what is written goes underneath, and the "+" links sit beside the title, so a goal with
 * nothing written takes no extra height.
 */
export function GoalLines({ goal, write, editable, always }: { goal: GoalView | LifeGoal; write: Write; editable: boolean; always?: boolean }) {
  const set = (key: 'why' | 'first_step' | 'slipped') => (text: string) =>
    void write((life) => ({ ...life, goals: life.goals.map((g) => (g.id === goal.id ? withGoalLine(g, key, text) : g)) })).catch(() => undefined)
  const open = editable && !goal.done
  return (
    <span className="contents">
      <Line label="Why" add="+ Why" value={goal.why} onSave={set('why')} editable={editable} always={always && open} />
      <Line label="First step" add="+ First step" value={goal.first_step} onSave={set('first_step')} editable={open} always={always && open} />
      {(goal.slipped || goal.carried_from) && (
        <Line label="Slipped because" add="+ Why it slipped" value={goal.slipped} onSave={set('slipped')} editable={editable && goal.carried_from !== undefined} />
      )}
    </span>
  )
}

/** The year's theme: a word or a line. */
export function ThemeLine({ year, life, write, editable }: { year: number; life: Life; write: Write; editable: boolean }) {
  return (
    <Line
      label={`Theme for ${year}`}
      add={`+ Theme for ${year}`}
      value={themeOf(life, year)}
      onSave={(text) => void write((l) => withTheme(l, year, text)).catch(() => undefined)}
      editable={editable && !demo}
      always
    />
  )
}

/** Goals parked for later. Each can come back to `bringTo` while it has room. */
export function SomedayList({ goals, life, write, bringTo }: { goals: GoalView[]; life: Life; write: Write; bringTo: number }) {
  if (goals.length === 0) return <p className="py-1 text-sm text-zinc-500">Nothing in Someday. A goal you park waits here, in no year.</p>
  const full = yearIsFull(life.goals, bringTo)
  return (
    <ul className="divide-y divide-zinc-800/40">
      {goals.map((goal) => (
        <li key={goal.id} className="group flex items-start gap-3 py-2">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="text-zinc-300">{goal.title}</span>
              <Tag>{AREA[goal.area]}</Tag>
              <GoalLines goal={goal} write={write} editable={!demo} />
            </span>
            {!demo && (
              <button
                type="button"
                disabled={full}
                title={full ? `${bringTo} already has ${MAX_OPEN_GOALS} open goals` : undefined}
                className={`${quiet} underline underline-offset-4`}
                onClick={() => void write((l) => bringBack(l, goal.id, bringTo)).catch(() => undefined)}
              >
                Bring to {bringTo}
              </button>
            )}
          </span>
          {!demo && (
            <TrashButton
              label={`Remove ${goal.title}`}
              onClick={() => {
                if (window.confirm(`Remove “${goal.title}”?`)) void write((l) => ({ ...l, goals: l.goals.filter((g) => g.id !== goal.id) })).catch(() => undefined)
              }}
            />
          )}
        </li>
      ))}
    </ul>
  )
}
