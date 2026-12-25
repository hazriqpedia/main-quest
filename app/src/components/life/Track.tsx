/**
 * How a goal moved, as one thin line: the balance as it was checked, steps on the days they were done,
 * the last weeks of a habit. Quiet on purpose. A plan has only a ring, in the month it should be done.
 * What is drawn is also said in words; month by month is in the opened row.
 */
import type { ReactNode } from 'react'
import type { GoalTrack, HabitTrack, WeightTrack } from '../../../../domains/life/goal-track.ts'
import type { GoalView } from '../../../shared.ts'
import { shortMonth } from '../../form.ts'
import { dayLabel, monthLabel } from '../../format.ts'
import { about } from './goalWords.ts'

export const TALL = 24
const WEEKS = 12
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/** Where a date sits across its year, in percent. */
const place = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  const first = Date.UTC(year!, 0, 1)
  return ((Date.UTC(year!, month! - 1, day ?? 15) - first) / (Date.UTC(year! + 1, 0, 1) - first)) * 100
}

const ahead = (year: number, today: string) => year > Number(today.slice(0, 4))
/** Words, then the line: small beside a year that is told, wide where a plan is laid over its months. */
export const beside = (year: number, today: string) =>
  ahead(year, today) ? 'sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(14rem,42%)] sm:gap-6' : 'sm:grid sm:grid-cols-[minmax(0,1fr)_14rem] sm:gap-8'

/** The months above a plan. A year being told needs none: its rows say when. */
export function MonthHead() {
  return (
    <div aria-hidden className="grid grid-cols-12 text-center text-[10px] text-zinc-600">
      {MONTHS.map((m, i) => <span key={i}>{m}</span>)}
    </div>
  )
}

const Lane = ({ label, low = false, children }: { label: string; /** On the row's foot, under the months. */ low?: boolean; children: ReactNode }) => (
  <div role="img" aria-label={label} className={`flex h-full min-h-11 ${low ? 'items-end pb-2.5' : 'items-center'}`}>
    <div aria-hidden className="relative w-full" style={{ height: TALL }}>{children}</div>
  </div>
)

