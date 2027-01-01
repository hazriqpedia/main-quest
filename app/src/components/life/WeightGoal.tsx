/** The weight goal: set, changed or removed. It will not take one that is underweight or in the past. */
import { useState } from 'react'
import type { LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, required } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Form } from '../savings/forms.tsx'
import type { Write } from './useLife.ts'

const kg = (value: number) => `${value} kg`

export function WeightGoal({ data, write }: { data: LifeData; write: Write }) {
  const goal = data.life.health.weight_goal
  const plan = data.weight
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState('')
  const [by, setBy] = useState('')

  const save = async (kilos: number, date: string) => {
    if (!plan) throw new Error('Add a weigh-in first.')
    if (kilos < 30 || kilos > 300) throw new Error('A goal between 30 and 300 kg.')
    if (plan.healthy_floor_kg !== null && kilos < plan.healthy_floor_kg) throw new Error(`Below ${kg(plan.healthy_floor_kg)} would be underweight for your height.`)
    if (date && date <= data.today) throw new Error('Pick a date in the future.')
    // Changing the target keeps the starting point, so progress is not lost.
    const start = goal ? { start_kg: goal.start_kg, start_date: goal.start_date } : { start_kg: plan.latest_kg, start_date: data.today }
    await write((life) => ({ ...life, health: { ...life.health, weight_goal: { target_kg: kilos, ...(date ? { by: date } : {}), ...start } } }))
  }
  const open = () => {
    setTarget(goal ? String(goal.target_kg) : '')
    setBy(goal?.by ?? '')
    setEditing(true)
  }

  if (editing) {
    return (
      <div className="mb-5 max-w-md">
        <Form onCancel={() => setEditing(false)} onSave={() => save(required(target, 'Goal weight'), by)}>
          <label className="block text-xs text-zinc-500">
            Goal weight (kg)
            <input aria-label="Goal weight (kg)" inputMode="decimal" className={`${field} mt-1 w-full`} value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <label className="block text-xs text-zinc-500">
            By
            <input type="date" aria-label="Goal date" min={data.today} className={`${field} mt-1 w-full`} value={by} onChange={(e) => setBy(e.target.value)} />
          </label>
        </Form>
      </div>
    )
  }
  return (
    <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-zinc-400">
      <span>{goal ? `From ${kg(goal.start_kg)} on ${shortDate(goal.start_date)}` : 'No weight goal yet.'}</span>
      {!demo && (
        <>
          <button type="button" className={quiet} onClick={open}>{goal ? 'Change goal' : 'Set a goal'}</button>
          {!goal && plan && (
            <button type="button" className={quiet} onClick={() => void save(plan.suggested_first_kg, '').catch(() => undefined)}>Start with 5%: {kg(plan.suggested_first_kg)}</button>
          )}
          {goal && (
            <button
              type="button"
              className={quiet}
              onClick={() => {
                if (window.confirm('Remove the weight goal? Your weigh-ins stay.')) {
                  void write((life) => ({ ...life, health: { habits: life.health.habits } })).catch(() => undefined)
                }
              }}
            >
              Remove goal
            </button>
          )}
        </>
      )}
    </div>
  )
}
