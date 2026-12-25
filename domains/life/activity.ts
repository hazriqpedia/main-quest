/**
 * What the daily health records add up to, and which habits they can tick. Pure. Wearables
 * estimate; none of this is a medical reading.
 */
import type { WeighIn } from './weight.ts'

export interface ActivityDay {
  date: string
  walk_min?: number
  strength_min?: number
  other_min?: number
  sleep_min?: number
  /** When sleep began, as HH:MM. */
  bed?: string
}

/** Less than this in a night usually means the ring or watch was not worn. */
const SHORTEST_NIGHT = 120
const WALK_DAY = 30
/** The least advised for adults (docs/reference/activity.md). */
export const PUBLIC_SLEEP_HOURS = 7

export type Follows = { kind: 'walk'; minutes: number } | { kind: 'strength' } | null

/** A habit is followed by its name: "walk" (with its minutes) or strength work. */
export function follows(title: string): Follows {
  if (/\bwalk/i.test(title)) return { kind: 'walk', minutes: Number(/(\d+)\s*min/i.exec(title)?.[1] ?? WALK_DAY) }
  if (/\b(strength|weights|gym)\b/i.test(title)) return { kind: 'strength' }
  return null
}

/** The days a habit was done, as far as the records show. A day's walks are added up. */
export function healthTicks(title: string, days: ActivityDay[]): string[] {
  const rule = follows(title)
  if (!rule) return []
  return days.filter((d) => (rule.kind === 'walk' ? (d.walk_min ?? 0) >= rule.minutes : (d.strength_min ?? 0) > 0)).map((d) => d.date)
}

export interface ActivityPeriod {
  walk_min_per_week: number
  walk_days_per_week: number
  strength_per_week: number
  sleep_hours: number | null
  nights: number
  usual_bed: string | null
}

export interface ActivitySummary {
  through: string
  /** The four weeks before the export day, the four before those, and the same weeks a year ago. */
  last: ActivityPeriod | null
  before: ActivityPeriod | null
  year_ago: ActivityPeriod | null
  weeks: { to: string; walk_min: number; sleep_hours: number | null }[]
  months: (ActivityPeriod & { month: string })[]
}

const one = (value: number) => Math.round(value * 10) / 10
const dayNumber = (date: string) => Date.parse(date) / 86_400_000
const dateOf = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10)
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const nights = (days: ActivityDay[]) => days.filter((d) => (d.sleep_min ?? 0) >= SHORTEST_NIGHT)
const hours = (days: ActivityDay[]) => {
  const slept = nights(days)
  return slept.length ? one(sum(slept.map((d) => d.sleep_min!)) / slept.length / 60) : null
}

/** The middle bedtime, reading the clock from six in the evening so midnight does not split it. */
function usualBed(days: ActivityDay[]): string | null {
  const times = nights(days)
    .flatMap((d) => (d.bed ? [(Number(d.bed.slice(0, 2)) * 60 + Number(d.bed.slice(3)) + 6 * 60) % 1440] : []))
    .sort((a, b) => a - b)
  if (!times.length) return null
  const middle = (times[Math.floor((times.length - 1) / 2)]! + 1440 - 6 * 60) % 1440
  return `${String(Math.floor(middle / 60)).padStart(2, '0')}:${String(middle % 60).padStart(2, '0')}`
}

function period(days: ActivityDay[], length: number): ActivityPeriod | null {
  if (!days.length) return null
  const weeks = length / 7
  return {
    walk_min_per_week: Math.round(sum(days.map((d) => d.walk_min ?? 0)) / weeks),
    walk_days_per_week: one(days.filter((d) => (d.walk_min ?? 0) >= WALK_DAY).length / weeks),
    strength_per_week: one(days.filter((d) => (d.strength_min ?? 0) > 0).length / weeks),
    sleep_hours: hours(days),
    nights: nights(days).length,
    usual_bed: usualBed(days),
  }
}

export function activitySummary(days: ActivityDay[], through: string): ActivitySummary {
  // The export day is only part of a day, so the windows end the day before.
  const end = dayNumber(through) - 1
  const within = (to: number, length: number) => days.filter((d) => dayNumber(d.date) > to - length && dayNumber(d.date) <= to)
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort().slice(-12)

  return {
    through,
    last: period(within(end, 28), 28),
    before: period(within(end - 28, 28), 28),
    year_ago: period(within(end - 364, 28), 28),
    weeks: Array.from({ length: 8 }, (_, i) => {
      const to = end - (7 - i) * 7
      const week = within(to, 7)
      return { to: dateOf(to), walk_min: sum(week.map((d) => d.walk_min ?? 0)), sleep_hours: hours(week) }
    }),
    months: months.map((month) => {
      const [year, number] = month.split('-').map(Number) as [number, number]
      const first = dayNumber(`${month}-01`)
      const next = Date.UTC(year, number, 1) / 86_400_000
      // A month still running is measured over the days it has had.
      const length = Math.max(Math.min(next - 1, end) - first + 1, 1)
      return { month, ...period(days.filter((d) => d.date.startsWith(month)), length)! }
    }),
  }
}

/** What you typed and what Apple Health holds, one a day; yours wins. */
export function weighInsOf(typed: WeighIn[], recorded: WeighIn[]): WeighIn[] {
  return [...new Map([...recorded, ...typed].map((w) => [w.date, w])).values()].sort((a, b) => a.date.localeCompare(b.date))
}
