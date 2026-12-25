/**
 * One goal's year on the calendar every row shares: January to December, with one line for today.
 * Every mark sits on its date, so a full track is a year of doing and not a percentage. Greys only;
 * what is drawn is also said in words.
 */
import type { ReactNode } from 'react'
import type { GoalTrack, HabitTrack, WeightTrack } from '../../../../domains/life/goal-track.ts'
import type { GoalView } from '../../../shared.ts'
import { shortMonth } from '../../form.ts'
import { dayLabel, monthLabel } from '../../format.ts'
import { about } from './goalWords.ts'

const TALL = 26
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/** Where a date sits across its year, in percent. */
const place = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  const first = Date.UTC(year!, 0, 1)
  return ((Date.UTC(year!, month! - 1, day ?? 15) - first) / (Date.UTC(year! + 1, 0, 1) - first)) * 100
}

/** The months above the rows, the running one bright. */
export function MonthHead({ year, today }: { year: number; today: string }) {
  const running = today.startsWith(`${year}-`) ? Number(today.slice(5, 7)) - 1 : -1
  return (
    <div aria-hidden className="grid grid-cols-12 text-center text-[10px]">
      {MONTHS.map((m, i) => <span key={i} className={i === running ? 'font-medium text-zinc-100' : 'text-zinc-600'}>{m}</span>)}
    </div>
  )
}

function Lane({ year, today, label, empty = false, children }: { year: number; today: string; label: string; /** Nothing to draw yet: only the line for today. */ empty?: boolean; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className="relative h-full min-h-11">
      {!empty && <i aria-hidden className="absolute inset-x-0 bottom-2.5 border-b border-zinc-800" />}
      {today.startsWith(`${year}-`) && <i aria-hidden data-testid="today-line" className="absolute inset-y-0 border-l border-zinc-500" style={{ left: `${place(today)}%` }} />}
      <div aria-hidden className="absolute inset-x-0 bottom-2.5" style={{ height: TALL }}>{children}</div>
    </div>
  )
}

const Dot = ({ date, big = false }: { date: string; big?: boolean }) => (
  <i className={`absolute bottom-0 -translate-x-1/2 translate-y-1/2 rounded-full bg-zinc-200 ring-2 ring-[#09090b] ${big ? 'size-3.5' : 'size-2.5'}`} style={{ left: `${place(date)}%` }} />
)
/** Still to come: where the plan or the user's own month puts the end. */
const Ring = ({ month }: { month: string }) => (
  <i data-testid="ring" className="absolute bottom-0 size-3 -translate-x-1/2 translate-y-1/2 rounded-full border border-dashed border-zinc-400 bg-[#09090b]" style={{ left: `${place(month)}%` }} />
)

const inYear = (date: string | null | undefined, year: number) => (date?.startsWith(`${year}-`) ? date : undefined)
const endOf = (goal: GoalView, track: GoalTrack) => (goal.done || goal.let_go ? undefined : inYear(track.lands ?? goal.by, goal.year))
const doneDates = (goal: GoalView) => (goal.steps ?? []).flatMap((s) => (inYear(s.done_on, goal.year) ? [s.done_on!] : [])).toSorted()

/** Whether there is anything to put on the calendar yet. */
export const hasMarks = (goal: GoalView, track: GoalTrack) =>
  track.months.some((m) => m.share !== null) || doneDates(goal).length > 0 || endOf(goal, track) !== undefined || (goal.done && inYear(goal.done_on, goal.year) !== undefined)

export function GoalLane({ goal, track, today }: { goal: GoalView; track: GoalTrack; today: string }) {
  const end = endOf(goal, track)
  const dates = doneDates(goal)
  const finish = goal.done && track.kind === 'steps' ? inYear(goal.done_on, goal.year) : undefined
  const said = [
    track.kind === 'balance' && track.moved !== null && track.unit && track.start ? `${track.moved >= 0 ? 'up' : 'down'} ${about(Math.abs(track.moved), track.unit)} since ${shortMonth(track.start.month)}` : null,
    dates.length ? `steps done ${dates.map(dayLabel).join(', ')}` : null,
    finish ? `finished ${dayLabel(finish)}` : null,
    end ? `${track.lands ? 'reached at your plan in' : 'to be done by'} ${monthLabel(end)}` : null,
  ].filter(Boolean)
  return (
    <Lane year={goal.year} today={today} empty={!hasMarks(goal, track)} label={`${goal.title} through ${goal.year}: ${said.join('; ') || 'nothing yet'}`}>
      {track.kind === 'balance' && (
        <div className="grid h-full grid-cols-12 items-end">
          {track.months.map((m) => (
            <span key={m.month} className="flex h-full items-end px-[3px]">
              {m.share !== null && (
                <i
                  data-testid={m.measured ? 'month-checked' : 'month-carried'}
                  className={`w-full rounded-t-sm ${m.measured ? 'bg-zinc-300' : 'border border-b-0 border-dashed border-zinc-500'}`}
                  style={{ height: Math.max(m.share * TALL, m.measured ? 2 : 3) }}
                />
              )}
            </span>
          ))}
        </div>
      )}
      {end && <Ring month={end} />}
      {dates.map((d, i) => <Dot key={`${d}${i}`} date={d} />)}
      {finish && <Dot date={finish} big />}
    </Lane>
  )
}

export function WeightLane({ weight, year, today }: { weight: WeightTrack; year: number; today: string }) {
  return (
    <Lane year={year} today={today} label={`Weigh-ins in ${year}: ${weight.points.map((p) => `${dayLabel(p.date)} ${p.kg} kg`).join(', ') || 'none yet'}`}>
      {weight.points.map((p) => <Dot key={p.date} date={p.date} />)}
    </Lane>
  )
}

const WEEK: Record<HabitTrack['weeks'][number]['state'], string> = {
  met: 'bg-zinc-200',
  some: 'bg-zinc-600',
  none: 'border border-zinc-600',
  unknown: 'border border-zinc-800',
  running: 'border border-zinc-300',
}

export function HabitLane({ habit, year, today }: { habit: HabitTrack; year: number; today: string }) {
  return (
    <Lane year={year} today={today} label={`${habit.title} week by week in ${year}: met in ${habit.met} of ${habit.recorded} recorded`}>
      {habit.weeks.map((w) => <i key={w.monday} className={`absolute bottom-1 h-2 w-[1.45%] rounded-[1px] ${WEEK[w.state]}`} style={{ left: `${place(w.monday)}%` }} />)}
    </Lane>
  )
}
