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
  /** When the main sleep ended, as HH:MM. */
  wake?: string
  /** From the one source that counted most that day. Not walks. */
  steps?: number
}

/** The first and last day a device was seen, and on how many days. */
export interface InUse {
  from: string
  to: string
  days: number
}
export interface Sources {
  steps: InUse[]
  sleep: InUse[]
}

/** Whether a day has a workout or sleep on it. Steps alone say nothing about walks, and come from years before anything else. */
export const moreThanSteps = (d: ActivityDay) => d.walk_min !== undefined || d.strength_min !== undefined || d.other_min !== undefined || d.sleep_min !== undefined

/** Less than this in a night usually means the ring or watch was not worn. */
const SHORTEST_NIGHT = 120
const WALK_DAY = 30
/** Asleep to awake may be longer than the sleep itself by this much; beyond it, "asleep" was an evening nap. */
const LONGEST_AWAKE = 120
/** Fewer days of steps than this and a week is left out of the average. */
export const STEP_DAYS_A_WEEK = 4
/** A device may start or stop this many days inside a stretch and still count as covering it. */
const SLACK = 7
/** The least advised for adults (docs/reference/activity.md). */
export const PUBLIC_SLEEP_HOURS = 7

export type Follows = { kind: 'walk'; minutes: number } | { kind: 'strength' } | null

/** A habit is followed by its name: "walk" (with its minutes) or strength work. One that asks for steps follows nothing. */
export function follows(title: string): Follows {
  const minutes = /(\d+)\s*min/i.exec(title)?.[1]
  if (!minutes && /\bsteps\b/i.test(title)) return null
  if (/\bwalk/i.test(title)) return { kind: 'walk', minutes: Number(minutes ?? WALK_DAY) }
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
  /** Null, like the two after it, when nothing but steps was recorded. */
  walk_min_per_week: number | null
  walk_days_per_week: number | null
  strength_per_week: number | null
  sleep_hours: number | null
  nights: number
  usual_bed: string | null
  bed_nights: number
  usual_wake: string | null
  wake_nights: number
  /** Over the days that have steps, and how many those are. */
  steps_per_day: number | null
  step_days: number
}

export interface LastNight {
  date: string
  hours: number | null
  /** Both or neither: null when not recorded, or when the two cannot belong to one sleep. */
  bed: string | null
  wake: string | null
}

export interface ActivitySummary {
  through: string
  /** The four weeks before the export day, the four before those, and the same weeks a year ago. */
  last: ActivityPeriod | null
  before: ActivityPeriod | null
  year_ago: ActivityPeriod | null
  /** Whether the same devices cover the last four weeks and the earlier ones. Null in a file from before this was kept. */
  same_devices: Record<'before' | 'year_ago', { steps: boolean; sleep: boolean }> | null
  weeks: { to: string; walk_min: number | null; sleep_hours: number | null; steps_per_day: number | null; step_days: number }[]
  /** The average of the weeks with enough days of steps. */
  steps_average: number | null
  last_nights: LastNight[]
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

/** Minutes since six in the evening, so midnight does not split a night. */
export const sinceSix = (time: string) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + 6 * 60) % 1440

/** The middle time of falling asleep or waking. */
function usual(clocks: string[]): string | null {
  const times = clocks.map(sinceSix).sort((a, b) => a - b)
  if (!times.length) return null
  const middle = (times[Math.floor((times.length - 1) / 2)]! + 1440 - 6 * 60) % 1440
  return `${String(Math.floor(middle / 60)).padStart(2, '0')}:${String(middle % 60).padStart(2, '0')}`
}

function stepsOf(days: ActivityDay[]) {
  const counts = days.flatMap((d) => (d.steps === undefined ? [] : [d.steps]))
  return { steps_per_day: counts.length ? Math.round(sum(counts) / counts.length) : null, step_days: counts.length }
}

function period(days: ActivityDay[], length: number): ActivityPeriod | null {
  if (!days.length) return null
  const weeks = length / 7
  const known = days.some(moreThanSteps)
  const [beds, wakes] = [nights(days).flatMap((d) => d.bed ?? []), nights(days).flatMap((d) => d.wake ?? [])]
  return {
    walk_min_per_week: known ? Math.round(sum(days.map((d) => d.walk_min ?? 0)) / weeks) : null,
    walk_days_per_week: known ? one(days.filter((d) => (d.walk_min ?? 0) >= WALK_DAY).length / weeks) : null,
    strength_per_week: known ? one(days.filter((d) => (d.strength_min ?? 0) > 0).length / weeks) : null,
    sleep_hours: hours(days),
    nights: nights(days).length,
    usual_bed: usual(beds),
    bed_nights: beds.length,
    usual_wake: usual(wakes),
    wake_nights: wakes.length,
    ...stepsOf(days),
  }
}

function nightOf(date: string, d: ActivityDay | undefined): LastNight {
  if (!d || !nights([d]).length) return { date, hours: null, bed: null, wake: null }
  const timed = d.bed !== undefined && d.wake !== undefined && sinceSix(d.wake) - sinceSix(d.bed) <= d.sleep_min! + LONGEST_AWAKE
  return { date, hours: Math.round((d.sleep_min! / 60) * 100) / 100, bed: timed ? d.bed! : null, wake: timed ? d.wake! : null }
}

/** The highest count is kept each day, so a new device can only push figures up: a change is told only when the devices did not change. */
function covers(devices: InUse[], from: number, to: number): boolean {
  const used = devices.filter((d) => dayNumber(d.to) >= from + SLACK && dayNumber(d.from) <= to - SLACK)
  return used.length > 0 && used.every((d) => dayNumber(d.from) <= from + SLACK && dayNumber(d.to) >= to - SLACK)
}

export function activitySummary(all: ActivityDay[], through: string, sources?: Sources): ActivitySummary {
  // The export day is only part of a day, so everything ends the day before.
  const end = dayNumber(through) - 1
  const days = all.filter((d) => dayNumber(d.date) <= end)
  const since = (from: number) => ({ steps: covers(sources?.steps ?? [], from, end), sleep: covers(sources?.sleep ?? [], from, end) })
  const byDate = new Map(days.slice(-28).map((d) => [d.date, d]))
  const within = (to: number, length: number) => days.filter((d) => dayNumber(d.date) > to - length && dayNumber(d.date) <= to)
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort().slice(-12)
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const to = end - (7 - i) * 7
    const week = within(to, 7)
    return { to: dateOf(to), walk_min: week.some(moreThanSteps) ? sum(week.map((d) => d.walk_min ?? 0)) : null, sleep_hours: hours(week), ...stepsOf(week) }
  })
  const full = weeks.flatMap((w) => (w.step_days >= STEP_DAYS_A_WEEK ? [w.steps_per_day!] : []))

  return {
    through,
    last: period(within(end, 28), 28),
    before: period(within(end - 28, 28), 28),
    year_ago: period(within(end - 364, 28), 28),
    same_devices: sources ? { before: since(end - 55), year_ago: since(end - 364 - 27) } : null,
    weeks,
    steps_average: full.length ? Math.round(sum(full) / full.length) : null,
    last_nights: Array.from({ length: 28 }, (_, i) => dateOf(end - 27 + i)).map((date) => nightOf(date, byDate.get(date))),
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
