/**
 * Reads an Apple Health `export.xml` one line at a time (it runs to gigabytes) and keeps daily
 * totals of walking, strength, other workouts, sleep, steps and weight. Everything else is ignored.
 * Dates are the wall-clock dates written in the file. Pure.
 */
import type { ActivityDay, InUse, Sources } from './activity.ts'
import { MOST_STEPS } from './schemas.ts'
import type { WeighIn } from './weight.ts'

const ATTRIBUTE = /(\w+)="([^"]*)"/g
const attributes = (line: string) => Object.fromEntries([...line.matchAll(ATTRIBUTE)].map((m) => [m[1]!, m[2]!]))
/** Minutes since 1970 on the clock on the wall; the time zone is deliberately left off. */
const clock = (stamp: string) => Date.parse(`${stamp.slice(0, 10)}T${stamp.slice(11, 19)}Z`) / 60_000
const dateOf = (minutes: number) => new Date(minutes * 60_000).toISOString().slice(0, 10)
const hhmm = (minutes: number) => new Date(minutes * 60_000).toISOString().slice(11, 16)

type Span = [from: number, to: number]
type Kind = 'walk_min' | 'strength_min' | 'other_min'

/** Total minutes covered, so two devices recording the same walk count once. */
function covered(spans: Span[]): number {
  let total = 0
  let end = -Infinity
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    total += Math.max(to - Math.max(from, end), 0)
    end = Math.max(end, to)
  }
  return Math.round(total)
}

/** Awake for longer than this and the main sleep is over; shorter, and it was a waking in the night. */
const LONGEST_WAKING = 120
/** A device seen on fewer days than this is not one that was in use. */
const DAYS_IN_USE = 7

/** The part of a night with the most sleep in it, from falling asleep to waking. */
function mainSleep(spans: Span[]): Span {
  const parts: Span[][] = []
  let end = -Infinity
  for (const span of [...spans].sort((a, b) => a[0] - b[0])) {
    if (span[0] - end > LONGEST_WAKING) parts.push([])
    parts.at(-1)!.push(span)
    end = Math.max(end, span[1])
  }
  const main = parts.reduce((a, b) => (covered(b) >= covered(a) ? b : a))
  return [main[0]![0], Math.max(...main.map(([, to]) => to))]
}

/** The first and last day of each source, without its name. */
function inUse(days: Map<string, Map<string, unknown>>): InUse[] {
  const seen = new Map<string, InUse>()
  for (const [date, sources] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    for (const source of sources.keys()) {
      const held = seen.get(source)
      seen.set(source, held ? { from: held.from, to: date, days: held.days + 1 } : { from: date, to: date, days: 1 })
    }
  }
  return [...seen.values()].filter((s) => s.days >= DAYS_IN_USE).sort((a, b) => a.from.localeCompare(b.from) || b.days - a.days)
}

const kindOf = (type: string): Kind => (type === 'Walking' ? 'walk_min' : /StrengthTraining$/.test(type) ? 'strength_min' : 'other_min')

export function healthReader() {
  let exportedOn: string | null = null
  const workouts = new Map<string, Partial<Record<Kind, Span[]>>>()
  /** Night (the morning it ends) → source → stretches asleep. */
  const nights = new Map<string, Map<string, Span[]>>()
  /** Day → source → steps so far. An export holds hundreds of thousands of these records, so only totals are kept. */
  const steps = new Map<string, Map<string, number>>()
  const weights = new Map<string, { at: number; kg: number }>()

  const line = (text: string) => {
    const tag = text.trimStart()
    if (tag.startsWith('<ExportDate ')) exportedOn = attributes(tag).value?.slice(0, 10) ?? null
    else if (tag.startsWith('<Workout ')) {
      const a = attributes(tag)
      const from = clock(a.startDate!)
      const day = workouts.get(dateOf(from)) ?? {}
      const kind = kindOf(a.workoutActivityType!.replace('HKWorkoutActivityType', ''))
      ;(day[kind] ??= []).push([from, clock(a.endDate!)])
      workouts.set(dateOf(from), day)
    } else if (tag.startsWith('<Record type="HKCategoryTypeIdentifierSleepAnalysis"')) {
      const a = attributes(tag)
      if (!a.value?.startsWith('HKCategoryValueSleepAnalysisAsleep')) return
      const to = clock(a.endDate!)
      // Anything ending after six in the evening belongs to the night that follows.
      const night = dateOf(to + 6 * 60)
      const sources = nights.get(night) ?? new Map<string, Span[]>()
      sources.set(a.sourceName!, [...(sources.get(a.sourceName!) ?? []), [clock(a.startDate!), to]])
      nights.set(night, sources)
    } else if (tag.startsWith('<Record type="HKQuantityTypeIdentifierStepCount"')) {
      const a = attributes(tag)
      const count = Number(a.value)
      if (!(count > 0)) return
      const date = a.startDate!.slice(0, 10)
      const sources = steps.get(date) ?? steps.set(date, new Map()).get(date)!
      sources.set(a.sourceName!, (sources.get(a.sourceName!) ?? 0) + count)
    } else if (tag.startsWith('<Record type="HKQuantityTypeIdentifierBodyMass"')) {
      const a = attributes(tag)
      const kg = Math.round(Number(a.value) * (a.unit === 'lb' ? 0.45359237 : 1) * 10) / 10
      if (!(kg >= 30 && kg <= 300)) return
      const at = clock(a.endDate!)
      const held = weights.get(dateOf(at))
      if (!held || at >= held.at) weights.set(dateOf(at), { at, kg })
    }
  }

  const result = (): { exported_on: string | null; days: ActivityDay[]; weigh_ins: WeighIn[]; sources: Sources } => {
    const days = new Map<string, ActivityDay>()
    const day = (date: string) => days.get(date) ?? days.set(date, { date }).get(date)!
    for (const [date, kinds] of workouts) {
      for (const [kind, spans] of Object.entries(kinds) as [Kind, Span[]][]) {
        const minutes = covered(spans)
        if (minutes > 0) day(date)[kind] = minutes
      }
    }
    for (const [date, sources] of nights) {
      const spans = [...sources.values()].sort((a, b) => covered(b) - covered(a))[0]!
      const record = day(date)
      record.sleep_min = covered(spans)
      // Bedtime is the first stretch between six in the evening and noon, so naps do not count.
      const midnight = Date.parse(`${date}T00:00:00Z`) / 60_000
      const byNight = (from: number) => from >= midnight - 6 * 60 && from < midnight + 12 * 60
      const starts = spans.map(([from]) => from).filter(byNight)
      if (starts.length) record.bed = hhmm(Math.min(...starts))
      const [began, ended] = mainSleep(spans)
      if (byNight(began)) record.wake = hhmm(ended)
    }
    for (const [date, sources] of steps) {
      // Two devices count the same steps, so the highest is kept and they are never added.
      const most = Math.max(0, ...[...sources.values()].map(Math.round).filter((count) => count <= MOST_STEPS))
      if (most > 0) day(date).steps = most
    }
    return {
      exported_on: exportedOn,
      days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
      weigh_ins: [...weights].map(([date, w]) => ({ date, kg: w.kg })).sort((a, b) => a.date.localeCompare(b.date)),
      sources: { steps: inUse(steps), sleep: inUse(nights) },
    }
  }

  return { line, result }
}
