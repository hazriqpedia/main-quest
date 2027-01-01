/** What was recorded in the last four weeks, besides weight: shown whichever way it moved, with no target and no verdict. */
import type { LifeData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { CardLabel } from '../CardLabel.tsx'
import { hours } from '../life-year/words.ts'
import { Card } from '../ui.tsx'

/** Records older than this are not called the last 4 weeks. */
const RECENT_DAYS = 10
const recent = (through: string, today: string) => (Date.parse(today) - Date.parse(through)) / 86_400_000 <= RECENT_DAYS

interface Row { label: string; value: string; was: string | null }

function rowsOf({ activity, food_days: food }: LifeData): Row[] {
  const rows: Row[] = []
  const [last, before, same] = [activity?.last, activity?.before, activity?.same_devices?.before]
  const add = (label: string, value: string | null | undefined, was: string | null | undefined) => {
    if (value != null) rows.push({ label, value, was: was ?? null })
  }
  const show = (n: number | null | undefined, unit = '') => (n == null ? null : `${n.toLocaleString('en-MY')}${unit}`)
  add('Walking', last?.walk_min_per_week === 0 ? 'none recorded' : show(last?.walk_min_per_week, ' min a week'), show(before?.walk_min_per_week))
  add('Strength', last?.strength_per_week === 0 ? 'none recorded' : show(last?.strength_per_week, ' a week'), show(before?.strength_per_week))
  // Sleep and steps depend on the device, so an earlier figure shows only when it was the same one.
  add('Sleep', last?.sleep_hours == null ? null : `${hours(last.sleep_hours)} a night`, same?.sleep && before?.sleep_hours != null ? hours(before.sleep_hours) : null)
  add('Steps', show(last?.steps_per_day, ' a day'), same?.steps ? show(before?.steps_per_day) : null)
  add('Food bought out', food && `${food.last.days_a_week} ${food.last.days_a_week === 1 ? 'day' : 'days'} a week`, food?.before ? show(food.before.days_a_week) : null)
  return rows
}

export function FourWeeks({ data }: { data: LifeData }) {
  const rows = rowsOf(data)
  if (!rows.length) return null
  const { activity, food_days: food } = data
  const ends = [...new Set([...(activity?.last ? [activity.through] : []), ...(food ? [food.through] : [])])]
  const title = ends.every((d) => recent(d, data.today)) ? 'Last 4 weeks' : ends.length === 1 ? `4 weeks to ${shortDate(ends[0]!)}` : 'Last 4 weeks on record'
  return (
    <section aria-label={title}>
      <Card>
        <CardLabel icon="pulse">{title}</CardLabel>
        <dl className="divide-y divide-zinc-800/60">
          {rows.map((r) => (
            <div key={r.label} className="flex items-baseline justify-between gap-3 py-2 text-sm">
              <dt className="text-zinc-400">{r.label}</dt>
              <dd className="text-right tabular-nums text-zinc-100">
                {r.value}
                {r.was !== null && <span className="block text-xs text-zinc-500">before that, {r.was}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500">
          {activity?.last && `Apple Health to ${shortDate(activity.through)}. `}
          {food && `Belanja to ${shortDate(food.through)}: days with a food purchase, not meals.${food.before ? '' : ' The weeks before cannot be compared.'}`}
        </p>
      </Card>
    </section>
  )
}