export const Mark = ({ x, y, open = false }: { x: number; y: number; /** Still to come. */ open?: boolean }) => (
  <i
    data-testid={open ? 'ring' : 'mark'}
    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${open ? 'size-3 border border-dashed border-zinc-400 bg-[#09090b]' : 'size-[7px] bg-zinc-100 ring-[3px] ring-[#09090b]'}`}
    style={{ left: `${x}%`, top: y }}
  />
)

interface At { x: number; value: number }
/** One line through what was really recorded, lowest at the foot. */
export function Line({ points, goal, children }: { points: At[]; goal: number; children?: (y: (value: number) => number) => ReactNode }) {
  const all = [...points.map((p) => p.value), goal]
  const [low, high] = [Math.min(...all), Math.max(...all)]
  const y = (value: number) => TALL - 2 - ((value - low) / (high - low || 1)) * (TALL - 4)
  return (
    <>
      <svg width="100%" height={TALL} viewBox={`0 0 100 ${TALL}`} preserveAspectRatio="none" className="absolute inset-0 overflow-visible">
        <polyline data-testid="line" points={points.map((p) => `${p.x},${y(p.value)}`).join(' ')} fill="none" className="stroke-zinc-500" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {children?.(y)}
    </>
  )
}

const inYear = (date: string | null | undefined, year: number) => (date?.startsWith(`${year}-`) ? date : undefined)
const endOf = (goal: GoalView, track: GoalTrack) => (goal.done || goal.let_go ? undefined : inYear(track.lands ?? goal.by, goal.year))
const doneDates = (goal: GoalView) => (goal.steps ?? []).flatMap((s) => (inYear(s.done_on, goal.year) ? [s.done_on!] : [])).toSorted()

/** Only balances that were looked at, from the one the year began with. */
function climb(track: GoalTrack): (At & { month: string })[] {
  if (track.kind !== 'balance' || !track.start || track.met_before_year) return []
  const checked = track.months.flatMap((m) => (m.value !== null && m.measured ? [{ month: m.month, x: place(m.month), value: m.value }] : []))
  const all = checked[0]?.month === track.start.month ? checked : [{ month: track.start.month, x: 0, value: track.start.value }, ...checked]
  return all.length > 1 ? all : []
}

/** Whether there is anything to draw. */
export const hasMarks = (goal: GoalView, track: GoalTrack) =>
  climb(track).length > 0 || doneDates(goal).length > 0 || endOf(goal, track) !== undefined

export function GoalLane({ goal, track, today }: { goal: GoalView; track: GoalTrack; today: string }) {
  if (!hasMarks(goal, track)) return null
  const plan = ahead(goal.year, today)
  const end = endOf(goal, track)
  const dates = doneDates(goal)
  const points = plan ? [] : climb(track)
  const said = [
    track.kind === 'balance' && track.moved !== null && track.unit && track.start ? `${track.moved >= 0 ? 'up' : 'down'} ${about(Math.abs(track.moved), track.unit)} since ${shortMonth(track.start.month)}` : null,
    dates.length ? `steps done ${dates.map(dayLabel).join(', ')}` : null,
    end ? `${track.lands ? 'reached at your plan in' : 'to be done by'} ${monthLabel(end)}` : null,
  ].filter(Boolean)
  // The month it got there, or the last one looked at.
  const at = points.find((p) => p.month === track.reached) ?? points.at(-1)
  return (
    <Lane low={plan} label={`${goal.title} through ${goal.year}: ${said.join('; ') || 'nothing yet'}`}>
      {at ? (
        <Line points={points} goal={track.target ?? at.value}>
          {(y) => <><Mark x={at.x} y={y(at.value)} />{end && <Mark x={place(end)} y={y(track.target!)} open />}</>}
        </Line>
      ) : (
        <>
          <i className={`absolute inset-x-0 border-b border-zinc-800 ${plan ? 'bottom-0' : 'top-1/2'}`} />
          {end && <Mark x={place(end)} y={plan ? TALL : TALL / 2} open />}
          {dates.map((d, i) => <Mark key={`${d}${i}`} x={place(d)} y={plan ? TALL : TALL / 2} />)}
        </>
      )}
    </Lane>
  )
}

export function WeightLane({ weight, year }: { weight: WeightTrack; year: number }) {
  const points = weight.points.map((p) => ({ x: place(p.date), value: p.kg }))
  const last = points.at(-1)
  // A few weigh-ins close together are a stub, not a line.
  if (!last || last.x - points[0]!.x < 30) return null
  return (
    <Lane label={`Weigh-ins in ${year}: ${weight.points.map((p) => `${dayLabel(p.date)} ${p.kg} kg`).join(', ')}`}>
      <Line points={points} goal={weight.target_kg}>{(y) => <Mark x={last.x} y={y(last.value)} />}</Line>
    </Lane>
  )
}

const WEEK: Record<HabitTrack['weeks'][number]['state'], string> = {
  met: 'bg-zinc-100',
  some: 'bg-zinc-600',
  none: 'bg-zinc-800',
  unknown: 'bg-zinc-900',
  running: 'bg-zinc-800',
}

/** The last weeks as dots. A whole year of them says less than how it goes lately. */
export function HabitLane({ habit, year }: { habit: HabitTrack; year: number }) {
  return (
    <Lane label={`${habit.title} in ${year}: met in ${habit.met} of ${habit.recorded} recorded weeks`}>
      <div title={`The last ${WEEKS} weeks`} className="flex h-full items-center justify-between">
        {habit.weeks.slice(-WEEKS).map((w) => <i key={w.monday} className={`size-[7px] rounded-full ${WEEK[w.state]}`} />)}
      </div>
    </Lane>
  )
}
