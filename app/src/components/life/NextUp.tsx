/** The one step worth doing next, with its tick. Chosen by script; left out when no goal has a step. */
import { nextUp } from '../../../../domains/life/goal-track.ts'
import { tickStep } from '../../../../domains/life/goals.ts'
import type { GoalView, LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { today } from '../../form.ts'
import { Icon } from '../icons.tsx'
import { Check } from '../rows.tsx'
import type { Write } from './useLife.ts'

export function NextUp({ goals, data, write }: { goals: GoalView[]; data: LifeData; write: Write }) {
  const next = nextUp(goals, data.tracks)
  const goal = next && goals.find((g) => g.id === next.goal)
  if (!goal) return null
  return (
    <section aria-label="Next up" className="mt-6 rounded-xl border border-zinc-700 bg-zinc-900/60 px-5 py-4">
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
        <Icon name="todo" size={13} className="text-zinc-400" />
        Next up
      </h2>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Check label={`Next up: ${next.step.text} done`} checked={false} onChange={demo ? undefined : () => void write((l) => tickStep(l, goal.id, next.step.id, today())).catch(() => undefined)} />
        <span className="min-w-0 flex-1 text-lg font-medium text-zinc-100">{next.step.text}</span>
        <span className="text-sm text-zinc-500">{goal.title}</span>
      </div>
    </section>
  )
}
