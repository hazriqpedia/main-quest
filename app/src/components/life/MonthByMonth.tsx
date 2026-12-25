/** An opened savings goal: what was held each month, against its target. The same graph as on Savings. */
import type { GoalTrack } from '../../../../domains/life/goal-track.ts'
import { LineChart } from '../LineChart.tsx'
import { about } from './goalWords.ts'

export function MonthByMonth({ track }: { track: GoalTrack }) {
  const { unit, target } = track
  const points = track.months.flatMap((m) => (m.value === null ? [] : [{ month: m.month, value: m.value }]))
  if (!unit || !target || points.length < 2) return null
  const short = (value: number) => (unit === 'g' ? `${Math.round(value / 100)} g` : value >= 100_000 ? `${Math.round(value / 100_000)}k` : String(Math.round(value / 100)))
  return (
    <div className="pt-1">
      <LineChart
        label="What you held"
        points={points}
        compare={points.map((p) => ({ month: p.month, value: target }))}
        compareLabel="Target"
        format={(value) => about(value, unit)}
        short={short}
      />
    </div>
  )
}
